# ==========================================================================
# STEP 7 - put the training table where Earth Engine can train on it.
#
# Earth Engine's random forest trains on Google's servers, so the rows have
# to exist there as a table asset. This uploads the local parquet in batches
# and writes a manifest listing the resulting asset ids.
#
# WHY THIS STEP CANNOT BE SKIPPED: the pool is far too large to pass inline
# in a request. If you would rather not involve Earth Engine at all, use
# train_local_rf.py instead, which trains from the same local parquet with
# scikit-learn and never uploads anything - at the cost of not reproducing
# the published model exactly (different forest implementation).
#
# NEEDS    step 6's parquet; Earth Engine write access
# WRITES   table assets under your project, plus a local manifest JSON
# RUN      python 07_upload_training_points.py --pool v4
# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
# ==========================================================================
"""Upload the WHOLE training table to Earth Engine, labeled, once.

    python 07_upload_training_points.py            # 709k rows -> one asset folder
    python 07_upload_training_points.py --check    # just report what is there

Step 8 uploads a 200,000-row stratified draw carrying only the seven features
and elsd. That is all the deployed model needs, and it is why every later
question about the training set has cost another full upload: the rows in
Earth Engine cannot be traced back to a basin or a date, so "train without
Taylor" or "train on Tuolumne alone" cannot be expressed server-side.

This uploads every row of full_training_table.parquet with four extra
properties, so those questions become filters instead of uploads:

    basin, date   which scene the row came from
    bin           its index in config.ELSD_BINS, so a subset can be
                  stratified the same way step 8 stratifies
    rnd           a fixed uniform draw in [0, 1)

STRATIFY WITH `rnd`, NOT WITH A SERVER-SIDE SORT. To take n rows from a bin,
compute the quantile of `rnd` that yields n and filter rnd < it. The counts
are known locally from the parquet, so the threshold is exact arithmetic
rather than a sort-and-limit over a large collection, and because `rnd` is
stored rather than regenerated, the same subset definition always returns the
same rows - two classifiers that differ only in their feature list are then
trained on identical data, which is what makes their scores comparable.

MEASURED COST: a 12,000-row batch exports in about 97 s and bills 0 EECU-s,
so the whole table is ~60 batches, running concurrently, for essentially no
compute. That is the entire reason this is worth doing up front: every
experiment after it is a filter.

The 200k-row v2 assets under train/global10m_v2 are left exactly as they are -
the deployed classifier was trained from them and must stay reproducible.
"""
import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
import config

FEATURES = config.EMBED_BANDS + ["era", "scf"]
BATCH = config.SAFE_BATCH_SIZE          # 12,000, the measured-safe payload
SEED = 0

# TWO POOLS, SIDE BY SIDE AND NEVER MIXED. v2 is the five ASO basins the
# deployed classifier was trained from and it must stay exactly as it is. v3
# is v2 with every validation scene that has 10 m truth appended, built by
# a script not shipped here - the SAME rows in the SAME order first, so the
# positional `rnd` draw of a v2 row is identical in v3 and a subset defined
# on one is the same rows in the other.
POOLS = {
    "v2": dict(parquet="full_training_table.parquet",
               folder="global10m_v2_labelled",
               manifest="labelled_asset_manifest.json"),
    "v3": dict(parquet="full_training_table_v3.parquet",
               folder="global10m_v3_labelled",
               manifest="labelled_asset_manifest_v3.json"),
    # v4 = v3 + Comox, both Brooks swaths and ACP, appended in that order so
    # v3 stays a prefix and every classifier defined on it keeps its rows.
    # Built for the leave-one-basin-out folds, where nothing can be
    # permanently held out because independence is enforced per fold.
    "v4": dict(parquet="full_training_table_v4.parquet",
               folder="global10m_v4_labelled",
               manifest="labelled_asset_manifest_v4.json"),
}
POOL = "v2"
PARQUET = config.TRAINING_TABLE_DIR / POOLS[POOL]["parquet"]
ROOT = f"projects/{config.PROJECT_ID}/assets/train/{POOLS[POOL]['folder']}"
MANIFEST = config.TRAINING_TABLE_DIR / POOLS[POOL]["manifest"]


def use_pool(name):
    """Point this module, and anything importing it, at one of POOLS."""
    global POOL, PARQUET, ROOT, MANIFEST
    if name not in POOLS:
        raise SystemExit("unknown pool %r; have %s" % (name, sorted(POOLS)))
    POOL = name
    PARQUET = config.TRAINING_TABLE_DIR / POOLS[name]["parquet"]
    ROOT = f"projects/{config.PROJECT_ID}/assets/train/{POOLS[name]['folder']}"
    MANIFEST = config.TRAINING_TABLE_DIR / POOLS[name]["manifest"]
    return POOL


def load_labeled():
    """The full table plus the bin index and the fixed random draw."""
    df = pd.read_parquet(PARQUET)
    df = df[np.isfinite(df[FEATURES + ["elsd"]]).all(axis=1)].reset_index(drop=True)
    b = np.full(len(df), -1, dtype="int64")
    for i, (lo, hi) in enumerate(config.ELSD_BINS):
        b[(df.elsd >= lo) & (df.elsd < hi)] = i
    df["bin"] = b
    df = df[df["bin"] >= 0].reset_index(drop=True)   # outside every bin = unusable
    df["rnd"] = np.random.default_rng(SEED).random(len(df))
    return df


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--pool", default="v2", choices=sorted(POOLS),
                    help="which labeled pool to upload")
    ap.add_argument("--limit-batches", type=int, default=None,
                    help="upload only the first N batches (smoke test)")
    args = ap.parse_args()

    use_pool(args.pool)
    print(f"pool {POOL}: {PARQUET.name} -> {ROOT}")
    df = load_labeled()
    print(f"{len(df):,} rows, {df.basin.nunique()} basins, {df.date.nunique()} scenes")
    print(df.groupby(["basin"]).agg(rows=("elsd", "size"),
                                    scenes=("date", "nunique")).to_string())
    print("\nrows per elsd bin: "
          + ", ".join(f"[{lo},{hi}) {int((df['bin'] == i).sum()):,}"
                      for i, (lo, hi) in enumerate(config.ELSD_BINS)))

    ee = config.ee_init()
    config.ensure_parent_folders(ee, ROOT)
    config.ensure_folder(ee, ROOT)
    if args.check:
        try:
            got = ee.data.listAssets({"parent": ROOT}).get("assets", [])
            print(f"\n{len(got)} batch assets already under {ROOT}")
        except Exception as ex:
            print(f"\ncannot list {ROOT}: {str(ex)[:90]}")
        return

    n_batches = int(np.ceil(len(df) / BATCH))
    if args.limit_batches:
        n_batches = min(n_batches, args.limit_batches)
    print(f"\nuploading {n_batches} batches of up to {BATCH:,} rows")
    pt = ee.Geometry.Point([0, 0])   # placeholder; export rejects null geometry
    tasks, ids = [], []
    for i in range(n_batches):
        chunk = df.iloc[i * BATCH:(i + 1) * BATCH]
        feats = []
        for row in chunk.itertuples(index=False):
            props = {n: float(getattr(row, n)) for n in FEATURES}
            props.update(elsd=float(row.elsd), basin=row.basin, date=row.date,
                         bin=int(row.bin), rnd=float(row.rnd))
            feats.append(ee.Feature(pt, props))
        asset = f"{ROOT}/batch_{i:03d}"
        try:
            ee.data.getAsset(asset)
            print(f"  batch {i:03d} exists, skipping")
            ids.append(asset)
            continue
        except Exception:
            pass
        t = ee.batch.Export.table.toAsset(
            collection=ee.FeatureCollection(feats),
            description=f"lbl_batch_{i:03d}", assetId=asset)
        t.start()
        tasks.append((t, asset))
        ids.append(asset)
    print(f"  {len(tasks)} started, {len(ids) - len(tasks)} already present")

    done, failed, t0 = [], [], time.time()
    pending = list(tasks)
    while pending:
        time.sleep(20)
        still = []
        for t, asset in pending:
            st = t.status()["state"]
            if st == "COMPLETED":
                done.append(asset)
            elif st in ("FAILED", "CANCELLED"):
                failed.append((asset, t.status().get("error_message", "")[:80]))
            else:
                still.append((t, asset))
        pending = still
        print(f"  [{time.time() - t0:5.0f}s] {len(done)} done, {len(failed)} failed, "
              f"{len(pending)} running", flush=True)
    for a, msg in failed:
        print(f"  FAILED {a}: {msg}")

    ok = [a for a in ids if a not in {x for x, _ in failed}]
    MANIFEST.write_text(json.dumps(
        {"asset_ids": ok, "n_rows": int(len(df)), "batch": BATCH,
         "seed": SEED, "features": FEATURES,
         "bins": [list(b) for b in config.ELSD_BINS]}, indent=1))
    print(f"\nwrote {MANIFEST} ({len(ok)} assets)")


if __name__ == "__main__":
    main()
