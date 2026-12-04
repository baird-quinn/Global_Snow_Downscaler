# ==========================================================================
# GETTING THE MODEL OUT OF EARTH ENGINE, as plain arrays.
#
# Earth Engine will not export a trained classifier: loading a saved one and
# asking for its structure returns an empty dictionary. The only way to hold
# the model outside Earth Engine is to retrain it from the same rows with the
# same seed and capture the trees as they come back, which is what this does.
# The result is a .npz of flat arrays you can evaluate with numpy alone.
#
# READ THE DOCSTRING BELOW BEFORE RELYING ON THE OUTPUT. Two undocumented
# Earth Engine limits shape the result, and the local forest is a faithful
# reconstruction rather than a byte-for-byte copy; the script measures and
# reports the difference.
#
# NEEDS    the uploaded pool and the training spec
# WRITES   <name>_forest.npz, the raw tree text, and a verification report
# RUN      python extract_forest_to_numpy.py --name v4all
# NOTE: some comments below mention scripts from the original project that
# are not included here (validation, ablation and figure tooling). They are
# named for provenance; nothing in this repository depends on them.
# ==========================================================================
"""Pull a trained random forest out of Earth Engine as flat arrays that can be
applied locally, and measure how far the local copy is from the deployed asset.

    python extract_forest_to_numpy.py --name noGT          # assemble, parse, verify
    python extract_forest_to_numpy.py --name noGT --verify-only
    python extract_forest_to_numpy.py --probe              # largest retrievable batch

WHY. Applying the forest in Earth Engine costs one export per date. For a daily
animation that is the entire cost and it does not amortise: the static
predictors are built once, but the classify runs every frame. With the forest
local, a frame costs numpy, and the number of frames stops mattering.

HOW THE TREES COME OUT. `ee.Classifier.explain()` returns a `trees` key: one
rpart-style text dump per tree, e.g.

    1) root 126 248.22 0
     2) A11<=0.141530 89 74.259 0
      4) A06<=0.0604960 51 27.487 0
       8) A02<=-0.0603537 19 0.0000 1.0192570209475544 *

Node ids are BINARY HEAP INDICES: the children of k are 2k and 2k+1, 2k being
the `<=` branch. Each line carries the test that LEADS INTO that node, so an
internal node's own split is read off its left child's condition. `*` marks a
terminal node and the number before it is the prediction; internal lines carry
a placeholder 0 in that position.

TWO EARTH ENGINE LIMITS SHAPE THIS SCRIPT. Both were measured here, not
assumed, and between them they are the reason the local forest is a
reconstruction rather than a copy.

1. EE DOES NOT KEEP explain() WITH AN EXPORTED CLASSIFIER. `load(asset)
   .explain()` is an empty dictionary - measured here, not assumed - so the
   forest has to be retrained from the same rows with the same seed and
   explained in the same expression.

2. explain() TRUNCATES `trees` TWICE OVER, BOTH TIMES SILENTLY. There is a
   COUNT cap of 15: `numberOfTrees` comes back as 100 while
   `ee.List(trees).size()` comes back as 15, and --probe shows forests of 40,
   30, 25, 20 and 15 trees all return exactly 15. There is ALSO a byte cap of
   about 16 MiB on the response, and that one is nastier, because it cuts the
   last tree off MID-LINE rather than dropping it: batches of 15 trees all
   came back as exactly "16.8 MB" - the same number for seven different seeds,
   which is what gave it away - and tree 13 ended at
   `                      7200739) e`, half a node line. Neither cap raises.
   `slice(90, 100)` returns an empty list rather than complaining, and an
   export built from 100 per-tree features died only later and obliquely, with
   "List.get: List index must be between 0 and 87".

   So the batch has to stay under BOTH caps, and every tree retrieved is
   checked for completeness: a finished rpart dump ends on a terminal node, so
   any tree whose text does not end in `*` was cut. One tree of this forest is
   ~1.12-1.24 MB, which puts BATCH at 10 (about 12 MB) with room to spare.

   WHAT MAKES IT WORKABLE: trees are seeded PER INDEX, not per forest.
   Measured - a 15-tree seed-0 forest's trees are byte-identical (sha1, all
   15) to the first 15 trees of the 100-tree seed-0 forest, and a seed-1
   forest's trees all differ. So a 100-tree forest is assembled from batches
   trained at seeds 0, 1, 2, ... of BATCH trees each, over the same rows with
   the same hyperparameters.

   WHICH MEANS THE LOCAL FOREST IS NOT THE DEPLOYED ASSET. Its first BATCH
   trees are literally the deployed forest's first BATCH trees; the rest are
   further independent bootstrap draws from the same 200,000 rows. It is the
   same recipe and the same data, so it is the same estimator, but a different
   random realisation of it. `verify` reports two separate numbers so this is
   never hidden:

     parser check       the local first-batch trees against an Earth Engine
                        forest of exactly those trees, through the image path.
                        This should be ~1e-7: it is purely whether the text
                        was read correctly.
     composition check  the full local forest against the DEPLOYED asset. This
                        is the random-realisation gap and it is real.

OUTPUT. Validation/forests/<name>_forest.npz with the forest as five parallel
arrays over every node of every tree - `feature` (index into FEATURES, -1 at a
leaf), `threshold`, `left`, `right`, `value` - plus `tree_root`, each tree's
root offset. Walk those arrays with your own code - numba suits it well - to
apply the forest offline, with no Earth Engine call per prediction.
"""
import argparse
import gzip
import hashlib
import importlib.util
import json
import re
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import config

_spec = importlib.util.spec_from_file_location(
    "t75", Path(__file__).parent / "08_train_model.py")
T = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(T)

FEATURES = T.FEATURES                     # EMBED_BANDS + ["era", "scf"]
OUT_DIR = config.ROOT / "Validation" / "forests"
SPECS = config.ROOT / "Validation" / "subset_classifiers.json"
BATCH = 10                                 # under both caps; see --probe
# Separator for the cached tree text. Built from chr() rather than written as
# an escape so no layer of quoting can turn it into a real newline.
SEP = chr(10) + "@@TREE@@" + chr(10)

NODE_RE = re.compile(r"^\s*(\d+)\)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)(\s+\*)?\s*$")
COND_RE = re.compile(r"^(.+?)(<=|>)(-?[0-9.]+(?:[eE][-+]?\d+)?)$")


# ------------------------------------------------------------- EE retrieval
def training_fc(ee, spec):
    """The exact rows the asset was trained on, as a FeatureCollection.

    THE POOL AND THE CAP BOTH COME FROM THE SPEC. This function was written
    when v2 was the only pool and no variant capped per basin, so it read
    `load_labeled()` at its v2 default and called the uncapped `thresholds`
    / `build_fc` unconditionally. Every v4 asset - which is every lobo fold
    and the deployed v4all - then failed the row-count guard below by 29 to
    55 rows, or by 11,495 for lobo_sierra, and the message blamed the pool
    for changing when the truth was that the wrong pool was being read: v2
    is 709,099 rows over 5 basins, v4 is 4,125,962 over 19. The guard was
    right to refuse. `use_pool` has to be called first, and the capped
    threshold/FC pair has to be used wherever `cap_per_basin` is set, or the
    rows are a different draw and the forest is a different forest.
    """
    T.UP.use_pool(spec.get("pool", "v2"))
    capped = bool(spec.get("cap_per_basin"))
    df = T.UP.load_labeled()
    sub = T.subset_frame(df, spec["basins"], spec["exclude_basins"],
                         spec["dates"], spec["exclude_dates"])
    thr = (T.thresholds_capped if capped else T.thresholds)(sub, spec["per_bin"])
    n = sum(k for _, k in thr.values())
    if n != spec["n_train"]:
        raise SystemExit("subset gives %d rows, the asset was trained on %d - "
                         "pool %s, cap_per_basin %s; the pool has changed and "
                         "this would not match"
                         % (n, spec["n_train"], T.UP.POOL, capped))
    ids = json.loads(T.UP.MANIFEST.read_text())["asset_ids"]
    build = T.build_fc_capped if capped else T.build_fc
    return build(ee, ids, spec["basins"], spec["exclude_basins"],
                 spec["dates"], spec["exclude_dates"], thr), n


def forest(ee, fc, n_trees, seed, vps):
    return (ee.Classifier.smileRandomForest(
                numberOfTrees=n_trees, variablesPerSplit=vps,
                minLeafPopulation=10, bagFraction=0.632, seed=seed)
            .setOutputMode("REGRESSION")
            .train(features=fc, classProperty="elsd", inputProperties=FEATURES))


def probe(ee, spec):
    """How many trees explain() will actually hand back in one call."""
    fc, _ = training_fc(ee, spec)
    for n in (40, 30, 25, 20, 15, 10, 5):
        got = ee.List(ee.Dictionary(forest(ee, fc, n, 0, spec["vps"]).explain())
                      .get("trees")).size().getInfo()
        print("  numberOfTrees=%-3d -> explain() returns %d" % (n, got))
        if got == n:
            print("  largest intact batch: %d" % n)
            return n
    raise SystemExit("explain() truncates even 5 trees")


def assemble(ee, spec, batch=BATCH):
    """Batches of `batch` trees at seeds 0,1,2,... until n_trees are gathered."""
    fc, n = training_fc(ee, spec)
    print("  %d rows, %d trees wanted, %d per batch, vps %d"
          % (n, spec["trees"], batch, spec["vps"]))
    texts, seed = [], 0
    while len(texts) < spec["trees"]:
        t0 = time.time()
        got = (ee.List(ee.Dictionary(forest(ee, fc, batch, seed, spec["vps"])
                                     .explain()).get("trees"))
               .slice(0, batch).getInfo())
        if len(got) != batch:
            raise SystemExit("seed %d returned %d of %d trees - lower --batch"
                             % (seed, len(got), batch))
        # A finished rpart dump ends on a terminal node. Anything else was cut
        # by the ~16 MiB response cap, which does it mid-line and in silence.
        cut = [i for i, g in enumerate(got) if not g.rstrip().endswith("*")]
        if cut:
            raise SystemExit(
                "seed %d: tree(s) %s came back truncated (%.1f MB total, cap is "
                "~16 MiB) - lower --batch"
                % (seed, cut, sum(len(g) for g in got) / 1e6))
        texts += got
        print("    seed %d: %d trees, %.1f MB  [%.0fs]"
              % (seed, len(got), sum(len(g) for g in got) / 1e6, time.time() - t0),
              flush=True)
        seed += 1
    texts = texts[:spec["trees"]]
    print("  %d trees, %.1f MB of text, from %d seeds"
          % (len(texts), sum(len(t) for t in texts) / 1e6, seed))
    return texts, batch


# ------------------------------------------------------------------ parsing
HEADER = ("n=", "node)", "* denotes")


def parse_tree(text, which=""):
    """One rpart dump -> (feature, threshold, left, right, value) arrays.

    NOTHING IS SKIPPED QUIETLY. The first version of this used a single regex
    and `continue`d on any line it did not match, which turned one malformed
    line in one tree out of a hundred into `KeyError: 7200739` thrown from
    the traversal thousands of nodes later - a node referenced as a child
    whose own line had been dropped. Anything that is not one of the three
    known header lines now has to parse or raise, naming the line.
    """
    cond, leaf, val = {}, {}, {}
    for lineno, ln in enumerate(text.splitlines(), 1):
        st = ln.strip()
        if not st or st.startswith(HEADER):
            continue
        nid_s, sep, rest = st.partition(")")
        toks = rest.split()
        if not sep or not nid_s.isdigit() or len(toks) < 4:
            raise SystemExit("%s line %d does not parse as a node: %r"
                             % (which, lineno, ln[:160]))
        nid = int(nid_s)
        star = toks[-1] == "*"
        if star:
            toks = toks[:-1]
        c, yval = toks[0], toks[3]
        leaf[nid] = star
        if star:
            val[nid] = float(yval)
        if c != "root":
            cm = COND_RE.match(c)
            if not cm:
                raise SystemExit("%s line %d: unparsed condition %r"
                                 % (which, lineno, c))
            f, op, thr = cm.groups()
            if f not in FEATURES:
                raise SystemExit("%s line %d: unknown feature %r (have %s)"
                                 % (which, lineno, f, FEATURES))
            cond[nid] = (FEATURES.index(f), op, float(thr))
    if 1 not in leaf:
        raise SystemExit("%s: no root node in tree text" % which)

    order, stack = [], [1]
    while stack:                           # pre-order, so the root lands at 0
        k = stack.pop()
        order.append(k)
        if not leaf[k]:
            stack += [2 * k + 1, 2 * k]
    pos = {k: i for i, k in enumerate(order)}

    n = len(order)
    feat = np.full(n, -1, np.int32)
    thr = np.zeros(n, np.float64)
    left = np.full(n, -1, np.int32)
    right = np.full(n, -1, np.int32)
    value = np.zeros(n, np.float64)
    for k in order:
        i = pos[k]
        if leaf[k]:
            value[i] = val[k]
            continue
        lo, hi = 2 * k, 2 * k + 1
        if lo not in cond or hi not in cond:
            raise SystemExit("internal node %d is missing a child" % k)
        fl, opl, tl = cond[lo]
        fr, opr, tr = cond[hi]
        # The left child must be the "<=" branch of the same variable at the
        # same threshold. If it is not, the heap convention has been misread
        # and every prediction would silently take the wrong branch.
        if fl != fr or opl != "<=" or opr != ">" or abs(tl - tr) > 1e-12:
            raise SystemExit("node %d children disagree: %s vs %s"
                             % (k, cond[lo], cond[hi]))
        feat[i], thr[i] = fl, tl
        left[i], right[i] = pos[lo], pos[hi]
    return feat, thr, left, right, value


def pack(texts):
    F, TH, L, R, V, roots = [], [], [], [], [], []
    for n, text in enumerate(texts):
        f, t, l, r, v = parse_tree(text, "tree %d" % n)
        off = sum(len(x) for x in F)
        roots.append(off)
        l = np.where(l >= 0, l + off, -1).astype(np.int32)
        r = np.where(r >= 0, r + off, -1).astype(np.int32)
        F.append(f); TH.append(t); L.append(l); R.append(r); V.append(v)
    out = dict(feature=np.concatenate(F), threshold=np.concatenate(TH),
               left=np.concatenate(L), right=np.concatenate(R),
               value=np.concatenate(V), tree_root=np.array(roots, np.int32))
    print("  parsed %d trees, %d nodes, %d leaves (%.0f leaves a tree)"
          % (len(roots), len(out["feature"]), int((out["feature"] < 0).sum()),
             (out["feature"] < 0).sum() / len(roots)))
    return out


# ------------------------------------------------------- local apply + check
def apply_local(X, fo, trees=None):
    """Mean over trees of the leaf values. X is (n, len(FEATURES))."""
    feat, thr = fo["feature"], fo["threshold"]
    left, right, value = fo["left"], fo["right"], fo["value"]
    roots = fo["tree_root"] if trees is None else fo["tree_root"][:trees]
    out = np.zeros(len(X))
    idx = np.arange(len(X))
    for r in roots:
        i = np.full(len(X), r, np.int64)
        while True:
            f = feat[i]
            live = f >= 0
            if not live.any():
                break
            go = np.where(X[idx, np.maximum(f, 0)] <= thr[i], left[i], right[i])
            i = np.where(live, go, i)
        out += value[i]
    return out / len(roots)


def ee_values(ee, clf, recs, group=8):
    """Classify each record through the IMAGE path, which is how maps are made."""
    pt = ee.Geometry.Point([0, 0])
    vals = []
    for i in range(0, len(recs), group):
        calls = []
        for p in recs[i:i + group]:
            img = (ee.Image.constant([float(p[k]) for k in FEATURES])
                   .rename(FEATURES).toFloat())
            calls.append(img.classify(clf)
                         .reduceRegion(ee.Reducer.first(), pt, 10)
                         .get("classification"))
        vals += ee.List(calls).getInfo()
    return np.array(vals, float)


def report(tag, mine, theirs):
    d = np.abs(mine - theirs)
    rel = d / np.maximum(np.abs(theirs), 1e-9)
    print("  %s over %d points" % (tag, len(d)))
    print("    exact            %d / %d" % (int((d == 0).sum()), len(d)))
    print("    max  |diff|      %.3g   (%.3g%% relative)" % (d.max(), 100 * rel.max()))
    print("    mean |diff|      %.3g" % d.mean())
    print("    p99  |diff|      %.3g" % np.percentile(d, 99))
    print("    mean  diff       %+.3g" % (mine - theirs).mean())
    return dict(n=int(len(d)), n_exact=int((d == 0).sum()),
                max_abs=float(d.max()), mean_abs=float(d.mean()),
                p99_abs=float(np.percentile(d, 99)),
                mean_signed=float((mine - theirs).mean()),
                max_rel=float(rel.max()))


def verify(ee, fo, spec, n_points, batch, seed=11):
    df = T.UP.load_labeled()
    sub = T.subset_frame(df, spec["basins"], spec["exclude_basins"],
                         spec["dates"], spec["exclude_dates"])
    rows = sub.sample(n=n_points, random_state=seed)
    recs = rows[FEATURES].to_dict("records")
    X = rows[FEATURES].to_numpy(float)
    out = {}

    # 1. is the TEXT READ CORRECTLY? Compare the first batch of local trees,
    #    which are the deployed forest's own first trees, with an Earth Engine
    #    forest of exactly those trees.
    fc, _ = training_fc(ee, spec)
    print("\n  [1] parser: local first %d trees vs EE's %d-tree seed-0 forest"
          % (batch, batch))
    out["parser"] = report("local vs EE, same trees",
                           apply_local(X, fo, trees=batch),
                           ee_values(ee, forest(ee, fc, batch, 0, spec["vps"]), recs))

    # 2. how far is the ASSEMBLED forest from the deployed asset?
    print("\n  [2] composition: full local forest vs the deployed %s"
          % spec["asset"].split("/")[-1])
    out["composition"] = report("local vs deployed", apply_local(X, fo),
                                ee_values(ee, ee.Classifier.load(spec["asset"]), recs))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="noGT", help="key in subset_classifiers.json")
    ap.add_argument("--batch", type=int, default=BATCH)
    ap.add_argument("--points", type=int, default=120)
    ap.add_argument("--refetch", action="store_true",
                    help="ignore the cached tree text and pull it again")
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--verify-only", action="store_true")
    args = ap.parse_args()

    specs = json.loads(SPECS.read_text())
    if args.name not in specs:
        raise SystemExit("%s not in %s (have %s)"
                         % (args.name, SPECS.name, ", ".join(specs)))
    spec = specs[args.name]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    npz = OUT_DIR / ("%s_forest.npz" % args.name)
    cache = OUT_DIR / ("%s_trees.txt.gz" % args.name)
    meta = OUT_DIR / ("%s_verify.json" % args.name)
    ee = config.ee_init()

    if args.probe:
        probe(ee, spec)
        return

    if not args.verify_only:
        # The raw text is cached because retrieving it costs 7 trainings and
        # parsing it is the part that needs iterating.
        if cache.exists() and not args.refetch:
            print("  reading cached tree text: %s" % cache.name)
            with gzip.open(cache, "rt", encoding="utf-8") as fh:
                texts = fh.read().split(SEP)
            batch = args.batch
            print("  %d trees, %.1f MB" % (len(texts), sum(map(len, texts)) / 1e6))
        else:
            texts, batch = assemble(ee, spec, args.batch)
            with gzip.open(cache, "wt", encoding="utf-8") as fh:
                fh.write(SEP.join(texts))
            print("  cached tree text -> %s (%.1f MB on disk)"
                  % (cache.name, cache.stat().st_size / 1e6))
        print("  first-tree sha1 %s (the deployed forest's tree 0)"
              % hashlib.sha1(texts[0].encode()).hexdigest()[:16])
        fo = pack(texts)
        np.savez_compressed(npz, **fo)
        print("  wrote %s (%.1f MB)" % (npz, npz.stat().st_size / 1e6))
    fo = dict(np.load(npz, allow_pickle=False))
    rep = verify(ee, fo, spec, args.points, args.batch)
    rep["batch"] = args.batch
    rep["asset"] = spec["asset"]
    meta.write_text(json.dumps(rep, indent=1))
    print("\n  wrote %s" % meta.name)


if __name__ == "__main__":
    main()
