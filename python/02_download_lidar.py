# ==========================================================================
# STEP 2 - get the ground truth.
#
# Downloads airborne-lidar snow-depth rasters (ASO, 3 m) for the training
# basins from NSIDC. These are the "right answers" the model learns to
# predict: a snow depth per pixel, measured from an aircraft.
#
# NEEDS    NASA Earthdata credentials in a ~/.netrc file, and the basin/date
#          table in config.py
# WRITES   ROOT/TrainingLidar/ - one GeoTIFF per basin and flight date
# RUN      python 02_download_lidar.py
# NOTE     this is the slowest step and the one most likely to need retries;
#          NSIDC rate-limits and occasionally drops connections.
# ==========================================================================
"""Download 3m ASO lidar for the training basins (TB/TE, KC, GT, RG) via NSIDC CMR.

Run modes:
    python 02_download_lidar.py --dry-run    (default) just search + print, no download
    python 02_download_lidar.py --download   actually download matched granules

Uses each basin's ROI bounding box (pulled from the EE FeatureCollection) as a
CMR spatial filter, combined with a +/-1 day window around each known lidar
acquisition date, so we don't have to guess the exact 3m granule filename
pattern up front.
"""
import argparse
import importlib.util
import sys
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import config

# NSIDC generates a download helper for you when you order a dataset from
# https://nsidc.org/data/aso_3m_sd - sign in, add granules to a cart, and
# choose the Python download script. Save it in your data folder under this
# name, or point this at wherever you put it. It is not shipped with this
# repository: it is NSIDC's file, not ours, and the copy you are given is
# stamped with your own order.
NSIDC_SCRIPT = config.ROOT / "nsidc-download_ASO_3M_SD.001.py"

spec = importlib.util.spec_from_file_location("nsidc_downloader", NSIDC_SCRIPT)
nsidc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(nsidc)


def bbox_for_roi(ee, roi_asset):
    fc = ee.FeatureCollection(roi_asset)
    bounds = fc.geometry().bounds(maxError=100).coordinates().getInfo()[0]
    lons = [pt[0] for pt in bounds]
    lats = [pt[1] for pt in bounds]
    # pad slightly since ASO footprints extend a bit beyond hand-drawn ROI
    pad = 0.02
    return f"{min(lons)-pad},{min(lats)-pad},{max(lons)+pad},{max(lats)+pad}"


def search_date(bbox, date_str, filename_filter, window_days=1, quiet=True):
    d = datetime.strptime(date_str, "%Y-%m-%d")
    t_start = (d - timedelta(days=window_days)).strftime("%Y-%m-%dT00:00:00Z")
    t_end = (d + timedelta(days=window_days)).strftime("%Y-%m-%dT23:59:59Z")
    return nsidc.cmr_search(
        short_name="ASO_3M_SD",
        version="1",
        time_start=t_start,
        time_end=t_end,
        bounding_box=bbox,
        filename_filter=filename_filter,
        quiet=quiet,
    )


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--download", action="store_true", help="actually download; default is dry-run search only")
    parser.add_argument("--basin", default=None, help="restrict to one basin code (tb/kc/rg/gt) for testing")
    args = parser.parse_args()

    ee = config.ee_init()

    all_urls = []
    missing = []

    basins = {args.basin: config.BASINS[args.basin]} if args.basin else config.BASINS

    for basin_code, info in basins.items():
        bbox = bbox_for_roi(ee, info["roi_asset"])
        filename_filter = ",".join(info["nsidc_filters"])
        print(f"\n=== {basin_code} === bbox={bbox} filter={filename_filter}")
        for date_str, product_code in info["dates"]:
            urls = search_date(bbox, date_str, filename_filter, window_days=1)
            if not urls:
                # widen the window once before giving up
                urls = search_date(bbox, date_str, filename_filter, window_days=4)
                if urls:
                    print(f"  {date_str} ({product_code}): found with widened +/-4d window")
            urls = [u for u in urls if u.lower().endswith(".tif")]
            if not urls:
                print(f"  {date_str} ({product_code}): NO MATCHES")
                missing.append((basin_code, date_str))
                continue
            if len(urls) > 1:
                # widened window can pick up an adjacent-day flight too; keep
                # only the one whose filename date is closest to the target
                target = d = datetime.strptime(date_str, "%Y-%m-%d")

                def date_from_fname(u):
                    stem = u.split("/")[-1].rsplit(".", 1)[0]
                    ds = stem.split("_")[-1]
                    return datetime.strptime(ds, "%Y%m%d")

                urls.sort(key=lambda u: abs((date_from_fname(u) - target).days))
                print(f"  {date_str} ({product_code}): {len(urls)} candidates, keeping closest: {urls[0].split('/')[-1]}")
                urls = urls[:1]
            fname = urls[0].split("/")[-1]
            print(f"  {date_str} ({product_code}): {fname}")
            all_urls.extend(urls)

    print(f"\nTotal granule URLs found: {len(all_urls)}")
    if missing:
        print(f"Dates with NO matches ({len(missing)}):")
        for basin_code, date_str in missing:
            print(f"  {basin_code} {date_str}")

    if args.download:
        config.TRAINING_LIDAR_DIR.mkdir(parents=True, exist_ok=True)
        import os
        os.chdir(config.TRAINING_LIDAR_DIR)
        print(f"\nDownloading {len(all_urls)} files to {config.TRAINING_LIDAR_DIR} ...")
        nsidc.cmr_download(all_urls, force=False, quiet=False)
    else:
        print("\nDry run only - rerun with --download to actually fetch files.")


if __name__ == "__main__":
    main()
