# Downscaling Snow Depth with Satellite Snow Cover Frequency and Embeddings

Abstract: []

ECMWF's ERA5-Land climate reanalysis produces 9 km snow depth daily from 1950 to approximately one week from present. 
This code downscaled that model to 10 meter resolution anywhere the user desires.

It does not predict depth directly. It predicts a ratio between the downscaled depth and ERA5-Land.
the prediction is turned into a depth by multiplying by ERA5-Land. That framing ties the prediction
directly to the coarse model's volume and allows for generalizability with any input depth.

**Inputs (7)** Five axes from Google DeepMind's Satellite Embedding Dataset V1 (A02, A06, A11, A43, A59),
ERA5-Land snow depth for the date, and Sentinel-2 snow cover frequency (SCF).

---

## Quickest path: Run the trained model in the GEE code editor

The trained classifiers are published as an EarthEngine asset. 
In the Earth Engine Code Editor:

```javascript
var rf = ee.Classifier.load(
    'projects/ee-baird-a-quinn/assets/RF/sub_v4all_t100');
// predictors must be a 7-band image named exactly:
//   A02, A06, A11, A43, A59, era, scf
var ratio = predictors.classify(rf);
var depth = ratio.multiply(era);   // meters
```

| asset | trees | inputs | use |
|---|---|---|---|
| `RF/sub_v4all_t100` | 100 | all 7 | the reference model |
| `RF/sub_v4all_lite_t30` | 30 | all 7 | what the interactive app serves; much faster |
| `RF/sub_v4all_noscf_t100` | 100 | 6, no SCF for visualizing patterns from just the embeddings |
| `RF/sub_v4all_lite_noscf_t30` | 30 | 6 | fast, no SCF |

**The Visualization App: `javascript/app_global_snow_depth.js`.** 
Paste it into the Code Editor and run it.

**The Downloader App: `javascript/app_snow_depth_downloader.js`.** 
Copy of the visualizer with more user-tunable parameters.
Paste into the Code Editor and run. Follow instructions to download a raster for a specified location and date.
This saves to your Google Drive and you can download from there.

**The Sentinel-2 NDSI SCF App: `javascript/app_s2_scf.js`.** 
Copy and paste into the GEE Code Editor and run. 
Modify parameters, view, and download SCF for specified areas.

---

## Repository layout

```
python/        the pipeline: training data -> trained model -> maps
python/README.md
               setup, the run order, and how to apply the model
javascript/    Earth Engine Code Editor scripts, standalone
javascript/README.md
               which scripts run as-is, and how to rebuild the assets the
               rest need in your own project
javascript/data/training_table_20k.csv
               19,805 training rows, ready to upload as a table asset
```

The two halves are independent. Nothing in `javascript/` reads anything from
`python/`, and vice versa.

Three of the Code Editor scripts run for anyone with an Earth Engine account.
Two more were the analysis behind the model and point at private assets;
`javascript/README.md` lists what each one needs and where the equivalent
data comes from.

---

## Running the pipeline yourself

Full detail is in [`python/README.md`](python/README.md). In short:

### Setup

1. A Google Cloud project with the Earth Engine API enabled and registered
   at <https://code.earthengine.google.com/register>.
2. A service-account key for it (JSON) with the Earth Engine Resource Writer
   role. **Keep it out of version control** — `.gitignore` already excludes
   `*.json` and `python/config.py`.
3. `pip install earthengine-api geemap geedim rasterio numpy pandas pyarrow scikit-learn joblib`
4. Copy `python/config.example.py` to `python/config.py` and edit the three
   marked values: your project id, the path to your key, and a data folder.
5. `python 01_check_env.py` — proves auth, read access and write access
   before you spend time on anything else.

### The steps

The number in each filename is its position in the sequence.

| | script | what it does |
|---|---|---|
| 1 | `01_check_env.py` | prove this machine can reach Earth Engine, read and write |
| 2 | `02_download_lidar.py` | airborne lidar snow depth (the truth) from NSIDC |
| 3 | `03_clip_lidar.py` | cut each delivery to its basin |
| 4 | `04_aggregate_lidar_10m.py` | 3 m → 10 m, by averaging, not sampling |
| 5 | `05_download_predictor_stacks.py` | build the 7 inputs at 10 m |
| 6 | `06_build_training_table.py` | join inputs to truth → one local parquet |
| 7 | `07_upload_training_points.py` | put those rows where Earth Engine can train on them |
| 8 | `08_train_model.py` | train and export the classifier |
| 9 | `09_predict_polygon.py` | apply the model to an area, write a GeoTIFF |
| 10 | `10_volume_adjust.py` | correct the map's total snow volume |

Or run steps 1–8 in one go:

```
python run_pipeline.py --list     # show the sequence, run nothing
python run_pipeline.py            # steps 1-8, stopping at the first failure
python run_pipeline.py --from 5   # resume
```

Steps 9 and 10 stay manual, because the area and the date are yours to
choose. Step 9 picks its model **by name** from `subset_classifiers.json`;
that file ships in `python/`, but the script looks for it at
`<ROOT>/Validation/subset_classifiers.json` — copy it there, or pass
`--classifier v2` to use whatever `CLASSIFIER_ASSET_ID` in your config points
at.

Step 10 exists because the model places snow well but inherits its overall
magnitude from ERA5-Land, which is biased.

**Step 7 cannot be skipped if you want an Earth Engine model.** The forest
trains on Google's servers, so the rows have to be there; the pool is far too
large to pass inline in a request.

### Or train entirely offline

`python/train_local_rf.py` reads the same local parquet and trains a
scikit-learn forest on your machine. No upload, no Earth Engine for this
step:

```
python train_local_rf.py --rows 20000 --holdout-basin kc
```

It will **not** reproduce the published model — Earth Engine's forest and
scikit-learn's are different implementations and will not agree tree for
tree. Use it to experiment, to retrain on your own basins, or to work
somewhere Earth Engine is not available.

To get the *published* forest out of Earth Engine and into numpy instead, use
`extract_forest_to_numpy.py`. Earth Engine will not export a trained
classifier — loading a saved one and asking for its structure returns an empty
dictionary — so that script rebuilds it from the same rows and the same seed,
and measures how far the reconstruction sits from the deployed asset.

### Training data

The 200,000-row table the published model was trained on is not included
here, for storage reasons. `javascript/data/training_table_20k.csv` is a
20,000-row sample drawn from the same pool, and step 6 rebuilds a full table
locally from your own lidar and predictor stacks.

---

## Notes and limits

- **The training basin outlines are private.** The `roi_asset` entries in
  `config.example.py` point at polygons in the original author's Earth Engine
  project. To rebuild the training set from scratch, supply your own basin
  outlines. None of this affects using the published model.
- **Snow-cover frequency is hemisphere-dependent.** It counts snowy looks in
  the melt season, so the month window flips south of the equator; see
  `config.example.py`.
- **ERA5-Land zero is not zero.** Treat anything near zero as no snow;
  the model multiplies by ERA5-Land, so a near-zero coarse depth produces a
  near-zero map regardless of what the ratio says.

## Data sources

Satellite embeddings: Google Satellite Embedding V1. Snow depth
reanalysis: ECMWF ERA5-Land. Optical imagery: Copernicus Sentinel-2.
See scripts and publication for more detail.
