# The Python pipeline

Training data in, trained model out, snow-depth maps after that. Everything
here runs from a shell; nothing needs the Earth Engine Code Editor.

**If you only want to use the model, you do not need any of this.** The
trained classifiers are published and world-readable — go to
[`09_predict_polygon.py`](09_predict_polygon.py), or to
[`../javascript/app_global_snow_depth.js`](../javascript/app_global_snow_depth.js)
for the point-and-click version. The steps before 9 exist to rebuild the
model from scratch.

---

## Setup, once

1. **A Google Cloud project with the Earth Engine API enabled**, registered
   at <https://code.earthengine.google.com/register>.
2. **A service-account key** for it (a JSON file) with the Earth Engine
   Resource Writer role. Keep it out of version control — `.gitignore`
   already excludes `*.json` and `config.py`.
3. **Packages**:
   ```
   pip install earthengine-api geemap geedim rasterio numpy pandas pyarrow scikit-learn joblib
   ```
4. **Your own config.** Copy `config.example.py` to `config.py` and edit the
   three marked values near the top: `PROJECT_ID`, `SERVICE_ACCOUNT_KEY` and
   `ROOT` (a folder with room to spare — tens of GB if you rebuild the full
   training set). Nothing else in that file has to change to get started.
5. **Check it:** `python 01_check_env.py`. It proves the imports, the
   authentication, read access and write access, which is far cheaper than
   discovering a missing permission three hours into a download.

---

## The order

The number in each filename is its position in the sequence. Run them in
that order, or let the runner do it:

```
python run_pipeline.py --list      # show the sequence, run nothing
python run_pipeline.py --dry-run   # print the commands it would run
python run_pipeline.py             # steps 1-8
python run_pipeline.py --from 5    # resume after fixing something
```

The runner is a thin wrapper: it launches each step as its own process,
prints the exact command first, stops at the first non-zero exit, and tells
you how to resume. Anything it can do you can do by hand.

| step | script | what it does |
|---|---|---|
| 1 | `01_check_env.py` | prove this machine can reach Earth Engine, read and write |
| 2 | `02_download_lidar.py` | airborne lidar snow depth — the ground truth — from NSIDC |
| 3 | `03_clip_lidar.py` | cut each delivery down to its basin outline |
| 4 | `04_aggregate_lidar_10m.py` | average the 3 m lidar onto the model's 10 m grid |
| 5 | `05_download_predictor_stacks.py` | build the seven model inputs at 10 m and sample them |
| 6 | `06_build_training_table.py` | join inputs to truth → one local parquet |
| 7 | `07_upload_training_points.py` | upload those rows to Earth Engine as table assets |
| 8 | `08_train_model.py` | train the forest in Earth Engine, export the classifier |
| 9 | `09_predict_polygon.py` | apply the model to an area and write a GeoTIFF |
| 10 | `10_volume_adjust.py` | correct the map's total snow volume |

Steps 9 and 10 are not in the runner, because the area and the date are
yours to choose.

### Two things will stop a first run

- **Step 2 needs NSIDC's own download helper.** NSIDC generates it when you
  order granules; it is stamped with your order, so it is not shipped here.
  The top of `02_download_lidar.py` says where to put it. You also need
  Earthdata credentials in a `~/.netrc` file.
- **Steps 3 and 5 need a basin-outline polygon per basin, in Earth Engine.**
  The `roi_asset` entries in `config.example.py` point at polygons in the
  original author's private project. Draw or upload your own and put their
  asset IDs there. This is the one genuinely manual part of a rebuild.

### How long

Budget the better part of a day for a run from nothing, nearly all of it in
step 2 (tens of GB from NSIDC, and the step most likely to need retries) and
step 5 (Earth Engine queues the sampling as server-side export tasks and the
script polls them). The other steps are minutes each. `run_pipeline.py`
prints a rough estimate before each step and the elapsed time after it.

---

## Applying the model

`09_predict_polygon.py` builds the seven predictors over an area for a date,
runs the classifier, and downloads the result as a GeoTIFF. Three ways to say
where:

```
# a lon/lat box
python 09_predict_polygon.py --name cascades --date 2016-04-01 \
    --bbox -122.4 43.6 -121.0 45.2 --out-scale 100

# a real state outline, so no compute is spent on ocean
python 09_predict_polygon.py --name oregon --date 2016-04-01 \
    --us-state Oregon --out-scale 100

# an exact rectangle in meters, centered on a point
python 09_predict_polygon.py --name mtcook --date 2004-08-15 \
    --center 170.1 -43.6 --size-km 40 40 --out-scale 50
```

`--out-scale` is the output cell size in meters and is the main cost dial:
100 m is cheap and good for a region, 10 m is the scale the model was trained
at and is much more expensive over a large area.

`--classifier` picks the model **by name** from `subset_classifiers.json`,
not by asset path. That file ships here, but the script looks for it at
`<ROOT>/Validation/subset_classifiers.json` — copy it there first, or pass
`--classifier v2` to fall back on whatever `CLASSIFIER_ASSET_ID` in your
config points at.

The output is a relative depth multiplied by ERA5-Land's own depth, so it
inherits ERA5-Land's volume, which is biased. `10_volume_adjust.py` applies a
single multiplicative correction so the total matches an independent
estimate:

```
python 10_volume_adjust.py path/to/cascades_20160401_pred100m.tif
```

A per-cell version of that correction was tried and rejected — it de-amplified
deep snow and flattened real terrain contrast.

---

## The other files

| file | what it is |
|---|---|
| `config.example.py` | copy to `config.py`. Paths, auth, the basin and scene tables, the predictor definition. Imported by everything; never run directly. |
| `run_pipeline.py` | the sequential runner described above. |
| `scf_ndsi.py` | the snow-cover-frequency calculation, imported by step 5. Not a step of its own. |
| `subset_classifiers.json` | the four deployed model variants, by name. Copy to `<ROOT>/Validation/`. |
| `train_local_rf.py` | an alternative to steps 7 and 8: trains a scikit-learn forest from the same local parquet, with no upload and no Earth Engine. |
| `extract_forest_to_numpy.py` | pulls a trained Earth Engine forest into numpy arrays, so it can be applied offline. |

### Training offline instead

```
python train_local_rf.py --rows 20000 --holdout-basin kc
```

It reads the same parquet step 6 writes and matches the deployed
hyperparameters, but it will **not** reproduce the published model: Earth
Engine's forest and scikit-learn's are different implementations and will not
agree tree for tree. Use it to experiment, to retrain on your own basins, or
to work somewhere Earth Engine is not available. With `--holdout-basin` that
basin is removed from training and scored separately, which is the honest
measure of whether a model transfers to ground it has never seen.

### Getting the published forest into numpy

Earth Engine will not export a trained classifier: load a saved one, ask for
its structure, and you get an empty dictionary. `extract_forest_to_numpy.py`
works around that by retraining from the same rows with the same seed and
capturing the tree structure in batches, then measures how far the
reconstruction sits from the deployed asset. It is a reconstruction, not a
copy, and the script reports the difference rather than hiding it.

---

## What the model predicts

Not snow depth. It predicts `elsd` — observed depth divided by ERA5-Land's
modeled depth for the same cell and day — and a prediction becomes a depth by
multiplying by ERA5-Land again. That is what lets a model trained in the
Sierra Nevada say something useful about Patagonia: the ratio transfers
between places far better than an absolute depth could.

Inputs, seven of them: five satellite-embedding axes (compact summaries of
several years of Sentinel-2 appearance), ERA5-Land snow depth for the date,
and snow-cover frequency.

Two consequences worth knowing before you read a map:

- **ERA5-Land zero is not zero.** Treat anything below about 1 cm as no snow.
  The model multiplies by ERA5-Land, so a near-zero coarse depth gives a
  near-zero map whatever the ratio says.
- **The model never predicts bare ground.** It returns a positive ratio
  everywhere ERA5-Land has snow, so melted-out areas need a separate
  threshold rather than being discovered by the model.

## Training data

The 200,000-row training table the published model was trained on is not
included here, for storage reasons.
`../javascript/data/training_table_20k.csv` is a 20,000-row sample drawn from
the same pool — enough to inspect the format, to upload as a table asset, or
to train something small. Step 6 rebuilds a full table locally from your own
lidar and predictor stacks.
