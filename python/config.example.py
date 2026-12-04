# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
"""Shared configuration: Earth Engine project and auth, local paths, the
training-basin table and the predictor definition.

COPY THIS FILE TO `config.py` AND EDIT THE THREE VALUES BELOW BEFORE RUNNING
ANYTHING. It is imported by every other script and is not run directly.

WHAT YOU NEED FIRST
  1. A Google Cloud project with the Earth Engine API enabled, and an Earth
     Engine registration for it (https://code.earthengine.google.com/register).
  2. A service-account key for that project, as a JSON file, with the
     Earth Engine Resource Writer role. Keep it OUT of version control.
  3. Somewhere on disk with room for the lidar and the predictor stacks -
     tens of GB if you rebuild the full training set.

WHAT THE SCRIPTS WRITE, ALL UNDER `ROOT`
  TrainingLidar/            raw snow-depth lidar as downloaded
  TrainingLidar/clipped/    the same, cut to each basin outline
  Predictors/               the downloaded 7-band predictor stacks
  TrainingTable/            the assembled training rows (parquet) + manifests

A NOTE ON THE BASIN TABLE further down: `roi_asset` points at a polygon in
Earth Engine marking each training basin. Those polygons live in the original
author's private project and are NOT public, so to rebuild the training set
from scratch you must upload your own basin outlines and put their asset IDs
here. You do NOT need them to simply run the published model - see the
README for the public classifier asset IDs you can load directly.
"""
from pathlib import Path

# Your Earth Engine / Google Cloud project id.
PROJECT_ID = "your-ee-project"
# Absolute path to YOUR service-account JSON key. Never commit this file.
SERVICE_ACCOUNT_KEY = r"C:\path\to\your-service-account-key.json"
EE_HIGHVOLUME_URL = "https://earthengine-highvolume.googleapis.com"

# Where every input and output lives on your machine.
ROOT = Path(r"C:\path\to\your\data\folder")
TRAINING_LIDAR_DIR = ROOT / "TrainingLidar"          # raw NSIDC downloads
CLIPPED_LIDAR_DIR = ROOT / "TrainingLidar" / "clipped"  # locally clipped to ROI
PREDICTOR_DIR = ROOT / "Predictors"                   # downloaded 7-band stacks
TRAINING_TABLE_DIR = ROOT / "TrainingTable"
DIAGNOSTICS_DIR = TRAINING_TABLE_DIR / "diagnostics"
# v2: trained on 10 m mean-aggregated lidar targets (step 4) instead of a
# single 3 m point sample, and with the Olympics maritime basin added.
# Measured on the Mores Creek Summit transfer test: Pearson r 0.580 -> 0.667.
# v1 kept at .../global_snow_depth_rf for rollback and for the deployed app.
CLASSIFIER_ASSET_ID = f"projects/{PROJECT_ID}/assets/RF/global_snow_depth_rf_v2"
# v2 points live under their own root: step 8 does not delete before
# exporting, so reusing the v1 path made every batch fail with "Cannot
# overwrite asset" while still writing a manifest pointing at the OLD
# assets - which would have silently trained v2 on v1 data.
TRAINING_POINTS_ASSET_ROOT = f"projects/{PROJECT_ID}/assets/train/global10m_v2"

for d in (TRAINING_LIDAR_DIR, CLIPPED_LIDAR_DIR, PREDICTOR_DIR, TRAINING_TABLE_DIR, DIAGNOSTICS_DIR):
    d.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------------------
# Predictor definition
# ---------------------------------------------------------------------------
EMBED_BANDS = ["A02", "A06", "A11", "A43", "A59"]
EMBED_YEAR_START, EMBED_YEAR_END = 2017, 2024
S2_SCF_YEAR_START, S2_SCF_YEAR_END = 2019, 2024
S2_SCF_MONTH_START, S2_SCF_MONTH_END = 4, 8  # Apr-Aug inclusive, N hemisphere
# Southern-hemisphere mirror of that window. SCF is the fraction of scenes in
# the window with NDSI > 0 - a melt-season persistence proxy, high where snow
# survives into summer. April-August is the melt season only north of the
# equator; south of it those same months are the ACCUMULATION season, so the
# identical calculation measures close to the opposite thing.
#
# Measured at Rio del Yeso, Chile (33.6 S), against a 0.34 m lidar truth:
#     Apr-Aug (northern window)   r = +0.457, raw bias = +2.88 m
#     Oct-Feb (mirrored)          r = +0.546, raw bias = +0.23 m
#
# The window is switched at PREDICTION time only; the model is NOT retrained.
# The mirrored-window SCF is handed to the existing classifier as the same
# predictor it was trained on, because "fraction of local melt-season scenes
# still holding snow" means the same physical thing in either hemisphere once
# the months are the local melt season. Training basins are all northern, so
# this changes nothing about how the classifier was fit.
S2_SCF_MONTH_START_SH, S2_SCF_MONTH_END_SH = 10, 2  # Oct-Feb, wraps the year
PREDICTOR_SCALE = 10  # meters


# Set to a (start, end) tuple to force one window everywhere, ignoring
# hemisphere. Exists so a validation run can score both windows against the
# same truth; it reaches every SCF call, including the ones nested deep in the
# prediction builders, without threading an argument through each signature.
# Leave as None in normal operation.
SCF_MONTHS_OVERRIDE = None

# Hour of day (UTC) to take ERA5-Land snow_depth from. None means the first
# hour of the date, i.e. 00:00 UTC, which is what every basin validated so far
# has used. That is fine in the western US only because ERA5 depth moves
# slowly there; where it does not, 00:00 UTC is the EVENING BEFORE the survey
# (UTC-6 to UTC-8 locally), so a morning flight is scored against a field from
# ~14 h earlier. Set this to the survey's local morning in UTC (e.g. 15 for
# 09:00 MDT) for sites where that gap matters - it reaches build_era_image and
# build_era_native together, so the classifier input and the native-cell value
# used for the volume factor always come from the same hour. Leave as None in
# normal operation; the original project's external-validation script set it
# per site, from a per-site `era_hour_utc` entry.
ERA5_HOUR_UTC = None


def era5_window(ee, date_str):
    """(start, end) for the one ERA5-Land hour to use on `date_str`."""
    d = ee.Date(date_str)
    if ERA5_HOUR_UTC is None:
        return d, d.advance(1, "day")
    start = d.advance(int(ERA5_HOUR_UTC), "hour")
    return start, start.advance(1, "hour")


def scf_months_for_epsg(epsg):
    """(start, end) SCF months for a UTM zone, by hemisphere.

    UTM EPSG codes encode the hemisphere - 326xx north, 327xx south - and every
    predictor builder already receives the zone, so the choice costs no extra
    round trip and no signature change. Anything that is not a UTM code falls
    back to the northern window.
    """
    if SCF_MONTHS_OVERRIDE:
        return SCF_MONTHS_OVERRIDE
    try:
        south = 32700 <= int(epsg) < 32800
    except (TypeError, ValueError):
        south = False
    return ((S2_SCF_MONTH_START_SH, S2_SCF_MONTH_END_SH) if south
            else (S2_SCF_MONTH_START, S2_SCF_MONTH_END))

# Sentinel-2 SCL classes to mask out (cloud shadow, cloud medium/high prob, cirrus)
# NOT 11 (snow/ice) - that's the signal SCF is meant to capture.
S2_SCL_MASK_CLASSES = [3, 8, 9, 10]
# Scene-level pre-filter before the (expensive) per-image clip+reproject step:
# heavily-clouded scenes contribute little after per-pixel masking anyway,
# but cost the same reprojection regardless - drop them before that cost.
S2_MAX_CLOUDY_PIXEL_PERCENT = 70

# ---------------------------------------------------------------------------
# Training basins: roi asset name -> NSIDC filename filter -> lidar dates
# Dates/basin codes and ROI asset names pulled directly from
# ML_trainandtest_old.txt (the original western-US script).
# 2019 TB dates were filed by ASO under "USCATE" instead of "USCATB" - same
# basin/ROI, different product naming convention.
# ---------------------------------------------------------------------------
BASINS = {
    "tb": {
        "roi_asset": "projects/your-ee-project/assets/geom/tb_perim",
        "nsidc_filters": ["*USCATB*", "*USCATE*"],
        "dates": [
            # (date, aso_product_code) - USCATB for 2014-2016, USCATE for 2019
            ("2014-03-23", "USCATB"), ("2014-04-28", "USCATB"), ("2014-05-27", "USCATB"),
            ("2014-06-05", "USCATB"), ("2015-02-17", "USCATB"), ("2015-03-05", "USCATB"),
            ("2015-04-09", "USCATB"), ("2015-05-01", "USCATB"), ("2015-05-28", "USCATB"),
            ("2016-03-26", "USCATB"), ("2016-04-26", "USCATB"), ("2016-05-27", "USCATB"),
            ("2016-07-08", "USCATB"),
            ("2019-03-24", "USCATE"), ("2019-04-17", "USCATE"),
            ("2019-05-03", "USCATE"), ("2019-06-13", "USCATE"),
        ],
    },
    "kc": {
        "roi_asset": "projects/your-ee-project/assets/geom/kc_perim",
        "nsidc_filters": ["*USCAKC*"],
        "dates": [
            ("2015-04-03", "USCAKC"), ("2015-04-26", "USCAKC"), ("2015-05-31", "USCAKC"),
            ("2018-04-26", "USCAKC"), ("2019-03-16", "USCAKC"), ("2019-04-27", "USCAKC"),
            ("2019-06-08", "USCAKC"),
        ],
    },
    "rg": {
        "roi_asset": "projects/your-ee-project/assets/geom/rg_perim",
        "nsidc_filters": ["*USCORG*"],
        "dates": [
            ("2015-04-07", "USCORG"), ("2015-06-02", "USCORG"), ("2016-04-03", "USCORG"),
        ],
    },
    "gt": {
        "roi_asset": "projects/your-ee-project/assets/geom/gt_multi",
        "nsidc_filters": ["*USCOGT*"],
        "dates": [
            ("2018-03-30", "USCOGT"), ("2019-04-08", "USCOGT"), ("2019-06-09", "USCOGT"),
        ],
    },
    # Olympics: the only maritime-forest basin in the ASO archive, added to
    # fill the (low SCF, deep snow) corner that TB/KC/RG/GT leave empty. The
    # existing basins are all high-SCF alpine, so at scf~0.25 they teach the
    # model elsd 0.5-1.3 while a maritime site like Mores Creek Summit is
    # really ~1.9 - which is what made the model read MCS's deepest terrain as
    # Sierra marginal snow. Measured effect of adding the basin on its own is
    # modest (MCS Pearson r ~+0.05); most of the v2 gain came from fixing the
    # lidar target aggregation, which this basin's patchy cover exposed.
    "ol": {
        "roi_asset": "projects/your-ee-project/assets/geom/ol_perim",
        "nsidc_filters": ["*USWAOL*"],
        "dates": [
            ("2016-02-08", "USWAOL"), ("2016-03-29", "USWAOL"),
        ],
    },
}

# Stratification bins for the elsd (lidar_sd / era_sd) training target,
# same scheme as the original script but with the top bin raised from 12x to
# 20x - the 12x cap was calibrated for 50m pixels, where spatial averaging
# smooths out the most extreme point-scale drift depths; at 10m a pixel can
# sit entirely inside a deep wind-loaded drift, so the true ceiling is
# higher. Not raised further than 20x per the RF-noise tradeoff (very high
# leaves are trained on sparse samples).
ELSD_BINS = [
    (0.01, 0.50),
    (0.50, 1.00),
    (1.00, 1.50),
    (1.50, 20.0),
]
ELSD_MAX = 20.0
TARGET_TOTAL_TRAINING_POINTS = 200_000
# Measured by probing the upload API: largest confirmed working size was
# 20,000 rows (40,000 failed with "Request payload size exceeds the limit:
# 10485760 bytes"); using a 60% margin below that.
SAFE_BATCH_SIZE = 12_000

# Held out of training entirely (excluded in step 8) so there is a genuine
# out-of-sample scene to validate a finished model against, not just
# in-sample cross-validation.
HOLDOUT_SCENE = {"basin": "tb", "date_raw": "20160527", "date": "2016-05-27"}


def ee_init():
    import ee
    credentials = ee.ServiceAccountCredentials(None, SERVICE_ACCOUNT_KEY)
    ee.Initialize(credentials, project=PROJECT_ID, opt_url=EE_HIGHVOLUME_URL)
    return ee


def ensure_folder(ee, asset_id):
    """Create a FOLDER asset if it doesn't already exist; no-op otherwise."""
    try:
        ee.data.getAsset(asset_id)
        return  # already exists
    except Exception:
        pass
    try:
        ee.data.createAsset({"type": "FOLDER"}, asset_id)
    except Exception as e:
        msg = str(e).lower()
        if "already exists" not in msg and "cannot overwrite" not in msg:
            raise


def ensure_parent_folders(ee, asset_id):
    """Ensure every intermediate folder in an asset path exists."""
    parts = asset_id.split("/")
    # parts like ['projects','your-ee-project','assets','train','global10m']
    for i in range(4, len(parts)):  # start after '.../assets'
        ensure_folder(ee, "/".join(parts[: i + 1]))
