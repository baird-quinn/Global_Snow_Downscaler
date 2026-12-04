# ==========================================================================
# STEP 1 OF THE PIPELINE - run this first.
#
# Proves your machine can reach Earth Engine before you spend time on
# anything else: imports every required package, authenticates with the
# service-account key named in config.py, loads the published classifier to
# confirm read access, and creates and deletes a throwaway asset to confirm
# write access.
#
# NEEDS    a completed config.py (copy config.example.py and edit it)
# WRITES   nothing permanent
# RUN      python 01_check_env.py
# ==========================================================================
"""Verify the local environment can talk to Earth Engine before anything else runs.

Checks: required imports, service-account auth, read access to an existing
ROI asset, and asset-create permission (via a throwaway folder asset that is
immediately deleted).
"""
import sys

REQUIRED = ["ee", "geemap", "geedim", "rasterio", "numpy", "pandas", "sklearn"]

missing = []
for mod in REQUIRED:
    try:
        __import__(mod)
    except ImportError:
        missing.append(mod)

if missing:
    print(f"MISSING PACKAGES: {missing}")
    sys.exit(1)
print("All required packages import cleanly:", REQUIRED)

import ee

# Credentials and project come from your edited config.py, so they are
# defined in exactly one place. (In the original project this script carried
# its own copy of both; reading them from config means there is no second
# place to forget to update.)
import config
SERVICE_ACCOUNT_KEY = config.SERVICE_ACCOUNT_KEY
PROJECT_ID = config.PROJECT_ID

credentials = ee.ServiceAccountCredentials(None, SERVICE_ACCOUNT_KEY)
ee.Initialize(
    credentials,
    project=PROJECT_ID,
    opt_url="https://earthengine-highvolume.googleapis.com",
)
print("ee.Initialize() succeeded with service account key.")

# Read access check, against the published model rather than a private
# asset: this one is world-readable, so it works for anyone, and a success
# here proves you can also load the deployed classifier.
clf = ee.Classifier.load("projects/ee-baird-a-quinn/assets/RF/sub_v4all_t100")
print("Read access OK: loaded the published classifier, inputs =",
      clf.schema().getInfo())

# Asset-create permission check: create + delete a throwaway folder asset
test_asset_id = f"projects/{PROJECT_ID}/assets/_claude_write_test"
try:
    ee.data.deleteAsset(test_asset_id)
except Exception:
    pass  # didn't exist, fine

try:
    ee.data.createAsset({"type": "FOLDER"}, test_asset_id)
    print(f"Asset-create OK: created {test_asset_id}")
    ee.data.deleteAsset(test_asset_id)
    print("Cleanup OK: deleted throwaway test asset.")
except Exception as e:
    print(f"ASSET-CREATE FAILED: {e}")
    print("This likely means the service account's IAM role needs adjusting")
    print("(the service account needs roles/earthengine.writer on your project).")
    sys.exit(1)

print("\nAll environment checks passed.")
