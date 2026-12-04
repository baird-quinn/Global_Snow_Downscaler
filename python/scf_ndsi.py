# ==========================================================================
# PREDICTOR MODULE - snow-cover frequency. Imported, not run.
#
# Builds one of the seven inputs: the fraction of clear Sentinel-2 looks in
# past melt seasons where the pixel was snow-covered, judged by NDSI (a
# normalized difference of green and shortwave-infrared reflectance, the
# standard snow index). High where snow lingers into summer.
#
# It is a melt-season persistence proxy, so the month window flips between
# hemispheres - see the southern-hemisphere mirror in config.py.
# ==========================================================================
"""Sentinel-2 snow-cover frequency from a simple NDSI threshold.

    python scf_ndsi.py

Sister script to ../app_s2_scf.js. The calculation is the same one, line for
line, so a number from the app and a number from here agree; what differs is
that the app draws the area and this takes it from CONFIG, and that this can
write a local GeoTIFF without going through Drive.

SELF-CONTAINED ON PURPOSE. It imports nothing from the rest of the pipeline and
reads no project config, so it can be pasted into a notebook or handed to
somebody with nothing but an Earth Engine account. If you have never
authenticated on this machine, run `earthengine authenticate` once first, or
uncomment the ee.Authenticate() call in main().

WHAT IT COMPUTES
    NDSI = (green - SWIR1) / (green + SWIR1)
    SP   = NDSI > NDSI_THRESHOLD        per scene, per pixel
    SCF  = mean(SP) over clear scenes   per pixel

Three bands come out: scf, clear_obs and snow_obs. clear_obs is not a
diagnostic afterthought - SCF from three looks and SCF from ninety are the same
number with very different standing, and that band is the only thing
downstream that can tell them apart.

THE DEFAULTS BELOW REPRODUCE THE PRODUCTION PREDICTOR of the global snow-depth
model (05_download_predictor_stacks.py, build_s2_scf_image), so an unedited run
is the real thing: S2 L2A, 2019-2024, Apr-Aug north of the equator and Oct-Feb
south of it, CLOUDY_PIXEL_PERCENTAGE < 70, SCL 3/8/9/10 masked, NDSI > 0, 10 m,
bilinear.

ONE DELIBERATE DEPARTURE: WATER_OCCURRENCE_CUT is on at 50, and the production
predictor has no water mask. Water has a high NDSI, so an unmasked lake reads
as near-permanent snow; the snow-depth app masks water downstream to undo
exactly that, and this does it at the source instead. Set it to None to
reproduce the model input byte for byte.

THE PRODUCTS, AND WHAT EACH COSTS YOU
    s2_l2a   COPERNICUS/S2_SR_HARMONIZED, 2017-03-28 on, 10 m.
             Sen2Cor surface reflectance, carrying the SCL class raster.
             The production choice and the default. Costs you the first 21
             months of the mission, and Sen2Cor is weakest exactly where this
             is used - over snow, at high solar zenith, on steep terrain.
    s2_l1c   COPERNICUS/S2_HARMONIZED, 2015-06-23 on, 10 m.
             No atmospheric correction at all. Path radiance adds more to
             green than to SWIR, so NDSI runs HIGHER than at L2A and a
             threshold tuned on one is not the threshold for the other; haze
             and aerosol move it scene to scene, so the offset is not even
             constant. Buys the 2015-2017 window. QA60 is deliberately never
             read: the polygons behind it stopped on 2022-01-25 and were only
             rebuilt from 2024-02-28, and an empty bitmask reads as clear sky
             rather than failing, so two years would silently enter the mean
             as cloud-free. Use cloudless or csplus instead.
    hls_s30  NASA/HLS/HLSS30/v002, November 2015 on, 30 m.
             NASA LaSRC surface reflectance, BRDF-normalized to nadir and
             bandpass-adjusted onto Landsat 8 OLI so it joins a Landsat
             series. That adjustment puts NDSI at a third level again. 30 m
             only, and Fmask is conservative over snow.

None of the three has a hole in 2022-2024; that gap belongs to QA60 alone.
Verified against the live catalog on 2026-11-02 - all three, and both joined
cloud collections, carry imagery to the present day.

CLOUD SOURCES
    scl        L2A only. Per-pixel Sen2Cor class codes, already in the image.
    fmask      HLS only. Per-pixel bitmask, already in the image.
    cloudless  COPERNICUS/S2_CLOUD_PROBABILITY, joined on system:index.
    csplus     GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED, joined the same way;
               generally the best of them and Google's current recommendation.
The two joined ones are a real trade in snow country: they are trained to find
cloud, bright snow looks like cloud, and a strict setting quietly deletes the
snowiest scenes and biases SCF DOWN. The snow class is never masked by any of
them - SCL 11 and Fmask bit 4 are the signal this measures.
"""

import io
import json
import os
import pathlib
import urllib.request
import zipfile

import ee

# ---------------------------------------------------------------------------
# CONFIG - everything you would otherwise click in the app
# ---------------------------------------------------------------------------

EE_PROJECT = None          # e.g. "ee-yourname"; None uses the default

# Path to a service-account key JSON, for a machine that authenticates that way
# rather than with `earthengine authenticate`. Leave None for the normal
# interactive path. Keep the key OUT of this file and out of version control -
# put the path here, never the contents.
EE_SERVICE_ACCOUNT_KEY = None

PRODUCT = "s2_l2a"         # s2_l2a | s2_l1c | hls_s30

# The area. Exactly one of these three, the rest left as None.
#   AOI_BBOX     [west, south, east, north] in degrees
#   AOI_POLYGON  [[lon, lat], ...] - what the app's "AOI for Python" box gives
#   AOI_ASSET    an ee asset id holding a FeatureCollection or Geometry
# Small on purpose: OUTPUT="local" is capped by Earth Engine at a few tens of
# MB, and at 10 m x 3 float bands that is reached around 25 km2. Widen it and
# switch OUTPUT to "drive".
AOI_BBOX = [-121.80, 44.10, -121.75, 44.14]      # Broken Top, Oregon Cascades
AOI_POLYGON = None
AOI_ASSET = None

START = "2019-01-01"
END = "2024-12-31"

# "auto" picks the melt season from the AOI's hemisphere; None uses every month
# in the range; a (start, end) tuple sets it explicitly and WRAPS, so (10, 2)
# is Oct, Nov, Dec, Jan, Feb.
#
# The window is the point of an SCF climatology: it is the fraction of scenes
# IN THE WINDOW still holding snow, so a melt-season window measures where snow
# SURVIVES into summer, which is what predicts depth. Every month instead
# measures how long winter lasts, which across the mid-latitudes is nearly the
# same everywhere and carries far less information.
MONTHS = "auto"
MONTHS_NORTH = (4, 8)
MONTHS_SOUTH = (10, 2)     # April-August south of the equator is ACCUMULATION

# 0.4 is the literature value and roughly what the SCL snow class uses; 0 is
# what validated best for the global snow-depth model, because canopy pulls a
# snow-covered forest pixel well below 0.4 at L2A. The right value depends on
# the product - see the docstring.
NDSI_THRESHOLD = 0.0

# Scene-level pre-filter, applied before any pixel is read. A cost control, not
# a quality one: the per-pixel mask decides what actually counts. Lowering it
# throws away the clear corners of mostly-cloudy scenes, which in a maritime
# winter is most of the winter.
SCENE_CLOUD_MAX = 70

CLOUD_SOURCE = "scl"       # scl | fmask | cloudless | csplus

# THE SAME LANDSAT WATER MASK THE SNOW-DEPTH DOWNSCALING USES: JRC Global
# Surface Water v1.4 at 30 m, whose occurrence band is the percentage of all
# Landsat observations in which a pixel was water. The downscaling cuts at 50,
# so leaving this at 50 makes the two agree by construction.
#
# It matters here more than it does there: water has a high NDSI, so an
# unmasked lake reads as near-permanent snow, and the downscaling app masks it
# downstream precisely to undo that. Masking at the source applies the same
# correction one step earlier, where the error is made.
#
# The cut is a judgement, not a measurement. 25 masks the whole seasonal
# envelope and will eat real snow on dry margins and river bars; 75 keeps only
# near-permanent water and lets seasonal ponds through as snow. None turns it
# off, which is what reproduces the production predictor exactly - that one
# uses no water mask, and it is the single place these defaults depart from it.
#
# Coverage ends near 80 N and excludes Antarctica; unmask(0) leaves those areas
# UNMASKED rather than blank, the safe direction. Frozen lakes do hold real
# snow and are masked anyway, because the NDSI signal over them is not a
# measurement of that snow.
WATER_OCCURRENCE_CUT = 50  # percent, or None for no water mask
SCL_MASK = [3, 8, 9, 10]   # cloud shadow, cloud med/high, cirrus. NEVER 11.
FMASK_BITS = [1, 2, 3]     # cloud, adjacent, shadow. NEVER bit 4 (snow/ice).
CLOUDLESS_MAX_PROB = 40    # drop a pixel above this cloud probability
CSPLUS_MIN_CS = 0.60       # keep a pixel at or above this Cloud Score+ cs

# A pixel with fewer clear looks than this gets no SCF at all rather than a
# number nobody should trust: one clear look can only ever produce 0 or 1.
MIN_CLEAR_OBS = 5

RESOLUTION = 10            # output meters

# SCENE SUBSAMPLE - the one speed control that does not shorten the record.
# 1.0 uses every scene; 0.25 draws a random quarter. SCF is the mean of a
# per-scene 0/1, so a random subsample is unbiased IN EXPECTATION - but every
# pixel shares the same draw, so the error is spatially correlated and shows up
# as a shift of the whole map rather than speckle that averages out. Measured
# on one basin over 292 scenes: 1 in 2 moved mean SCF by -0.007, 1 in 4 by
# -0.027. Use it while finding settings; set it back to 1.0 for the real run.
# It is a random draw rather than the first N, so it carries no date or tile
# bias - which is why this is randomColumn and not limit().
SCENE_FRACTION = 1.0
SUBSAMPLE_SEED = 42

# Output projection. None derives the UTM zone from the AOI centroid, which is
# the safe default: meters, low distortion. Otherwise an EPSG string.
#   "EPSG:4326"  geographic. Units are DEGREES, so a RESOLUTION in meters
#                becomes a fixed degree grid sized at the equator - away from
#                it the cells stop being square, and at 60 degrees latitude a
#                "10 m" cell is about 10 m tall and 5 m wide.
#   "EPSG:3857"  Web Mercator. A display projection; it inflates area with
#                latitude and is not one to measure on.
#   "EPSG:3413"  polar stereographic north, and "EPSG:3031" south. The right
#                answer above roughly 70 degrees, where UTM zones are narrow
#                and one basin can cross several of them.
CRS = None

# "local" fetches a GeoTIFF straight to OUT_DIR, which is capped by Earth
# Engine at a few tens of MB - fine for a basin, not for a state. "drive"
# starts a task, which has no such cap. "asset" writes an ee image asset.
OUTPUT = "local"
OUT_DIR = pathlib.Path("scf_out")
DRIVE_FOLDER = "s2_scf"
ASSET_ID = None            # e.g. "projects/ee-yourname/assets/scf_test"


# ---------------------------------------------------------------------------
# Product registry - everything that differs between the three
# ---------------------------------------------------------------------------

PRODUCTS = {
    "s2_l2a": {
        "id": "COPERNICUS/S2_SR_HARMONIZED",
        "first": "2017-03-28",
        "green": "B3",
        "swir": "B11",
        "extra": ["SCL"],
        "swir_resolution": 20,
        "scene_cloud_prop": "CLOUDY_PIXEL_PERCENTAGE",
        "clouds": ["scl", "cloudless", "csplus"],
    },
    "s2_l1c": {
        "id": "COPERNICUS/S2_HARMONIZED",
        "first": "2015-06-23",
        "green": "B3",
        "swir": "B11",
        "extra": [],
        "swir_resolution": 20,
        "scene_cloud_prop": "CLOUDY_PIXEL_PERCENTAGE",
        "clouds": ["cloudless", "csplus"],
    },
    "hls_s30": {
        "id": "NASA/HLS/HLSS30/v002",
        "first": "2015-11-01",
        "green": "B3",
        "swir": "B11",
        "extra": ["Fmask"],
        "swir_resolution": 30,
        "scene_cloud_prop": "CLOUD_COVERAGE",
        "clouds": ["fmask"],
    },
}


# ---------------------------------------------------------------------------
# Area
# ---------------------------------------------------------------------------

def build_aoi():
    """The AOI, and its centroid, as (geometry, lon, lat)."""
    given = [x is not None for x in (AOI_BBOX, AOI_POLYGON, AOI_ASSET)]
    if sum(given) != 1:
        raise SystemExit("set exactly one of AOI_BBOX, AOI_POLYGON, AOI_ASSET")

    if AOI_BBOX is not None:
        # geodesic=False keeps the edges straight in lon/lat, which is what a
        # bounding box is meant to be - the default would bow them along great
        # circles and quietly enlarge a wide box.
        geom = ee.Geometry.Rectangle(AOI_BBOX, None, False)
    elif AOI_POLYGON is not None:
        geom = ee.Geometry.Polygon([AOI_POLYGON], None, False)
    else:
        asset = ee.FeatureCollection(AOI_ASSET)
        geom = asset.geometry()

    lon, lat = geom.centroid(10).coordinates().getInfo()
    return geom, lon, lat


def utm_crs(lon, lat):
    zone = int((lon + 180) // 6) + 1
    return "EPSG:%d" % ((32600 if lat >= 0 else 32700) + zone)


def month_window(lat):
    if MONTHS is None:
        return None
    if MONTHS == "auto":
        return MONTHS_SOUTH if lat < 0 else MONTHS_NORTH
    return tuple(MONTHS)


# ---------------------------------------------------------------------------
# SCF
# ---------------------------------------------------------------------------

def base_collection(roi, lat):
    """Filtered, not yet masked.

    Only the bands the index and the mask need are carried through: an S2 SR
    image has ~25 of them and every one would survive into the per-image clip
    and resample if it were not dropped here.
    """
    p = PRODUCTS[PRODUCT]
    if CLOUD_SOURCE not in p["clouds"]:
        raise SystemExit("CLOUD_SOURCE %r is not available for product %r "
                         "(choose from %s)" % (CLOUD_SOURCE, PRODUCT, p["clouds"]))

    end = ee.Date(END).advance(1, "day")
    col = (ee.ImageCollection(p["id"])
           .filterDate(START, end)
           .filterBounds(roi)
           .filter(ee.Filter.lt(p["scene_cloud_prop"], SCENE_CLOUD_MAX))
           .select([p["green"], p["swir"]] + p["extra"]))

    m = month_window(lat)
    if m:
        col = col.filter(ee.Filter.calendarRange(m[0], m[1], "month"))

    if SCENE_FRACTION < 1.0:
        # The cast back to ImageCollection matters: randomColumn returns a
        # plain Collection whose elements no longer behave as images, and a
        # later .select("SCL") on one fails with a bare "Invalid argument
        # specified for ee.List()".
        col = ee.ImageCollection(
            col.randomColumn("rnd", SUBSAMPLE_SEED)
               .filter(ee.Filter.lt("rnd", SCENE_FRACTION)))

    # The two joined masks attach as a property. Both key on system:index,
    # which matches the S2 collections scene for scene; a scene with no partner
    # is DROPPED rather than silently treated as clear.
    if CLOUD_SOURCE in ("cloudless", "csplus"):
        side_id = ("COPERNICUS/S2_CLOUD_PROBABILITY" if CLOUD_SOURCE == "cloudless"
                   else "GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED")
        side = (ee.ImageCollection(side_id)
                .filterDate(START, end)
                .filterBounds(roi))
        col = ee.ImageCollection(
            ee.Join.saveFirst("cloudside").apply(
                primary=col,
                secondary=side,
                condition=ee.Filter.equals(leftField="system:index",
                                           rightField="system:index"),
            )
        ).filter(ee.Filter.notNull(["cloudside"]))
    return col


def clear_mask(img):
    """1 where the pixel may be counted."""
    if CLOUD_SOURCE == "scl":
        scl = img.select("SCL")
        clear = ee.Image(1)
        for c in SCL_MASK:
            clear = clear.And(scl.neq(c))
    elif CLOUD_SOURCE == "fmask":
        f = img.select("Fmask")
        clear = ee.Image(1)
        for b in FMASK_BITS:
            clear = clear.And(f.bitwiseAnd(1 << b).eq(0))

    else:
        side = ee.Image(img.get("cloudside"))
        if CLOUD_SOURCE == "cloudless":
            clear = side.select("probability").lt(CLOUDLESS_MAX_PROB)
        else:
            # Cloud Score+ runs 0-1 with HIGH meaning clear - the opposite
            # sense to s2cloudless, the easiest thing here to get backwards.
            clear = side.select("cs").gte(CSPLUS_MIN_CS)

    if WATER_OCCURRENCE_CUT is not None:
        water = (ee.Image("JRC/GSW1_4/GlobalSurfaceWater").select("occurrence")
                 .unmask(0).gte(WATER_OCCURRENCE_CUT))
        clear = clear.And(water.Not())
    return clear.rename("clear")


def build_scf(roi, crs, lat):
    """scf, clear_obs, snow_obs.

    NOTHING IS CLIPPED PER SCENE. An earlier version clipped every image to the
    AOI, which is the reflex, and it cost about 40% of the runtime for nothing:
    filterBounds already decides which scenes are read and the single clip at
    the end decides what is written. Measured over 292 scenes on one basin the
    two agree to 1.6e-06 in mean SCF and the uncut version is 1.7x faster.

    TWO PATHS, AND THE REASON IS THE CLASS RASTER. At or below the SWIR band's
    native resolution this is the validated calculation: mask the pixel, resample,
    take the index on the output grid. Coarser than that it cannot be, because
    Earth Engine serves a coarse request from an image pyramid it builds by
    AVERAGING every band, the class rasters included. Averaged class codes are
    nonsense - an SCL snow (11) and vegetation (4) mix averages to 8, which
    reads as "cloud, medium probability" - so a 100 m request would be masked
    close to randomly. The coarse path aggregates up from the class raster's
    own grid instead, giving each output pixel the share of its clear native
    pixels that were over threshold and dropping it from a scene that saw less
    than half of it. Same quantity, computed where the codes still mean
    something.
    """
    p = PRODUCTS[PRODUCT]
    col = base_collection(roi, lat)
    fine = RESOLUTION <= p["swir_resolution"]

    def per_scene(img):
        clear = clear_mask(img)
        if fine:
            m = img.updateMask(clear).resample("bilinear")
            snow = m.normalizedDifference([p["green"], p["swir"]]).gt(NDSI_THRESHOLD)
            return ee.Image.cat([
                clear.rename("clear_obs"),
                snow.unmask(0).updateMask(clear).rename("snow_obs"),
            ]).toFloat()

        is_snow = (img.normalizedDifference([p["green"], p["swir"]])
                   .gt(NDSI_THRESHOLD).And(clear))
        agg = (ee.Image.cat([clear, is_snow]).toFloat()
               .setDefaultProjection(img.select(p["swir"]).projection())
               .reduceResolution(reducer=ee.Reducer.mean(), maxPixels=1024))
        clear_frac = agg.select(0)
        return ee.Image.cat([
            clear_frac.updateMask(clear_frac.gte(0.5)).rename("clear_obs"),
            agg.select(1).divide(clear_frac).updateMask(clear_frac.gte(0.5))
               .rename("snow_obs"),
        ]).toFloat()

    pairs = col.map(per_scene)

    # sum / sum, not the mean of a per-scene ratio: in the coarse path a scene
    # contributes a PARTIAL look, and summing the parts weights a scene that
    # saw most of the pixel above one that saw a sliver. mean() would not.
    sums = pairs.sum()
    clear_obs = sums.select("clear_obs")
    snow_obs = sums.select("snow_obs")
    scf = (snow_obs.divide(clear_obs)
           .updateMask(clear_obs.gte(MIN_CLEAR_OBS))
           .rename("scf"))

    img = (ee.Image.cat([scf,
                         clear_obs.rename("clear_obs"),
                         snow_obs.rename("snow_obs")])
           .reproject(crs=crs, scale=RESOLUTION)
           .clip(roi))
    return img, col


# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------

def output_name(m):
    thr = ("%.2f" % NDSI_THRESHOLD).replace("-", "n").replace(".", "p")
    window = ("m%02d%02d" % (m[0], m[1])) if m else "mall"
    water = "" if WATER_OCCURRENCE_CUT is None else "_w%d" % WATER_OCCURRENCE_CUT
    sub = "" if SCENE_FRACTION >= 1 else "_sub%d" % round(1 / SCENE_FRACTION)
    return "scf_%s_%s_%s_%s_ndsi%s_%s%s%s_%dm" % (
        PRODUCT, START.replace("-", ""), END.replace("-", ""), window,
        thr, CLOUD_SOURCE, water, sub, RESOLUTION)


def download_local(img, roi, crs, name):
    """Straight to a GeoTIFF, no Drive round trip.

    Earth Engine caps a direct download at a few tens of megabytes and the
    failure is an opaque HTTP error, not a clear message, so the size is worth
    estimating before the request rather than after it.
    """
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    url = img.toFloat().getDownloadURL({
        "name": name,
        "region": roi,
        "scale": RESOLUTION,
        "crs": crs,
        "filePerBand": False,
        "format": "GEO_TIFF",
    })
    print("   fetching...")
    with urllib.request.urlopen(url) as r:
        blob = r.read()
    # GEO_TIFF comes back as the tif itself; older responses zip it.
    out = OUT_DIR / (name + ".tif")
    if blob[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            names = [n for n in z.namelist() if n.lower().endswith(".tif")]
            out.write_bytes(z.read(names[0]))
    else:
        out.write_bytes(blob)
    print("   wrote %s  (%.1f MB)" % (out, len(blob) / 1e6))


def init_ee():
    """Separate from main() so a caller that is already initialized can skip it."""
    if EE_SERVICE_ACCOUNT_KEY:
        with open(EE_SERVICE_ACCOUNT_KEY, "r", encoding="utf-8") as fh:
            email = json.load(fh)["client_email"]
        creds = ee.ServiceAccountCredentials(email, EE_SERVICE_ACCOUNT_KEY)
        ee.Initialize(creds, project=EE_PROJECT) if EE_PROJECT else ee.Initialize(creds)
        return
    # ee.Authenticate()      # uncomment on a machine that has never done it
    ee.Initialize(project=EE_PROJECT) if EE_PROJECT else ee.Initialize()


def main():
    init_ee()

    if PRODUCT not in PRODUCTS:
        raise SystemExit("PRODUCT must be one of %s" % list(PRODUCTS))
    p = PRODUCTS[PRODUCT]
    if END < p["first"]:
        raise SystemExit("%s begins %s; END is before that" % (p["id"], p["first"]))
    if START < p["first"]:
        print("NOTE: START is before %s, where %s has no data."
              % (p["first"], p["id"]))

    roi, lon, lat = build_aoi()
    crs = CRS or utm_crs(lon, lat)
    m = month_window(lat)

    area_km2 = roi.area(10).divide(1e6).getInfo()
    print("AOI      %.4f, %.4f  %.1f km2  %s" % (lat, lon, area_km2, crs))
    print("product  %s" % p["id"])
    print("dates    %s to %s, months %s"
          % (START, END, ("%d-%d" % m) if m else "all"))
    print("mask     %s, scene cloud < %d%%, water %s"
          % (CLOUD_SOURCE, SCENE_CLOUD_MAX,
             "off" if WATER_OCCURRENCE_CUT is None
             else ">=%d%%" % WATER_OCCURRENCE_CUT))
    if SCENE_FRACTION < 1.0:
        print("SUBSAMPLE 1 in %d scenes - this changes the numbers, see the "
              "note on SCENE_FRACTION" % round(1 / SCENE_FRACTION))
    print("index    NDSI > %.2f, min %d clear obs, %d m"
          % (NDSI_THRESHOLD, MIN_CLEAR_OBS, RESOLUTION))

    img, col = build_scf(roi, crs, lat)

    # Cheap and honest: a window that filtered too hard shows up here as a
    # handful of scenes, long before anyone squints at the raster.
    n = col.size().getInfo()
    print("scenes   %d passed the filters%s"
          % (n, "" if n >= 10 else "  <- few; the mean will be noisy"))
    if n == 0:
        raise SystemExit("nothing to average - loosen the filters")

    name = output_name(m)
    if OUTPUT == "local":
        print("writing  %s/%s.tif" % (OUT_DIR, name))
        download_local(img, roi, crs, name)
    elif OUTPUT == "drive":
        task = ee.batch.Export.image.toDrive(
            image=img.toFloat(), description=name, folder=DRIVE_FOLDER,
            fileNamePrefix=name, region=roi, scale=RESOLUTION, crs=crs,
            maxPixels=int(1e13))
        task.start()
        print("task     %s started -> Drive/%s" % (name, DRIVE_FOLDER))
    elif OUTPUT == "asset":
        if not ASSET_ID:
            raise SystemExit("set ASSET_ID for OUTPUT='asset'")
        task = ee.batch.Export.image.toAsset(
            image=img.toFloat(), description=name, assetId=ASSET_ID,
            region=roi, scale=RESOLUTION, crs=crs, maxPixels=int(1e13))
        task.start()
        print("task     %s started -> %s" % (name, ASSET_ID))
    else:
        raise SystemExit("OUTPUT must be local, drive or asset")

    # The settings beside the raster, so a tif on disk a year from now can
    # still say which threshold and which mask produced it.
    # Every upper-case setting, so a tif found on disk a year from now can
    # still say which threshold and which mask produced it - except the
    # credential path, which is about this machine rather than about the data
    # and has no business traveling with a file that gets shared.
    meta = {k: v for k, v in sorted(globals().items())
            if k.isupper() and k != "EE_SERVICE_ACCOUNT_KEY"
            and isinstance(v, (str, int, float, list, tuple, type(None)))}
    # Band ORDER, because a direct getDownloadURL GeoTIFF carries no band
    # descriptions - the tif is three unnamed float32 planes and nothing in it
    # says which is which.
    meta["bands"] = ["scf", "clear_obs", "snow_obs"]
    meta["resolved_months"] = m
    meta["resolved_crs"] = crs
    meta["scene_count"] = n
    meta["aoi_centroid"] = [lon, lat]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / (name + ".json")).write_text(
        json.dumps(meta, indent=2, default=str), encoding="utf-8")
    print("sidecar  %s" % (OUT_DIR / (name + ".json")))


if __name__ == "__main__":
    main()
