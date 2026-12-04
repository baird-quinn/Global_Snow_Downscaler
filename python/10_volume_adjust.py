# ==========================================================================
# STEP 10 - USING THE MODEL (2 of 2): correct the total volume.
#
# The model places snow well but inherits its overall magnitude from
# ERA5-Land, which is biased. This applies a single multiplicative correction
# to a prediction raster so the total snow volume matches an independent
# estimate. Outputs named `_voladj` elsewhere in the project came from here.
#
# A per-grid-cell version of this correction was tried and rejected: it
# de-amplified deep snow and flattened real terrain contrast.
#
# NEEDS    a prediction raster from step 9
# WRITES   a corrected GeoTIFF
# RUN      python 10_volume_adjust.py --help
# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
# ==========================================================================
"""Apply the volume (bias) correction to a regional map from
09_predict_polygon.py, locally - no Earth Engine compute.

    python 10_volume_adjust.py Validation/regional/norway_strips_20090421_pred10m.tif

ONE SCALAR FOR THE WHOLE RASTER: mean ERA5-Land depth over the raster divided
by the model's mean over the same pixels, applied uniformly. Because it is a
single positive scalar, the spatial pattern and Pearson r against any truth are
unchanged - only the magnitude moves. ubRMSE is NOT simply scaled with it: it
is sqrt(var(pred) + var(obs) - 2cov), so rescaling the prediction moves it
toward, or past, the truth's own spread. Measured over the 2009 Hardangervidda
strips, a factor of 0.576 took ubRMSE from 0.95 m to 0.90 m, not to 0.55 m.

HOW IT DIFFERS from the volume factor in the validation pipeline
(the per-basin scalar correction). There, a site smaller than an
ERA5 cell is corrected by the mean over the WHOLE cells containing it, because
a small footprint is generally not representative of the cell ERA5 describes
(typically it is the higher, snowier part). A regional map is the opposite
case: it already spans many whole cells, so the raster's own extent IS the
reference footprint and no buffering is needed.

WHICH PIXELS COUNT, following that same function:
  * glacier pixels are excluded from both means - ERA5-Land pins glacier cells
    at 33.33 m, and a handful of them would otherwise swamp the average. Note
    that ERA5-Land flags NONE in the Hardangervidda block, Hardangerjokulen
    included: its glacier mask is coarser than the ice it sits on;
  * water is NOT excluded, because the validated factors included lakes and
    dropping them here would make this factor mean something different;
  * the model mean is taken from pred_unmasked, so the two means cover exactly
    the same ground;
  * the factor is clamped to [0.1, 10] and falls back to 1 if the model mean is
    below 0.01 m, both as in the Python implementation.

ERA5 CAVEAT. The `era` band is ERA5-Land resampled bilinearly to the model
grid, which is what the model consumed. The mean of that field over a large
area is within a fraction of a percent of the mean of the native cells, but it
is not identical; the number printed as "native-cell mean" is the unresampled
comparison, for the record.

Output: <input stem>_voladj.tif, one band `pred_corr` = pred x factor, carrying
the same no-data pattern as `pred` (ERA5 glacier cells and open water), with
the factor and its provenance written into the file's metadata.
"""
import argparse
import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import Window

sys.path.insert(0, str(Path(__file__).parent))
import config

FACTOR_MIN, FACTOR_MAX = 0.1, 10.0
MIN_MODEL_MEAN = 0.01     # m; below this the factor is meaningless
ROW_BLOCK = 512


def band_index(ds, name):
    if name not in ds.descriptions:
        raise SystemExit(f"{ds.name}: no band '{name}' (has {ds.descriptions})")
    return ds.descriptions.index(name) + 1


def means(path):
    """Streaming sums of pred_unmasked and era over glacier-free pixels."""
    with rasterio.open(path) as ds:
        i_pred = band_index(ds, "pred_unmasked")
        i_era = band_index(ds, "era")
        i_hal = band_index(ds, "era_glacier_halo")
        s_pred = s_era = 0.0
        n = 0
        n_glacier = 0
        for r0 in range(0, ds.height, ROW_BLOCK):
            h = min(ROW_BLOCK, ds.height - r0)
            w = Window(0, r0, ds.width, h)
            p = ds.read(i_pred, window=w).astype("float64")
            e = ds.read(i_era, window=w).astype("float64")
            g = ds.read(i_hal, window=w).astype("float64")
            ok = np.isfinite(p) & np.isfinite(e)
            glacier = ok & np.isfinite(g) & (g > 0.5)
            n_glacier += int(glacier.sum())
            ok &= ~glacier
            s_pred += float(p[ok].sum())
            s_era += float(e[ok].sum())
            n += int(ok.sum())
    if n == 0:
        raise SystemExit(f"{path}: no valid pixels")
    return s_pred / n, s_era / n, n, n_glacier


def native_era_mean(ee, path, date):
    """ERA5-Land's own cell values over the raster, unresampled - a check on
    the bilinear band's mean, not the number used."""
    with rasterio.open(path) as ds:
        b = ds.bounds
        crs = str(ds.crs)
    roi = ee.Geometry.Rectangle([b.left, b.bottom, b.right, b.top], crs, False)
    t0, t1 = config.era5_window(ee, date)
    img = (ee.ImageCollection("ECMWF/ERA5_LAND/HOURLY").filterDate(t0, t1)
           .select("snow_depth").first().max(0))
    return img.reduceRegion(ee.Reducer.mean(), roi, 1000, maxPixels=1e9,
                            bestEffort=True).values().get(0).getInfo()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("raster", help="a map from 09_predict_polygon.py")
    ap.add_argument("--date", default=None,
                    help="YYYY-MM-DD for the native-ERA5 check (default: parsed from the name)")
    ap.add_argument("--no-check", action="store_true", help="skip the Earth Engine check")
    args = ap.parse_args()
    path = Path(args.raster)
    if not path.exists():
        raise SystemExit(f"no such raster: {path}")

    m_pred, m_era, n, n_glacier = means(path)
    factor = 1.0 if m_pred < MIN_MODEL_MEAN else m_era / m_pred
    factor = float(np.clip(factor, FACTOR_MIN, FACTOR_MAX))
    # Area from the raster's OWN pixel size, not an assumed 10 m: these maps
    # are exported at whatever --out-scale step 9 was given, and hardcoding 10 m
    # reported Oregon's 254,000 km2 as 2,537.
    with rasterio.open(path) as _ds:
        _px = abs(_ds.transform.a)
    print(f"{path.name}: {n:,} pixels "
          f"({n * _px * _px * 1e-6:,.0f} km2 at {_px:.0f} m), "
          f"{n_glacier:,} glacier pixels excluded")
    print(f"  model mean {m_pred:.4f} m | ERA5 mean {m_era:.4f} m -> factor {factor:.4f}")

    date = args.date
    if date is None:
        digits = "".join(c for c in path.stem.split("_pred")[0][-8:] if c.isdigit())
        date = f"{digits[:4]}-{digits[4:6]}-{digits[6:]}" if len(digits) == 8 else None
    if not args.no_check and date:
        try:
            nat = native_era_mean(config.ee_init(), path, date)
            print(f"  native-cell ERA5 mean {nat:.4f} m ({100 * (m_era - nat) / nat:+.2f}% "
                  f"against the bilinear band used above)")
        except Exception as ex:
            print(f"  native-ERA5 check skipped ({str(ex)[:70]})")

    out = path.with_name(path.stem + "_voladj.tif")
    with rasterio.open(path) as ds:
        i_pred = band_index(ds, "pred")
        prof = ds.profile
        prof.update(count=1, dtype="float32", compress="lzw", predictor=2,
                    tiled=True, blockxsize=512, blockysize=512, nodata=np.nan)
        with rasterio.open(out, "w", **prof) as dst:
            for r0 in range(0, ds.height, ROW_BLOCK):
                h = min(ROW_BLOCK, ds.height - r0)
                w = Window(0, r0, ds.width, h)
                p = ds.read(i_pred, window=w).astype("float32")
                p[~np.isfinite(p)] = np.nan
                dst.write((p * factor).astype("float32"), 1, window=w)
            dst.set_band_description(1, "pred_corr")
            dst.update_tags(
                volume_factor=f"{factor:.6f}",
                factor_method="mean(ERA5 bilinear) / mean(model), whole raster, "
                              "glacier pixels excluded, water included",
                model_mean_m=f"{m_pred:.6f}", era_mean_m=f"{m_era:.6f}",
                n_pixels=str(n), source=path.name)
    print(f"  wrote {out}")


if __name__ == "__main__":
    main()
