# ==========================================================================
# STEP 9 - USING THE MODEL (1 of 2): predict snow depth anywhere, any date.
#
# Builds the seven predictors over a bounding box for a given date, runs the
# classifier over them, and exports the result as a GeoTIFF. This is the
# script that turns the model into a map.
#
# The raw output is a RELATIVE depth multiplied by ERA5-Land's own depth for
# that date, so it inherits ERA5-Land's volume. Step 10 corrects that.
#
# NEEDS    a classifier asset (yours, or the published one - see README)
# WRITES   a prediction GeoTIFF
# RUN      python 09_predict_polygon.py --help
# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
# ==========================================================================
"""Regional snow-depth map for any bounding box and date, WITHOUT the volume
(bias) correction - no lidar, no sampling, just the model applied to a region.

    python 09_predict_polygon.py --name nz_southern_alps --date 2004-08-15 \
        --bbox 168.4 -45.0 171.6 -42.8 --out-scale 100
    python 09_predict_polygon.py ... --compute-scale 100     # cheap preview

Output: Validation/regional/<name>_<YYYYMMDD>_pred<out-scale>m.tif with bands
    pred                 snow depth (m) = classify(rf) * era, UNADJUSTED, NaN on
                         the ERA5 glacier halo and on open water
    pred_unmasked        the same without those masks
    era                  ERA5-Land snow depth that day (m)
    scf                  Sentinel-2 snow-cover frequency climatology
    water_frac           JRC surface water (>= 50% occurrence) - lakes read as snow in SCF
    era_glacier_halo     pixels whose bilinear ERA5 draws on a 33.33 m glacier cell
    era_beyond_training  ERA5 above 3.23 m, the v2 training maximum (flag only)
Kept out of Validation/maps on purpose: in the original project a comparison
script globbed that folder for scenes that have lidar truth, and a regional
map has none.

WHAT --compute-scale MEANS. The model was trained on, and validated with,
predictors at 10 m (config.PREDICTOR_SCALE). At --compute-scale 10 (default)
the prediction is made at 10 m and then mean-aggregated to --out-scale - the
same route as every validation map. Cost scales with the 10 m pixel count
(past maps: ~400-850 EECU-s per 10 m megapixel), and the 10 m Sentinel-2 SCF
composite dominates it. --compute-scale 100 builds the predictors at 100 m
and classifies those: ~100x cheaper, but it is NOT the same map - a forest of
averaged inputs is not the average of the forest's outputs, so expect a
smoother field whose depths have never been validated. Use it as a preview.

WHY THE DATE CAN BE EARLY 2000s. Only ERA5-Land is date-specific. The
embedding bands are the 2017-2024 annual mean and SCF is a 2019-2024 seasonal
climatology (config), so for any date the model sees today's landscape and
snow-persistence pattern with that day's ERA5 - true of every date it is run on.
"""
import argparse
import json
import importlib.util
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import config

_spec = importlib.util.spec_from_file_location(
    "predictor_stacks", Path(__file__).parent / "05_download_predictor_stacks.py")
PS = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(PS)

OUT_DIR = config.ROOT / "Validation" / "regional"
# deepest ERA5 snow depth among the 200,000 v2 training points (queried from
# the batch manifest assets, 2026-09-18); above it the model extrapolates
ERA_TRAIN_MAX = 3.23


def utm_epsg(lon, lat):
    zone = int((lon + 180) // 6) + 1
    return (32700 if lat < 0 else 32600) + zone


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--date", required=True)
    where = ap.add_mutually_exclusive_group(required=True)
    where.add_argument("--bbox", nargs=4, type=float, metavar=("W", "S", "E", "N"),
                       help="lon/lat box")
    where.add_argument("--us-state", metavar="NAME",
                       help="a US state polygon from TIGER/2018/States, e.g. "
                            "\"Oregon\". Uses the real outline, so no compute is "
                            "spent on ocean or neighboring states.")
    where.add_argument("--center", nargs=2, type=float, metavar=("LON", "LAT"),
                       help="with --size-km: an exact rectangle in UTM meters, so the "
                            "output has exactly that aspect (e.g. 13:6 for a slide)")
    ap.add_argument("--size-km", nargs=2, type=float, metavar=("W", "H"))
    ap.add_argument("--out-scale", type=int, default=100)
    ap.add_argument("--crs", default=None,
                    help="force an output CRS (default: the UTM zone of the center). "
                         "Use the truth product's CRS when the map is meant to be "
                         "compared cell-by-cell in a GIS - EPSG:25833 for Hardangervidda.")
    ap.add_argument("--classifier", default="v4all",
                    help="which model to apply, BY NAME, from "
                         "<ROOT>/Validation/subset_classifiers.json (that file "
                         "ships in python/ - copy it there). v4all is the "
                         "default and is the reference 100-tree model; "
                         "v4all_lite is 30 trees and much faster; the _noscf "
                         "variants drop snow-cover frequency. Two names are "
                         "special and need no spec file: v2 uses "
                         "CLASSIFIER_ASSET_ID from your config, lite uses its "
                         "30-tree sibling.")
    ap.add_argument("--compute-scale", type=int, default=config.PREDICTOR_SCALE)
    ap.add_argument("--skip-download", action="store_true")
    args = ap.parse_args()
    if args.out_scale < args.compute_scale:
        raise SystemExit("--out-scale must be >= --compute-scale")
    if args.center and not args.size_km:
        raise SystemExit("--center needs --size-km")

    ee = config.ee_init()
    if args.us_state:
        fc = (ee.FeatureCollection("TIGER/2018/States")
              .filter(ee.Filter.eq("NAME", args.us_state)))
        if fc.size().getInfo() != 1:
            raise SystemExit(f"TIGER/2018/States has no unique NAME={args.us_state!r}")
        roi = fc.geometry()
        c = roi.centroid(1000).coordinates().getInfo()
        epsg = utm_epsg(c[0], c[1])
        crs = args.crs or f"EPSG:{epsg}"
    elif args.bbox:
        w, s, e, n = args.bbox
        epsg = utm_epsg((w + e) / 2, (s + n) / 2)
        crs = args.crs or f"EPSG:{epsg}"
        roi = ee.Geometry.Rectangle([w, s, e, n], None, False)
    else:
        from pyproj import Transformer
        clon, clat = args.center
        epsg = utm_epsg(clon, clat)
        crs = f"EPSG:{epsg}"
        crs = args.crs or crs
        cx, cy = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform(clon, clat)
        # snap to the output grid so the pixel count is exactly size / scale
        hw, hh = args.size_km[0] * 500, args.size_km[1] * 500
        cx = round(cx / args.out_scale) * args.out_scale
        cy = round(cy / args.out_scale) * args.out_scale
        roi = ee.Geometry.Rectangle([cx - hw, cy - hh, cx + hw, cy + hh], crs, False)
        print(f"UTM box {cx - hw:.0f},{cy - hh:.0f} -> {cx + hw:.0f},{cy + hh:.0f} "
              f"= {args.size_km[0]:g} x {args.size_km[1]:g} km "
              f"({args.size_km[0] * 1000 / args.out_scale:.0f} x "
              f"{args.size_km[1] * 1000 / args.out_scale:.0f} px)")
    tag = f"{args.name}_{args.date.replace('-', '')}"
    km2 = roi.area(100).getInfo() / 1e6
    print(f"{tag}: {km2:,.0f} km2, {crs}, model at {args.compute_scale} m -> "
          f"output {args.out_scale} m  (~{km2 * 1e6 / args.compute_scale ** 2 / 1e6:,.0f} Mpx computed)")

    # The melt-season window is picked from the EPSG code's UTM zone, and a
    # forced non-UTM CRS (EPSG:25833 here) silently falls back to the northern
    # one - right for Norway, wrong for anything south of the equator. Decide
    # it from the center latitude instead and say so.
    saved_months = config.SCF_MONTHS_OVERRIDE
    if not (32600 <= int(str(crs).split(":")[1]) < 32800):
        lon_c, lat_c = roi.centroid(1000).coordinates().getInfo()
        config.SCF_MONTHS_OVERRIDE = config.scf_months_for_epsg(utm_epsg(lon_c, lat_c))
        print(f"  non-UTM CRS {crs}: SCF months forced to "
              f"{config.SCF_MONTHS_OVERRIDE} from latitude {lat_c:.2f}")

    # the predictor builders read config.PREDICTOR_SCALE at call time
    saved = config.PREDICTOR_SCALE
    config.PREDICTOR_SCALE = args.compute_scale
    try:
        if args.classifier == "v2":
            rf_asset = config.CLASSIFIER_ASSET_ID
        elif args.classifier == "lite":
            rf_asset = (f"projects/{config.PROJECT_ID}/assets/RF/"
                        "global_snow_depth_rf_v2_lite")
        else:
            # Models are named, not path-addressed, so that a map records
            # WHICH model made it. The spec file ships in python/ and has to
            # be copied to <ROOT>/Validation/ - see README.md.
            sp = config.ROOT / "Validation" / "subset_classifiers.json"
            if not sp.exists():
                raise SystemExit(
                    f"no classifier spec file at {sp}.\n"
                    "subset_classifiers.json ships in this repository's "
                    "python/ folder - copy it there, or pass --classifier v2 "
                    "to use CLASSIFIER_ASSET_ID from your config instead.")
            specs = json.loads(sp.read_text())
            if args.classifier not in specs:
                raise SystemExit(f"unknown classifier {args.classifier!r}; "
                                 f"{sp.name} has {sorted(specs)}, and v2 and "
                                 "lite are accepted without it")
            rf_asset = specs[args.classifier]["asset"]
        print(f"  classifier: {rf_asset.split('/')[-1]}")
        rf = ee.Classifier.load(rf_asset)
        # the predictor builders take an EPSG code, so pass the one actually used
        epsg_used = int(str(crs).split(":")[1])
        embed = PS.build_embed_image(ee, epsg_used, roi)
        era = PS.build_era_image(ee, args.date, epsg_used)
        scf = PS.build_s2_scf_image(ee, roi, epsg_used)
    finally:
        config.PREDICTOR_SCALE = saved
        config.SCF_MONTHS_OVERRIDE = saved_months
    stack = embed.addBands(era).addBands(scf)
    raw = stack.classify(rf).multiply(stack.select("era")).rename("pred_unmasked")

    # --- flags, found on the Southern Alps preview ------------------------
    # 1. ERA5-Land glacier cells carry a fixed 33.33 m "snow depth"; the
    #    bilinear resample in build_era_image spreads it to every pixel whose
    #    bilinear support includes one. Resampling the glacier INDICATOR the
    #    same way and keeping > 0 flags exactly those pixels - a focalMax halo
    #    would over-mask by half a cell on every side.
    t0_, t1_ = config.era5_window(ee, args.date)
    col_ = ee.ImageCollection("ECMWF/ERA5_LAND/HOURLY").filterDate(t0_, t1_).select("snow_depth")
    nat = col_.first().projection()
    halo = (col_.first().gte(30).unmask(0).toFloat()
            .setDefaultProjection(nat).resample("bilinear").gt(0)
            .rename("era_glacier_halo"))
    # 2. open water has a high NDSI, so the S2 SCF climatology reads lakes as
    #    snow; JRC surface water present in >= 50% of observations
    water = (ee.Image("JRC/GSW1_4/GlobalSurfaceWater").select("occurrence").unmask(0)
             .gte(50).rename("water_frac"))
    # 3. ERA5 deeper than anything in the v2 training set (max 3.23 m): the
    #    model is extrapolating there - flagged, not masked
    beyond = stack.select("era").gt(ERA_TRAIN_MAX).And(halo.Not()).rename("era_beyond_training")
    pred = raw.updateMask(halo.Not().And(water.lt(0.5))).rename("pred")
    img = (pred.addBands(raw).addBands(stack.select(["era", "scf"]))
           .addBands(water).addBands(halo).addBands(beyond).toFloat())
    if args.out_scale > args.compute_scale:
        k = int(round(args.out_scale / args.compute_scale))
        img = (img.reduceResolution(reducer=ee.Reducer.mean(), maxPixels=k * k + 16)
               .reproject(crs=crs, scale=args.out_scale))
    img = img.clip(roi)

    tag = tag if args.classifier == "v2" else f"{tag}_{args.classifier}"
    asset_id = f"projects/{config.PROJECT_ID}/assets/_region_{tag}_{args.out_scale}m"
    try:
        ee.data.getAsset(asset_id)
        print(f"reusing existing asset {asset_id}")
    except Exception:
        task = ee.batch.Export.image.toAsset(
            image=img, description=f"region_{tag}", assetId=asset_id, region=roi,
            scale=args.out_scale, crs=crs, maxPixels=1e13)
        task.start()
        t0 = time.time()
        print(f"export started -> {asset_id}")

        def status():
            for _ in range(8):
                try:
                    return task.status()
                except Exception as ex:
                    print(f"  status poll failed ({str(ex)[:60]}); retrying", flush=True)
                    time.sleep(30)
            return task.status()

        st = status()
        while ee.batch.Task.State.active(st["state"]):
            time.sleep(60)
            st = status()
            print(f"  [{(time.time() - t0) / 60:.0f} min] {st['state']}", flush=True)
        if st["state"] != "COMPLETED":
            raise SystemExit(f"EXPORT FAILED: {st.get('error_message')}")
        print(f"  COMPLETED ({st.get('batch_eecu_usage_seconds', 0):,.0f} EECU-s)")

    if args.skip_download:
        return
    import geemap
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f"{tag}_pred{args.out_scale}m.tif"
    a = ee.Image(asset_id)
    geemap.download_ee_image(a, filename=str(out), scale=args.out_scale, crs=crs,
                             region=a.geometry(), dtype="float32")
    print(f"downloaded -> {out}")


if __name__ == "__main__":
    main()
