# ==========================================================================
# RUN THE WHOLE TRAINING PIPELINE - steps 1 through 8, in order.
#
# Every numbered script in this folder is a standalone command-line program
# and can be run on its own. This runner exists so you do not have to type
# them out one at a time, or remember which order they go in: the number in
# each filename IS its position in the sequence, and this script simply walks
# that sequence and stops at the first failure.
#
# It is a thin wrapper on purpose. It launches each step as a separate
# process (the same way you would from a shell), checks the exit code, and
# prints how long the step took. It does not import the steps, hold state
# between them, or pass anything but command-line arguments - so a step that
# works here works identically when you run it by hand, and a step that fails
# here can be debugged by copying the command it printed.
#
# NEEDS    a completed config.py (copy config.example.py and edit it), and
#          NASA Earthdata credentials in ~/.netrc for step 2
# WRITES   nothing itself; each step writes its own outputs under ROOT
# RUN      python run_pipeline.py --list            show the steps, run nothing
#          python run_pipeline.py --dry-run         print the commands only
#          python run_pipeline.py                   steps 1-8
#          python run_pipeline.py --from 5          resume at step 5
#          python run_pipeline.py --only 8          one step
#
# TIME. Expect the better part of a day for a full run from nothing, almost
# all of it in two places: step 2 (the lidar download, tens of GB from NSIDC,
# several hours and the step most likely to need retries) and step 5 (the
# Earth Engine predictor sampling, which queues server-side export tasks and
# polls them). Steps 1, 3, 4, 6, 7 and 8 are minutes each. The per-step
# estimates printed below are order-of-magnitude only: they depend on how
# many basins and dates are in your config.py, on NSIDC's mood, and on how
# busy Earth Engine is.
#
# APPLYING the finished model is deliberately NOT part of this runner. Steps
# 9 and 10 need an area and a date that only you can choose, so run them by
# hand - see README.md in this folder.
# ==========================================================================
"""Sequential runner for the numbered training steps (1-8).

Why a Python runner and not a shell script: the pipeline is Python, the
project standard is Python, and this way one file works on Windows, macOS
and Linux without a second copy in a different language.
"""

import argparse
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent


# --------------------------------------------------------------------------
# THE SEQUENCE.
#
# One tuple per step:
#   number   - matches the leading digits of the filename
#   script   - the file to run, in this folder
#   args     - extra command-line arguments this step needs by default
#   mins     - a rough time estimate in minutes, printed before the step so a
#              long run is not a surprise. Wildly approximate; see the header.
#   what     - one line on what the step does
#   needs    - what has to be in place before it will work
# --------------------------------------------------------------------------
STEPS = [
    (1, "01_check_env.py", [], 1,
     "prove this machine can reach Earth Engine, read and write",
     "a completed config.py"),

    (2, "02_download_lidar.py", ["--download"], 240,
     "download airborne lidar snow depth (the ground truth) from NSIDC",
     "Earthdata credentials in ~/.netrc, and NSIDC's own download helper "
     "script in your data folder - see the top of the script"),

    (3, "03_clip_lidar.py", [], 10,
     "clip each lidar delivery to its basin outline",
     "step 2's downloads, and a basin-outline polygon per basin in Earth "
     "Engine (the `roi_asset` entries in config.py)"),

    (4, "04_aggregate_lidar_10m.py", [], 20,
     "average the 3 m lidar onto the model's 10 m grid",
     "step 3's clipped rasters"),

    (5, "05_download_predictor_stacks.py", [], 180,
     "build the seven model inputs at 10 m and sample them server-side",
     "Earth Engine access and the scene table in config.py"),

    (6, "06_build_training_table.py", [], 20,
     "join the inputs to the lidar truth, and write one local parquet",
     "steps 4 and 5"),

    (7, "07_upload_training_points.py", ["--pool", "v4"], 45,
     "upload the training rows to Earth Engine as table assets",
     "step 6's parquet, and Earth Engine write access"),

    (8, "08_train_model.py", ["--name", "v4all", "--pool", "v4",
                              "--cap-per-basin"], 30,
     "train the random forest in Earth Engine and export the classifier",
     "step 7's uploaded tables"),
]


def describe():
    """Print the sequence without running anything."""
    print("Training pipeline - run order\n")
    for n, script, args, mins, what, needs in STEPS:
        extra = (" " + " ".join(args)) if args else ""
        print("  %2d. %s%s" % (n, script, extra))
        print("      %s" % what)
        print("      needs: %s" % needs)
        print("      rough time: %s" % human_time(mins))
        print()
    print("Then, by hand, with an area and date of your choosing:")
    print("  09_predict_polygon.py   apply the model and write a GeoTIFF")
    print("  10_volume_adjust.py     correct the map's total snow volume")
    print("\nAlternative to steps 7 and 8, with no Earth Engine at all:")
    print("  train_local_rf.py       train a scikit-learn forest locally")


def human_time(mins):
    """Minutes as something readable, for the estimates above."""
    if mins < 60:
        return "~%d min" % mins
    return "~%.1f h" % (mins / 60.0)


def run_step(step, dry_run, passthrough):
    """Launch one step as a subprocess. Returns its exit code.

    The command is printed before it runs, so that a failing step can be
    reproduced by hand: copy the line, paste it, debug it there.
    """
    n, script, args, mins, what, needs = step
    cmd = [sys.executable, script] + args + passthrough

    print("=" * 74)
    print("STEP %d  %s" % (n, what))
    print("  needs: %s" % needs)
    print("  estimated: %s" % human_time(mins))
    print("  $ %s" % " ".join(cmd))
    print("=" * 74, flush=True)

    if dry_run:
        return 0

    t0 = time.time()
    # cwd=HERE so each step resolves config.py and its sibling scripts the
    # same way it would if you had cd'd into this folder yourself.
    proc = subprocess.run(cmd, cwd=str(HERE))
    took = (time.time() - t0) / 60.0
    print("\n-- step %d finished in %.1f min (exit %d)\n"
          % (n, took, proc.returncode), flush=True)
    return proc.returncode


def main():
    ap = argparse.ArgumentParser(
        description="Run the numbered training steps in order.")
    ap.add_argument("--list", action="store_true",
                    help="print the sequence and exit")
    ap.add_argument("--dry-run", action="store_true",
                    help="print each command without running it")
    ap.add_argument("--from", dest="start", type=int, default=1,
                    metavar="N", help="start at step N (default 1)")
    ap.add_argument("--to", dest="stop", type=int, default=99,
                    metavar="N", help="stop after step N")
    ap.add_argument("--only", type=int, default=None, metavar="N",
                    help="run step N alone")
    ap.add_argument("rest", nargs=argparse.REMAINDER,
                    help="anything after -- is passed to every step it is "
                         "valid for; mostly useful with --only")
    args = ap.parse_args()

    if args.list:
        describe()
        return 0

    if args.only is not None:
        args.start = args.stop = args.only

    # Strip the argparse REMAINDER separator if the user typed one.
    passthrough = [a for a in args.rest if a != "--"]
    if passthrough and args.only is None:
        # Passing the same flag to every step is almost never what someone
        # means, and a bad flag would fail each step in turn. Refuse early.
        raise SystemExit("extra arguments are only accepted with --only")

    todo = [s for s in STEPS if args.start <= s[0] <= args.stop]
    if not todo:
        raise SystemExit("no steps in range %d-%d" % (args.start, args.stop))

    total = sum(s[3] for s in todo)
    print("Running steps %d-%d (%d of %d). Rough total: %s.\n"
          % (todo[0][0], todo[-1][0], len(todo), len(STEPS),
             human_time(total)))

    wall = time.time()
    for step in todo:
        code = run_step(step, args.dry_run, passthrough)
        if code != 0:
            # Stop at the first failure rather than carrying on with missing
            # inputs: every later step depends on this one's outputs, and a
            # half-finished table is harder to spot than a stopped run.
            print("STOPPED: step %d (%s) exited %d."
                  % (step[0], step[1], code))
            print("Fix it, then resume with:  python run_pipeline.py --from %d"
                  % step[0])
            return code

    print("All requested steps finished in %.1f min."
          % ((time.time() - wall) / 60.0))
    print("\nNext, apply the model to an area of your choosing:")
    print("  python 09_predict_polygon.py --help")
    return 0


if __name__ == "__main__":
    sys.exit(main())
