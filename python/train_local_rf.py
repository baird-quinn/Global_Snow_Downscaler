# ==========================================================================
# ALTERNATIVE TO STEPS 7 AND 8 - train the model without Earth Engine.
#
# The normal path (steps 7 then 8) uploads the training table to Earth Engine
# trains there, because that is how the published model was made and the only
# way to produce a classifier the Earth Engine apps can load. This script is
# the offline alternative: it reads the same local training table and trains
# a scikit-learn random forest on your own machine. No upload, no Earth Engine
# account needed for this step.
#
# WHAT IT IS AND IS NOT. It is the same learning problem on the same rows with
# matched hyperparameters. It is NOT a reproduction of the published model:
# Earth Engine's forest (smileRandomForest) and scikit-learn's are different
# implementations, so the two will not agree tree for tree or prediction for
# prediction. Use this to experiment, to retrain on your own data, or to work
# somewhere Earth Engine is not available. Use steps 7+8 to reproduce the
# published asset, and extract_forest_to_numpy.py to pull the published model out of
# Earth Engine into numpy.
#
# WHAT THE MODEL PREDICTS. Not snow depth directly, but `elsd`, the ratio of
# observed depth to ERA5-Land's modeled depth for that cell and date. A
# prediction is turned back into a depth by multiplying by ERA5-Land again.
# The model is therefore a downscaler: it learns how real snow departs from
# the coarse model, which transfers between places far better than learning
# absolute depth would.
#
# NEEDS    step 6's parquet (ROOT/TrainingTable/...), a completed config.py,
#          scikit-learn and pandas
# WRITES   rf_local.joblib (the model) and rf_local_report.json (how it did)
# RUN      python train_local_rf.py
#          python train_local_rf.py --rows 20000 --holdout-basin kc
# ==========================================================================
"""Train the snow-depth downscaling random forest locally, with scikit-learn.

HOW THE ROWS ARE CHOSEN. By default this mirrors the published model's
sampling: a cap so that no single basin can dominate, applied within bins of
the target, drawing up to --rows rows in total. The cap matters more than the
total. One basin contributing ten times the rows of another does not make the
model ten times better there; it makes the model that basin's model.

HOW BIG A TRAINING SET. The default is 20,000 rows rather than the 200,000
the published model used, because it trains in a fraction of the time and is
a sensible size to experiment at. It is a default, not a recommendation: pass
--rows 200000 to match the published model's volume. Rows drawn from the same
handful of basins carry less new information than rows from a new basin, so
if you want a bigger training set, adding basins is the stronger move.

HOW IT IS SCORED. If --holdout-basin is given, that basin is removed from
training and scored separately - a leave-one-basin-out test, which is the
honest measure of whether the model transfers to ground it has never seen.
Without it you get an out-of-bag score, which is optimistic because every
basin is represented in training.
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import config

FEATURES = config.EMBED_BANDS + ["era", "scf"]
TARGET = "elsd"

# Matched to the deployed Earth Engine forest: 100 trees, 3 variables tried
# per split, at least 10 samples in a leaf, each tree grown on a 0.632
# bootstrap sample. The names differ between the two libraries; the meanings
# line up one to one.
N_TREES = 100
VARIABLES_PER_SPLIT = 3
MIN_LEAF = 10
BAG_FRACTION = 0.632
SEED = 0


def load_table(path=None):
    """The training table written by 06_build_training_table.py."""
    if path:
        p = Path(path)
    else:
        cands = sorted(Path(config.TRAINING_TABLE_DIR).glob("full_training_table*.parquet"))
        if not cands:
            raise SystemExit(
                "no training table under %s - run 06_build_training_table.py "
                "first, or pass --table" % config.TRAINING_TABLE_DIR)
        # Prefer the largest pool, which is the most recent in this project.
        p = max(cands, key=lambda q: q.stat().st_size)
    df = pd.read_parquet(p)
    missing = [c for c in FEATURES + [TARGET] if c not in df.columns]
    if missing:
        raise SystemExit("%s has no column(s): %s" % (p.name, ", ".join(missing)))
    print("table %s: %d rows, %d basin(s)"
          % (p.name, len(df), df.basin.nunique() if "basin" in df else -1))
    return df


def capped_sample(df, n_rows, seed=SEED):
    """Up to `n_rows`, shared as evenly as the data allows between basins.

    Within each basin the draw is spread across bins of the target so the
    deep tail is not swamped by the shallow bulk, which is most of any
    snow-depth distribution.
    """
    rng = np.random.default_rng(seed)
    if "basin" not in df.columns:
        take = min(n_rows, len(df))
        return df.iloc[rng.choice(len(df), take, replace=False)]

    edges = [lo for lo, _ in config.ELSD_BINS] + [config.ELSD_BINS[-1][1]]
    df = df.assign(_bin=pd.cut(df[TARGET], bins=edges, labels=False,
                               include_lowest=True))
    basins = sorted(df.basin.unique())
    per_basin = max(1, n_rows // len(basins))
    out = []
    for b in basins:
        g = df[df.basin == b]
        bins = [x for x in sorted(g._bin.dropna().unique())]
        per_bin = max(1, per_basin // max(1, len(bins)))
        for i in bins:
            gi = g[g._bin == i]
            take = min(per_bin, len(gi))
            out.append(gi.iloc[rng.choice(len(gi), take, replace=False)])
    sub = pd.concat(out).drop(columns="_bin")
    if len(sub) > n_rows:
        sub = sub.iloc[rng.choice(len(sub), n_rows, replace=False)]
    print("sampled %d rows from %d basin(s), %d-%d per basin"
          % (len(sub), len(basins),
             sub.basin.value_counts().min(), sub.basin.value_counts().max()))
    return sub


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--table", default=None,
                    help="parquet to train on; default: the largest one in "
                         "ROOT/TrainingTable")
    ap.add_argument("--rows", type=int, default=20000,
                    help="total training rows after the per-basin cap")
    ap.add_argument("--holdout-basin", default=None,
                    help="basin code to leave out of training and score on")
    ap.add_argument("--trees", type=int, default=N_TREES)
    ap.add_argument("--out", default="rf_local.joblib")
    args = ap.parse_args()

    from sklearn.ensemble import RandomForestRegressor
    import joblib

    df = load_table(args.table)
    df = df[np.isfinite(df[FEATURES + [TARGET]]).all(axis=1)]

    held = None
    if args.holdout_basin:
        if "basin" not in df.columns:
            raise SystemExit("table has no basin column to hold out")
        if args.holdout_basin not in set(df.basin):
            raise SystemExit("no basin %r; have %s"
                             % (args.holdout_basin, sorted(set(df.basin))))
        held = df[df.basin == args.holdout_basin]
        df = df[df.basin != args.holdout_basin]
        print("holding out %s: %d rows" % (args.holdout_basin, len(held)))

    train = capped_sample(df, args.rows)
    X = train[FEATURES].to_numpy("float32")
    y = train[TARGET].to_numpy("float32")

    rf = RandomForestRegressor(
        n_estimators=args.trees,
        max_features=VARIABLES_PER_SPLIT,
        min_samples_leaf=MIN_LEAF,
        max_samples=BAG_FRACTION,
        bootstrap=True,
        oob_score=True,
        random_state=SEED,
        n_jobs=-1,
    )
    print("training %d trees on %d rows x %d inputs ..." % (args.trees, len(X), X.shape[1]))
    rf.fit(X, y)

    rep = {"rows": int(len(X)), "trees": int(args.trees), "features": FEATURES,
           "oob_r2": float(rf.oob_score_),
           "importance": {f: float(v) for f, v in
                          zip(FEATURES, rf.feature_importances_)}}
    print("out-of-bag R2 %.3f" % rep["oob_r2"])
    print("importance: " + ", ".join("%s %.3f" % (f, v)
                                     for f, v in rep["importance"].items()))

    if held is not None and len(held):
        # Scored as DEPTH, not as the ratio the model fits, because depth is
        # what anyone actually wants and the ratio flatters the model wherever
        # ERA5-Land is already close.
        ph = rf.predict(held[FEATURES].to_numpy("float32"))
        obs_d = held[TARGET].to_numpy("float32") * held["era"].to_numpy("float32")
        pred_d = ph * held["era"].to_numpy("float32")
        r = float(np.corrcoef(obs_d, pred_d)[0, 1])
        rep["holdout_basin"] = args.holdout_basin
        rep["holdout_n"] = int(len(held))
        rep["holdout_pearson_r_depth"] = r
        rep["holdout_bias_m"] = float(np.mean(pred_d - obs_d))
        print("held-out %s: n=%d  Pearson r (depth) %.3f  bias %+.3f m"
              % (args.holdout_basin, len(held), r, rep["holdout_bias_m"]))

    joblib.dump({"model": rf, "features": FEATURES, "target": TARGET}, args.out)
    Path(args.out).with_name("rf_local_report.json").write_text(
        json.dumps(rep, indent=1))
    print("wrote %s and rf_local_report.json" % args.out)
    print("\nTo predict a depth: multiply the model's output by ERA5-Land's\n"
          "snow depth for the same cell and date.")


if __name__ == "__main__":
    main()
