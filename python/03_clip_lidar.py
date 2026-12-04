# ==========================================================================
# STEP 3 - cut the lidar down to the basin.
#
# A delivered lidar tile covers more than the basin of interest. This clips
# each one to its basin outline so later steps only ever see pixels inside
# the area the model is being trained on.
#
# NEEDS    step 2's downloads, and a basin-outline polygon in Earth Engine per
#          basin (`roi_asset` in config.py). Those polygons are private to the
#          original project - supply your own to rebuild from scratch.
# WRITES   ROOT/TrainingLidar/clipped/
# RUN      python 03_clip_lidar.py
# ==========================================================================
"""Clip each downloaded 3m ASO lidar GeoTIFF to its basin's ROI polygon, locally.

No EE upload involved - this stays entirely on disk. ROI geometry is pulled
from the existing EE FeatureCollection assets via .getInfo() (small vector
read, not a raster upload) and reprojected to match each raster's native CRS
before masking.
"""
import re
import sys
from pathlib import Path

import rasterio
import rasterio.mask
import rasterio.warp

sys.path.insert(0, str(Path(__file__).parent))
import config

# ASO product-code prefix -> basin code in config.BASINS
CODE_TO_BASIN = {
    "USCATB": "tb",
    "USCATE": "tb",
    "USCAKC": "kc",
    "USCORG": "rg",
    "USCOGT": "gt",
    "USWAOL": "ol",
}

FNAME_RE = re.compile(r"ASO_3M_SD_(US[A-Z]{4})_(\d{8})\.tif$", re.IGNORECASE)

_roi_cache = {}


def get_roi_geometry(ee, roi_asset):
    if roi_asset not in _roi_cache:
        fc = ee.FeatureCollection(roi_asset)
        geom = fc.geometry().getInfo()  # GeoJSON, EPSG:4326
        _roi_cache[roi_asset] = geom
    return _roi_cache[roi_asset]


def clip_one(ee, tif_path: Path):
    m = FNAME_RE.search(tif_path.name)
    if not m:
        print(f"  SKIP (unrecognized filename): {tif_path.name}")
        return None
    code, date_raw = m.groups()
    basin_code = CODE_TO_BASIN.get(code.upper())
    if basin_code is None:
        print(f"  SKIP (unknown basin code {code}): {tif_path.name}")
        return None
    date_str = f"{date_raw[0:4]}-{date_raw[4:6]}-{date_raw[6:8]}"

    roi_asset = config.BASINS[basin_code]["roi_asset"]
    roi_geom_4326 = get_roi_geometry(ee, roi_asset)

    with rasterio.open(tif_path) as src:
        roi_geom_native = rasterio.warp.transform_geom("EPSG:4326", src.crs, roi_geom_4326)
        out_image, out_transform = rasterio.mask.mask(src, [roi_geom_native], crop=True, filled=True)
        out_meta = src.meta.copy()
        out_meta.update({
            "height": out_image.shape[1],
            "width": out_image.shape[2],
            "transform": out_transform,
        })

    out_name = f"{basin_code}_{date_raw}_clipped.tif"
    out_path = config.CLIPPED_LIDAR_DIR / out_name
    with rasterio.open(out_path, "w", **out_meta) as dst:
        dst.write(out_image)

    print(f"  OK: {tif_path.name} -> {out_name}  shape={out_image.shape} crs={out_meta['crs']}")
    return {"basin": basin_code, "date": date_str, "path": out_path}


def main():
    ee = config.ee_init()
    tifs = sorted(config.TRAINING_LIDAR_DIR.glob("ASO_3M_SD_*.tif"))
    print(f"Found {len(tifs)} downloaded lidar GeoTIFFs to clip.")
    results = []
    for tif_path in tifs:
        r = clip_one(ee, tif_path)
        if r:
            results.append(r)
    print(f"\nClipped {len(results)}/{len(tifs)} scenes into {config.CLIPPED_LIDAR_DIR}")
    by_basin = {}
    for r in results:
        by_basin.setdefault(r["basin"], []).append(r["date"])
    for basin, dates in by_basin.items():
        print(f"  {basin}: {len(dates)} scenes -> {sorted(dates)}")


if __name__ == "__main__":
    main()
