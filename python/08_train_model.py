# ==========================================================================
# STEP 8 - train the model.
#
# Trains a random forest in Earth Engine on a chosen slice of the uploaded
# pool and exports it as a classifier asset. The published model is the
# variant named `v4all`: all basins, capped so no single basin dominates,
# 200,000 rows, 100 trees.
#
# The script is written to train any named slice because the original project
# used it for leave-one-basin-out and input-ablation experiments. For this
# repository only the deployed variant matters; the rest of the machinery is
# left in place rather than cut out, so the code is unchanged from the version
# that produced the published model.
#
# NEEDS    step 7's uploaded tables
# WRITES   a classifier asset, and a spec JSON recording how it was trained
# RUN      python 08_train_model.py --name v4all --pool v4 --cap-per-basin
# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
# ==========================================================================
"""Train one classifier on any subset of the labeled training pool.

    python 08_train_model.py --name noGT --exclude-basins gt
    python 08_train_model.py --name tb_only --basins tb
    python 08_train_model.py --name one_scene --dates 2015-04-09
    python 08_train_model.py --name loo_tb --exclude-basins tb --trees 100
    python 08_train_model.py --name v3all_noscf --pool v3 --exclude-basins gt \
        --no-scf --vps 2
    python 08_train_model.py --list

Every variant is a FILTER over the single labeled pool uploaded by
07_upload_training_points.py, so asking a new question costs one classifier
export and no new upload. The classifier is a real
ee.Classifier.smileRandomForest and DEFAULTS to the deployed hyperparameters
(100 trees, variablesPerSplit 3, minLeafPopulation 10, bagFraction 0.632,
seed 0), so its output is directly comparable with the deployed model and
with an input-ablation run. --trees, --vps, --min-leaf and --no-scf move off
those defaults when the question is about the recipe rather than the data;
bagFraction and seed never move, so the bags stay comparable.

STRATIFICATION IS DONE WITH THE STORED `rnd`, NOT SERVER-SIDE SORTING. Step
08 caps each config.ELSD_BINS bin at TARGET_TOTAL_TRAINING_POINTS / 4 rows.
Here the same cap is applied by working out, LOCALLY from the parquet, the
`rnd` quantile that leaves that many rows in each bin of the chosen subset,
then filtering rnd < threshold server-side. Two consequences worth stating:

  - it is exact. The counts come from the same table the pool was built from,
    so the thresholds are arithmetic, not a sample.
  - it is reproducible and NESTED. `rnd` was drawn once and stored, so a
    smaller cap always yields a subset of the rows a larger cap yields, and
    two variants that overlap share the rows they have in common. When the
    training-volume experiment shows a difference, that difference is the
    extra DATA, not a different random draw.

A subset with fewer rows than the cap in a bin simply keeps all of them,
which is the honest behavior for the small variants: a single scene should
be allowed to be small rather than padded.

WHAT COUNTS AS INDEPENDENT. --exclude-basins removes whole basins, not
scenes, because the point of a held-out test is that no training row shares
ground with the target. Removing a date while keeping the basin leaves the
model trained on the same pixels a few weeks apart, which is not independence
in any useful sense - and at 11 km the ERA5 predictor would be near-identical
too.
"""
import argparse
import importlib.util
import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).parent))
import config

_spec = importlib.util.spec_from_file_location(
    "up73", Path(__file__).parent / "07_upload_training_points.py")
UP = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(UP)

RF_ROOT = f"projects/{config.PROJECT_ID}/assets/RF"
# What a row must HAVE to be eligible. This stays the full set even under
# --no-scf, deliberately: a no-SCF variant trained on rows its with-SCF twin
# could not use would differ by the rows as well as the column, and the pair
# would stop being an ablation.
FEATURES = config.EMBED_BANDS + ["era", "scf"]
# What the forest is FITTED on. --no-scf drops the Sentinel-2 column from
# inputProperties and nothing else, so the two forests see identical rows and
# differ by exactly one predictor. Set in main().
TRAIN_FEATURES = list(FEATURES)
SPECS = config.ROOT / "Validation" / "subset_classifiers.json"


def write_spec(args, asset, n_train, sub, basins, ex_b, dates, ex_d):
    """Record what this variant is, for 76 and every other reader.

    subset_classifiers.json, not the EE asset list, is what the scorers read:
    the asset carries a forest but not the feature list, the row filter or the
    basins it was allowed to see, and those are what make a number mean
    something. Called on both paths - a fresh export and an asset that was
    already there - so the record cannot drift from the assets.
    """
    specs = json.loads(SPECS.read_text()) if SPECS.exists() else {}
    specs[args.name] = dict(asset=asset, trees=args.trees, vps=args.vps,
                            min_leaf=args.min_leaf,
                            features=list(TRAIN_FEATURES),
                            pool=UP.POOL, cap_per_basin=bool(args.cap_per_basin),
                            per_bin=args.per_bin, n_train=int(n_train),
                            basins=basins, exclude_basins=ex_b,
                            dates=dates, exclude_dates=ex_d,
                            subset_rows=int(len(sub)),
                            scenes=int(sub.date.nunique()),
                            basins_used=sorted(sub.basin.unique().tolist()))
    SPECS.write_text(json.dumps(specs, indent=1))
    print(f"   {asset}\n   recorded in {SPECS}")


def subset_frame(df, basins, exclude_basins, dates, exclude_dates):
    m = pd.Series(True, index=df.index)
    if basins:
        m &= df.basin.isin(basins)
    if exclude_basins:
        m &= ~df.basin.isin(exclude_basins)
    if dates:
        m &= df.date.isin(dates)
    if exclude_dates:
        m &= ~df.date.isin(exclude_dates)
    return df[m]


def allocate(avail, total):
    """Split `total` rows over basins as equally as availability allows.

    WHY A CAP EXISTS AT ALL. The v3 pool is not balanced and cannot be: a
    basin's row count is set by how many scenes it has and how much of each
    scene had valid 10 m truth, so Upper Seymour contributes 600,000 rows and
    TVC 40,000. Drawn proportionally, the two BC basins plus Mores Creek are
    55% of every training set, and "does adding tundra help in tundra" is then
    answered mostly by how much British Columbia happened to be in the draw.
    The capped variant gives every basin the same share of each elsd bin,
    subject to what it actually has, so the comparison is about which basins
    are present rather than how large they are.

    Water-filling, so nothing is wasted: everyone takes an equal share, basins
    with less than their share give the remainder back, and it is split again
    over those that can still use it, until no one can take more.
    """
    take = {b: 0 for b in avail}
    left = set(b for b, n in avail.items() if n > 0)
    rem = int(total)
    while left and rem > 0:
        share = rem // len(left)
        if share == 0:
            # fewer rows left than basins: hand them out one each, in the
            # order that keeps the result deterministic
            for b in sorted(left)[:rem]:
                take[b] += 1
            break
        done = []
        for b in sorted(left):
            n = min(share, avail[b] - take[b])
            take[b] += n
            rem -= n
            if take[b] >= avail[b]:
                done.append(b)
        if not done and share * len(left) >= rem:
            break
        for b in done:
            left.discard(b)
    return take


def thresholds_capped(sub, per_bin):
    """rnd cut-off per (basin, elsd bin) under an equal-share basin cap."""
    out = {}
    for i in range(len(config.ELSD_BINS)):
        g = sub[sub["bin"] == i]
        avail = g.groupby("basin").size().to_dict()
        for b, n in allocate(avail, per_bin).items():
            if n <= 0:
                continue
            r = np.sort(g.loc[g.basin == b, "rnd"].values)
            out[(b, i)] = ((1.0, len(r)) if len(r) <= n
                           else (float(r[n]), n))
    return out


def build_fc_capped(ee, ids, basins, exclude_basins, dates, exclude_dates, thr):
    merged = ee.FeatureCollection([ee.FeatureCollection(a) for a in ids]).flatten()
    f = ee.Filter.notNull(FEATURES + ["elsd"])
    if basins:
        f = ee.Filter.And(f, ee.Filter.inList("basin", list(basins)))
    if exclude_basins:
        f = ee.Filter.And(f, ee.Filter.Not(
            ee.Filter.inList("basin", list(exclude_basins))))
    if dates:
        f = ee.Filter.And(f, ee.Filter.inList("date", list(dates)))
    if exclude_dates:
        f = ee.Filter.And(f, ee.Filter.Not(
            ee.Filter.inList("date", list(exclude_dates))))
    base = merged.filter(f)
    parts = [base.filter(ee.Filter.And(ee.Filter.eq("basin", b),
                                       ee.Filter.eq("bin", i),
                                       ee.Filter.lt("rnd", t)))
             for (b, i), (t, _) in sorted(thr.items())]
    return ee.FeatureCollection(parts).flatten()


def thresholds(sub, per_bin):
    """rnd cut-off per elsd bin that leaves `per_bin` rows of this subset."""
    out = {}
    for i in range(len(config.ELSD_BINS)):
        r = np.sort(sub.loc[sub["bin"] == i, "rnd"].values)
        if len(r) <= per_bin:
            out[i] = (1.0, len(r))            # keep everything in this bin
        else:
            out[i] = (float(r[per_bin]), per_bin)
    return out


def build_fc(ee, ids, basins, exclude_basins, dates, exclude_dates, thr):
    merged = ee.FeatureCollection([ee.FeatureCollection(a) for a in ids]).flatten()
    f = ee.Filter.notNull(FEATURES + ["elsd"])
    if basins:
        f = ee.Filter.And(f, ee.Filter.inList("basin", list(basins)))
    if exclude_basins:
        f = ee.Filter.And(f, ee.Filter.Not(
            ee.Filter.inList("basin", list(exclude_basins))))
    if dates:
        f = ee.Filter.And(f, ee.Filter.inList("date", list(dates)))
    if exclude_dates:
        f = ee.Filter.And(f, ee.Filter.Not(
            ee.Filter.inList("date", list(exclude_dates))))
    base = merged.filter(f)
    parts = [base.filter(ee.Filter.And(ee.Filter.eq("bin", i),
                                       ee.Filter.lt("rnd", t)))
             for i, (t, _) in thr.items()]
    return ee.FeatureCollection(parts).flatten()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", help="short tag; asset becomes RF/sub_<name>_t<trees>")
    ap.add_argument("--basins", default=None, help="comma list to KEEP")
    ap.add_argument("--exclude-basins", default=None, help="comma list to DROP")
    ap.add_argument("--dates", default=None, help="comma list to KEEP")
    ap.add_argument("--exclude-dates", default=None, help="comma list to DROP")
    ap.add_argument("--per-bin", type=int,
                    default=config.TARGET_TOTAL_TRAINING_POINTS // len(config.ELSD_BINS))
    ap.add_argument("--pool", default="v2", choices=sorted(UP.POOLS),
                    help="which labeled pool to filter; v3 adds the "
                         "validation scenes")
    ap.add_argument("--cap-per-basin", action="store_true",
                    help="give every basin an equal share of each elsd bin "
                         "instead of drawing proportionally")
    ap.add_argument("--trees", type=int, default=100)
    ap.add_argument("--vps", type=int, default=3, help="variablesPerSplit")
    ap.add_argument("--min-leaf", type=int, default=10,
                    help="minLeafPopulation. 10 is the deployed setting and "
                         "the default. The Lite recipe is --trees 30 "
                         "--min-leaf 100: a 30-tree forest is 0.8 MB against "
                         "27 MB and 3-8x quicker to APPLY, which is a fixed "
                         "cost every map tile pays before a pixel is read.")
    ap.add_argument("--no-scf", action="store_true",
                    help="fit on embeddings + ERA5 only, for the app's Fast "
                         "model. Give --vps 2 with it: an ablation run "
                         "scored the same six inputs at both settings and vps "
                         "3 was 0.010 worse pooled. Use a --name that says so "
                         "- the asset id is not marked otherwise.")
    ap.add_argument("--features", default=None,
                    help="comma list of columns to FIT on, a subset of "
                         "FEATURES. The row filter is untouched, so a reduced "
                         "model sees exactly the rows its full twin saw and "
                         "the pair differs by the columns alone. Give --vps "
                         "round(sqrt(p)) with it. Mutually exclusive with "
                         "--no-scf, which is the same thing for one column.")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--list", action="store_true", help="show built classifiers")
    args = ap.parse_args()

    global TRAIN_FEATURES
    if args.no_scf and args.features:
        raise SystemExit("--no-scf and --features say the same thing twice; "
                         "give one")
    if args.no_scf:
        TRAIN_FEATURES = [f for f in FEATURES if f != "scf"]
    elif args.features:
        TRAIN_FEATURES = [f.strip() for f in args.features.split(",")]
        unknown = [f for f in TRAIN_FEATURES if f not in FEATURES]
        if unknown:
            raise SystemExit("not columns of the pool: %s (have: %s)"
                             % (unknown, ", ".join(FEATURES)))

    UP.use_pool(args.pool)
    ee = config.ee_init()
    if args.list:
        got = ee.data.listAssets({"parent": RF_ROOT}).get("assets", [])
        for a in got:
            print(" ", a["id"].split("/")[-1], a["type"])
        return
    if not args.name:
        raise SystemExit("--name is required")

    # the manifest is only written when the upload finishes, and --dry-run
    # needs nothing but the parquet - so it is read lazily, below
    df = UP.load_labeled()
    split = lambda s: [x.strip() for x in s.split(",")] if s else None
    basins, ex_b = split(args.basins), split(args.exclude_basins)
    dates, ex_d = split(args.dates), split(args.exclude_dates)

    sub = subset_frame(df, basins, ex_b, dates, ex_d)
    if not len(sub):
        raise SystemExit("subset is empty")
    thr = (thresholds_capped(sub, args.per_bin) if args.cap_per_basin
           else thresholds(sub, args.per_bin))
    n_train = sum(n for _, n in thr.values())
    print(f"{args.name}: pool {UP.POOL} {len(df):,} -> subset {len(sub):,} rows "
          f"({sub.basin.nunique()} basins, {sub.date.nunique()} scenes)")
    if args.cap_per_basin:
        got = {}
        for (b, i), (_, n) in thr.items():
            got[b] = got.get(b, 0) + n
        for i, (lo, hi) in enumerate(config.ELSD_BINS):
            n = sum(x for (b, j), (_, x) in thr.items() if j == i)
            print(f"   bin [{lo},{hi}): {n:,} of "
                  f"{int((sub['bin'] == i).sum()):,} available")
        print("   per basin, equal share of each bin:")
        for b in sorted(got, key=lambda k: -got[k]):
            print(f"     {b:<18} {got[b]:>7,} of "
                  f"{int((sub.basin == b).sum()):>9,}")
    else:
        for i, (lo, hi) in enumerate(config.ELSD_BINS):
            t, n = thr[i]
            avail = int((sub["bin"] == i).sum())
            print(f"   bin [{lo},{hi}): {n:,} of {avail:,} available"
                  + ("  (all)" if t >= 1.0 else f"  rnd < {t:.6f}"))
    print(f"   training rows: {n_train:,} | {args.trees} trees, "
          f"vps {args.vps}, minLeaf {args.min_leaf} | "
          f"fitted on {', '.join(TRAIN_FEATURES)}")
    if args.dry_run:
        return

    man_path = UP.MANIFEST
    if not man_path.exists():
        raise SystemExit(f"{man_path.name} not found - "
                         f"07_upload_training_points.py --pool {UP.POOL} "
                         f"has not finished uploading the pool yet")
    ids = json.loads(man_path.read_text())["asset_ids"]
    asset = f"{RF_ROOT}/sub_{args.name}_t{args.trees}"
    # THE SPEC IS WRITTEN EITHER WAY. An existing asset used to return here,
    # which is right about the training - the forest is built, do not pay for
    # it twice - and wrong about the record: an export task that COMPLETED
    # server-side after this process was killed leaves the asset without an
    # entry in subset_classifiers.json, and 76 reads that file, not the asset
    # list. The model was then permanently unscoreable, and the only way out
    # was to delete a perfectly good forest and retrain it. Falling through to
    # the spec write instead makes an interrupted campaign restartable, which
    # matters most for the long multi-fold runs where a kill is likeliest.
    trained = False
    try:
        ee.data.getAsset(asset)
        print(f"   already exists -> {asset}")
        trained = True
    except Exception:
        pass
    if trained:
        write_spec(args, asset, n_train, sub, basins, ex_b, dates, ex_d)
        return
    fc = ((build_fc_capped if args.cap_per_basin else build_fc)
          (ee, ids, basins, ex_b, dates, ex_d, thr))
    rf = (ee.Classifier.smileRandomForest(
              numberOfTrees=args.trees, variablesPerSplit=args.vps,
              minLeafPopulation=args.min_leaf, bagFraction=0.632, seed=0)
          .setOutputMode("REGRESSION")
          .train(features=fc, classProperty="elsd",
                 inputProperties=TRAIN_FEATURES))
    t = ee.batch.Export.classifier.toAsset(
        classifier=rf, description=f"sub_{args.name}_t{args.trees}"[:100],
        assetId=asset)
    t0 = time.time()
    t.start()
    while t.active():
        time.sleep(15)
    st = t.status()
    print(f"   [{time.time() - t0:.0f}s] {st['state']} "
          f"{st.get('error_message', '')}")
    if st["state"] != "COMPLETED":
        raise SystemExit("training failed")

    write_spec(args, asset, n_train, sub, basins, ex_b, dates, ex_d)


if __name__ == "__main__":
    main()
