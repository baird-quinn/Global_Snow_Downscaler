# ==========================================================================
# STEP 5 - build the predictors (the model's inputs).
#
# Assembles the seven input layers at 10 m for each training scene and pulls
# them down as a stack. The seven are five satellite-embedding axes (compact
# summaries of multi-year Sentinel-2 appearance), ERA5-Land modeled snow
# depth, and a snow-cover-frequency layer (how often the pixel looked snowy
# in past melt seasons - see scf_ndsi.py).
#
# The model's job is to turn coarse modeled snow depth (ERA5-Land, ~9 km)
# into fine detail, using what the satellite imagery says about the ground.
#
# NEEDS    Earth Engine access; the scene table in config.py
# WRITES   ROOT/Predictors/ - one multi-band stack per scene
# RUN      python 05_download_predictor_stacks.py
# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
# ==========================================================================
"""Build the 7-band 10m predictor stack for each training scene, in that
scene's native UTM zone (dynamic per-request UTM, no global CRS), and pull
a sparse sample of points server-side - NOT a full raster download.

Bands: 5 satellite-embedding axes (2017-2024 mean) + ERA5-Land snow_depth
(bilinear, date-matched to the scene) + Sentinel-2-derived SCF (bilinear,
Apr-Aug composite, cloud-percentage filtered, computed on the fly - no
precomputed per-region assets, which is what makes this actually global).

No SNODAS, no lake mask, no physiography, no CDM - matches the locked-in
predictor set.

Architecture note (important, learned the hard way this session): a full
raster download (geemap.download_ee_image) or even a synchronous
.sample().getInfo() call both hit EE's "User memory limit" / concurrent-
request ceilings once the Sentinel-2 SCF collection is realistically sized
(500-1000+ images per basin) - those are interactive-request paths with a
tight budget meant for quick queries. Export.table.toAsset (an async batch
task, the same mechanism the original script used) tolerates the same
computation fine with a generous budget (confirmed: 2000-point sample over
~700 images completed in ~6 min for ~19 EECU-seconds, where the interactive
path failed outright). So: sample sparse points server-side, export via
batch task, and do local lidar lookup by real coordinate afterward (see
06_build_training_table.py) - never touch a full raster.
"""
import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import config

POINTS_PER_SCENE = 40_000
RAW_SAMPLE_ASSET_ROOT = f"projects/{config.PROJECT_ID}/assets/train/global10m_raw"
MANIFEST_PATH = config.TRAINING_TABLE_DIR / "raw_sample_manifest.json"


def utm_epsg_for_lonlat(lon, lat):
    zone = int((lon + 180) // 6) + 1
    return (32600 if lat >= 0 else 32700) + zone


def build_embed_image(ee, epsg, roi_geom):
    # ImageCollection.mean() has no well-defined native projection for a
    # multi-image reduction - EE picks some default (coarse) grid to align
    # the images before combining them, and the reduction itself is computed
    # at that grid. Reprojecting only the aggregate result afterward can't
    # recover fine-scale detail already averaged away at reduction time
    # (confirmed empirically: aggregate-only reproject gave near-zero
    # point-to-point variation at 1km separation). The fix that actually
    # matters is clipping each source image to roi_geom before reducing -
    # a per-image .reproject() on top of that gives the same values but is
    # far more expensive, so it's skipped; reproject the aggregate once.
    crs = f"EPSG:{epsg}"
    col = (
        ee.ImageCollection("GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL")
        .select(config.EMBED_BANDS)
        .filter(ee.Filter.calendarRange(config.EMBED_YEAR_START, config.EMBED_YEAR_END, "year"))
        .filterBounds(roi_geom)
        .map(lambda img: img.clip(roi_geom).resample("bilinear"))
    )
    return col.mean().reproject(crs=crs, scale=config.PREDICTOR_SCALE)


def build_era_image(ee, date_str, epsg):
    crs = f"EPSG:{epsg}"
    t0, t1 = config.era5_window(ee, date_str)
    return (
        ee.ImageCollection("ECMWF/ERA5_LAND/HOURLY")
        .select("snow_depth")
        .filter(ee.Filter.date(t0, t1))
        .first()
        .rename("era")
        .resample("bilinear")
        .reproject(crs=crs, scale=config.PREDICTOR_SCALE)
        .max(0)
    )


def mask_s2_clouds(ee, img):
    scl = img.select("SCL")
    bad = ee.Image(0)
    for c in config.S2_SCL_MASK_CLASSES:
        bad = bad.add(scl.eq(c))
    good_mask = bad.eq(0)
    return img.updateMask(good_mask)


def build_s2_scf_image(ee, roi_geom, epsg, months=None):
    """SCF over the local melt season.

    The month window follows the hemisphere of the UTM zone (see
    config.scf_months_for_epsg); pass `months` to override it explicitly, which
    the original project's validation scripts did, to score both windows
    against the same truth.
    ee.Filter.calendarRange wraps when start > end, so the southern window
    (10, 2) correctly selects Oct, Nov, Dec, Jan, Feb - verified against the
    Yeso collection, which returned exactly months [1, 2, 10, 11, 12].
    """
    crs = f"EPSG:{epsg}"
    m0, m1 = months if months else config.scf_months_for_epsg(epsg)
    col = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(roi_geom)
        .filter(ee.Filter.calendarRange(m0, m1, "month"))
        .filter(ee.Filter.calendarRange(config.S2_SCF_YEAR_START, config.S2_SCF_YEAR_END, "year"))
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", config.S2_MAX_CLOUDY_PIXEL_PERCENT))
        .map(lambda img: mask_s2_clouds(ee, img))
    )

    def ndsi_snow(img):
        img = img.clip(roi_geom).resample("bilinear")
        ndsi = img.normalizedDifference(["B3", "B11"]).rename("NDSI")
        return ndsi.gt(0).rename("SP")

    sp_col = col.map(ndsi_snow)
    return sp_col.mean().rename("scf").reproject(crs=crs, scale=config.PREDICTOR_SCALE)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=None, help="only process the first N scenes (for smoke testing)")
    args = parser.parse_args()

    ee = config.ee_init()
    config.ensure_parent_folders(ee, RAW_SAMPLE_ASSET_ROOT)

    clipped = sorted(config.CLIPPED_LIDAR_DIR.glob("*_clipped.tif"))
    if args.limit:
        clipped = clipped[: args.limit]
    print(f"Found {len(clipped)} clipped lidar scenes to sample predictor points for.")

    tasks = []
    manifest = {}
    for seed, path in enumerate(clipped):
        basin_code, date_raw, _ = path.stem.split("_")
        date_str = f"{date_raw[0:4]}-{date_raw[4:6]}-{date_raw[6:8]}"
        asset_id = f"{RAW_SAMPLE_ASSET_ROOT}/{basin_code}_{date_raw}"

        try:
            ee.data.getAsset(asset_id)
            print(f"  SKIP (exists): {basin_code}_{date_raw}")
            manifest[f"{basin_code}_{date_raw}"] = {"basin": basin_code, "date": date_str, "asset_id": asset_id}
            continue
        except Exception:
            pass

        roi_asset = config.BASINS[basin_code]["roi_asset"]
        roi = ee.FeatureCollection(roi_asset).geometry()
        lon, lat = roi.centroid(maxError=100).coordinates().getInfo()
        epsg = utm_epsg_for_lonlat(lon, lat)

        embed = build_embed_image(ee, epsg, roi)
        era = build_era_image(ee, date_str, epsg)
        scf = build_s2_scf_image(ee, roi, epsg)
        stack = embed.addBands(era).addBands(scf).clip(roi)

        sample = stack.sample(region=roi, scale=config.PREDICTOR_SCALE, numPixels=POINTS_PER_SCENE, seed=seed, geometries=True)

        task = ee.batch.Export.table.toAsset(
            collection=sample, description=f"sample_{basin_code}_{date_raw}", assetId=asset_id
        )
        task.start()
        tasks.append((task, f"{basin_code}_{date_raw}", basin_code, date_str, asset_id))
        print(f"  started: {basin_code} {date_str} -> EPSG:{epsg} -> {asset_id}")

    failed = []
    if tasks:
        print(f"\nPolling {len(tasks)} export tasks...")
        pending = list(tasks)
        t0 = time.time()
        while pending:
            time.sleep(20)
            still = []
            for task, name, basin_code, date_str, asset_id in pending:
                state = task.status()["state"]
                if state == "COMPLETED":
                    print(f"  [{time.time()-t0:.0f}s] DONE: {name}")
                    manifest[name] = {"basin": basin_code, "date": date_str, "asset_id": asset_id}
                elif state in ("FAILED", "CANCELLED"):
                    # skip failures rather than retry - a handful of dropped
                    # scenes out of ~26 doesn't meaningfully hurt training
                    print(f"  [{time.time()-t0:.0f}s] {state} (skipping): {name} -> {task.status().get('error_message')}")
                    failed.append(name)
                else:
                    still.append((task, name, basin_code, date_str, asset_id))
            pending = still
            if pending:
                print(f"  [{time.time()-t0:.0f}s] ...{len(pending)} still running")

    if failed:
        print(f"\n{len(failed)} scene(s) skipped due to export failure: {failed}")

    with open(MANIFEST_PATH, "w") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nWrote manifest ({len(manifest)} scenes) -> {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
