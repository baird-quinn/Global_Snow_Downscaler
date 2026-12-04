# ==========================================================================
# STEP 6 - join inputs to truth, and write the training table.
#
# Pairs each 10 m predictor stack with the lidar depth for the same cell and
# writes the result as one flat table: seven predictor columns plus the
# observed depth. This table is the only thing the training step needs.
#
# It is written locally, as a parquet file, and stays local - nothing about
# this step depends on Earth Engine.
#
# NEEDS    steps 4 and 5
# WRITES   ROOT/TrainingTable/full_training_table*.parquet
# RUN      python 06_build_training_table.py
# ==========================================================================
"""Pull down each scene's server-side-sampled predictor points (from
05_download_predictor_stacks.py's Export.table.toAsset outputs), look up the
matching LOCAL lidar value at each point's real coordinate via rasterio, and
build the combined local training table. No raster download/resampling -
each sample point already carries its true lon/lat, so the lidar value is a
simple point read against the local clipped GeoTIFF.
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import rasterio
import rasterio.warp

sys.path.insert(0, str(Path(__file__).parent))
import config

MANIFEST_PATH = config.TRAINING_TABLE_DIR / "raw_sample_manifest.json"


def list_all_features(ee, asset_id, page_size=4000):
    """Interactive .getInfo() caps out at 5000 elements - paginate instead."""
    feats = []
    page_token = None
    while True:
        params = {"assetId": asset_id, "pageSize": page_size}
        if page_token:
            params["pageToken"] = page_token
        res = ee.data.listFeatures(params)
        feats.extend(res.get("features", []))
        page_token = res.get("nextPageToken")
        if not page_token:
            break
    return feats
FEATURES = config.EMBED_BANDS + ["era", "scf"]


def lookup_lidar_at_points(lidar_path, lons, lats):
    """Return lidar values (or nan) at the given WGS84 points."""
    with rasterio.open(lidar_path) as src:
        xs, ys = rasterio.warp.transform("EPSG:4326", src.crs, lons, lats)
        nodata = src.nodata if src.nodata is not None else -9999.0
        vals = np.array([v[0] for v in src.sample(zip(xs, ys))], dtype=np.float32)
        vals[vals == nodata] = np.nan
        # points outside the raster extent - rasterio.sample returns
        # nodata-filled or raises; guard via bounds check
        left, bottom, right, top = src.bounds
        outside = np.array(
            [not (left <= x <= right and bottom <= y <= top) for x, y in zip(xs, ys)]
        )
        vals[outside] = np.nan
    return vals


def main():
    ee = config.ee_init()
    with open(MANIFEST_PATH) as f:
        manifest = json.load(f)

    all_rows = []
    for key, info in manifest.items():
        basin_code, date_str, asset_id = info["basin"], info["date"], info["asset_id"]
        date_raw = date_str.replace("-", "")
        # Prefer the 10 m mean-aggregated target (04_aggregate_lidar_10m.py).
        # Reading a single 3 m pixel per 10 m training point is a point sample,
        # not a 10 m target: where snow cover is patchy it either lands on bare
        # ground (elsd ~0, dropped by the filter below) or on a drift, so the
        # surviving rows are a biased sample of drifts. Measured on the
        # Olympics (62% snow-free in Feb) that inflated mean lidar from 0.556 m
        # to 2.58 m and cost 0.115 of Pearson r at Mores Creek Summit.
        lidar_path = config.CLIPPED_LIDAR_DIR / f"{basin_code}_{date_raw}_clipped10m.tif"
        if not lidar_path.exists():
            lidar_path = config.CLIPPED_LIDAR_DIR / f"{basin_code}_{date_raw}_clipped.tif"
            if not lidar_path.exists():
                print(f"  SKIP {key}: no matching clipped lidar file")
                continue
            print(f"  WARN {key}: no 10m aggregate, falling back to 3m point sample")

        feats = list_all_features(ee, asset_id)
        if not feats:
            print(f"  SKIP {key}: 0 sampled points")
            continue

        lons = [f["geometry"]["coordinates"][0] for f in feats]
        lats = [f["geometry"]["coordinates"][1] for f in feats]
        props = [f["properties"] for f in feats]

        df = pd.DataFrame(props)
        for b in FEATURES:
            if b not in df.columns:
                df[b] = np.nan

        lidar_vals = lookup_lidar_at_points(lidar_path, lons, lats)
        df["lidar_sd"] = lidar_vals

        with np.errstate(invalid="ignore", divide="ignore"):
            df["elsd"] = df["lidar_sd"] / df["era"]
        df.loc[df["era"] <= 0, "elsd"] = np.nan

        valid = df[FEATURES + ["elsd"]].notna().all(axis=1) & (df["elsd"] > 0.01) & (df["elsd"] < config.ELSD_MAX)
        df = df[valid].copy()
        if df.empty:
            print(f"  SKIP {key}: 0 valid rows after filtering")
            continue

        df["basin"] = basin_code
        df["date"] = date_str
        df = df[FEATURES + ["elsd", "basin", "date"]]
        all_rows.append(df)

        print(
            f"  {basin_code} {date_str}: {len(feats)} sampled, {len(df)} valid, "
            f"elsd mean={df['elsd'].mean():.3f} min={df['elsd'].min():.3f} max={df['elsd'].max():.3f}"
        )

    if not all_rows:
        print("No scenes produced valid rows - aborting.")
        return

    full = pd.concat(all_rows, ignore_index=True)
    out_path = config.TRAINING_TABLE_DIR / "full_training_table.parquet"
    full.to_parquet(out_path, index=False)
    print(f"\nWrote {len(full)} total rows across {len(all_rows)} scenes -> {out_path}")
    print(full.groupby("basin").size())
    print(full["elsd"].describe())


if __name__ == "__main__":
    main()
