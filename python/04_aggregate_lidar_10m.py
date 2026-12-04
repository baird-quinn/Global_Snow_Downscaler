# ==========================================================================
# STEP 4 - put the truth on the model's grid.
#
# The lidar is 3 m; the model predicts at 10 m. This averages each clipped
# raster onto the 10 m grid, so one training row is one 10 m cell with a mean
# observed snow depth rather than a single 3 m spot measurement.
#
# WHY AVERAGING AND NOT SAMPLING: a single 3 m pixel inside a 10 m cell is a
# noisy draw from whatever is in that cell. Averaging measurably improved
# transfer to an unseen site (Pearson r 0.580 -> 0.667).
#
# NEEDS    step 3's clipped rasters
# WRITES   the 10 m target rasters used to label the training rows
# RUN      python 04_aggregate_lidar_10m.py
# ==========================================================================
"""Aggregate every clipped 3 m ASO lidar raster to a 10 m mean target.

Why: the model predicts at 10 m, but 06_build_training_table.py was reading a
single 3 m pixel per 10 m training point. That is a point sample, not a 10 m
target, and it biases training wherever snow cover is patchy - a 10 m cell that
is 60% bare ground and 40% drift should train the model toward the cell mean,
but point-sampling either lands on bare ground (elsd ~0, dropped by the
elsd > 0.01 filter) or on the drift (elsd far too high). The surviving rows are
then a biased sample of drifts.

Measured on the Olympics, which are 62% snow-free in February: the 3 m
point-sample path gave a mean lidar of 2.58 m against the raster's true 0.556 m,
and adding those rows dropped MCS Pearson r from 0.580 to 0.465. The effect is
masked in the Sierra/Colorado basins only because their snow cover is more
continuous - it is present there too, just smaller.

Averaging with a masked read so nodata does not pollute the cell mean.
"""
import sys
import time
from pathlib import Path

import numpy as np
import rasterio
import rasterio.warp
from rasterio.enums import Resampling

sys.path.insert(0, str(Path(__file__).parent))
import config

TARGET_SCALE = config.PREDICTOR_SCALE  # 10 m


def aggregate(src_p: Path, out_p: Path, target=TARGET_SCALE):
    with rasterio.open(src_p) as s:
        native = abs(s.transform.a)
        f = target / native
        if f <= 1.01:
            return None, f"already >= {target} m ({native:.1f} m)"
        h, w = int(s.height / f), int(s.width / f)
        nd = s.nodata if s.nodata is not None else -9999.0
        dst_transform = s.transform * s.transform.scale(f, f)
        # A plain decimated read with Resampling.average does NOT honour the
        # nodata mask - GDAL averages the raw -9999 fill straight into the cell
        # means (caught it giving rg_20160403 a mean of -369.9). Those cells
        # then get silently dropped by the elsd filter downstream, quietly
        # discarding every cell adjacent to a data gap. reproject() with
        # src_nodata set skips fill pixels when forming each average instead.
        arr = np.full((h, w), nd, dtype="float32")
        rasterio.warp.reproject(
            source=rasterio.band(s, 1), destination=arr,
            src_transform=s.transform, src_crs=s.crs, src_nodata=nd,
            dst_transform=dst_transform, dst_crs=s.crs, dst_nodata=nd,
            resampling=Resampling.average,
        )
        prof = s.profile.copy()
        # drop the source's block layout: it is sized for the 3 m grid and
        # GDAL rejects tiled output whose blocks are not multiples of 16
        for k in ("blockxsize", "blockysize", "tiled", "interleave"):
            prof.pop(k, None)
        prof.update(height=h, width=w, dtype="float32", nodata=nd,
                    transform=dst_transform, compress="deflate")
    with rasterio.open(out_p, "w", **prof) as o:
        o.write(arr, 1)
    v = arr[(arr != nd) & np.isfinite(arr)]
    if v.size == 0:
        return None, "no valid pixels"
    return dict(n=int(v.size), mean=float(v.mean()), zeros=float((v == 0).mean()),
                p95=float(np.percentile(v, 95)), native=native, w=w, h=h), None


def main():
    srcs = sorted(config.CLIPPED_LIDAR_DIR.glob("*_clipped.tif"))
    print(f"Aggregating {len(srcs)} clipped rasters to {TARGET_SCALE} m ...\n")
    t0 = time.time()
    done = skipped = 0
    for p in srcs:
        out = p.with_name(p.stem + f"{TARGET_SCALE}m.tif")
        if out.exists():
            print(f"  exists: {out.name}")
            skipped += 1
            continue
        try:
            st, err = aggregate(p, out)
        except Exception as e:
            print(f"  FAILED {p.name}: {str(e)[:90]}")
            continue
        if err:
            print(f"  SKIP {p.name}: {err}")
            continue
        done += 1
        print(f"  [{time.time()-t0:6.0f}s] {out.name}: {st['w']}x{st['h']} "
              f"from {st['native']:.1f} m  mean={st['mean']:.3f} "
              f"zeros={100*st['zeros']:.1f}% p95={st['p95']:.2f}", flush=True)
    print(f"\nDone: {done} written, {skipped} already present, "
          f"{time.time()-t0:.0f}s total -> {config.CLIPPED_LIDAR_DIR}")


if __name__ == "__main__":
    main()
