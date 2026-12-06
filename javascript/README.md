# Earth Engine Code Editor scripts

Paste any of the three scripts in Group 1 into <https://code.earthengine.google.com> and press Run.

---

## Group 1 — runs as-is, for anyone

These reference only world-readable assets, so they work the moment you paste
them in. No uploads, no setup, no data of your own.

| script | what it does |
|---|---|
| **`app_global_snow_depth.js`** | **Start here.** The interactive snow-depth map: pick a date and an area, and it builds the predictors, loads the trained model and draws the result. |
| `app_snow_depth_downloader.js` | Bulk export of the same predictions to Drive, over a date range. More user-tunability. |
| `app_s2_scf.js` | Sentinel-2 snow-cover frequency on its own — the melt season frequency layer that is one of the model's seven inputs. |

The trained models they load are published and world-readable. The 30-tree models load much faster and are able to load larger areas before hitting GEE compute ceilings. sub_v4all_lite_noscf_t30 is the fastest.

```
projects/ee-baird-a-quinn/assets/RF/sub_v4all_t100          100 trees, 7 inputs
projects/ee-baird-a-quinn/assets/RF/sub_v4all_lite_t30       30 trees, 7 inputs
projects/ee-baird-a-quinn/assets/RF/sub_v4all_noscf_t100    100 trees, no SCF
projects/ee-baird-a-quinn/assets/RF/sub_v4all_lite_noscf_t30 30 trees, no SCF
```

---

## Group 2 — needs assets you build yourself

These two were the analysis behind the model: comparing the satellite
embeddings against physiography, and ERA5-Land against SNODAS and SnowModel.
They are included because they show *how the questions were asked*, not
because they will run for you unchanged.

**They will not run as-is.** Both point at private assets in the original
author's project, which are not published. To use them you have to build the
equivalents in your own project and repoint the asset ID strings.

| script | private assets referenced |
|---|---|
| `ML/ERA.js` | 29 basin outlines, 57 lidar scenes, 23 point tables, 12 Landsat SCF tiles, 8 SnowModel rasters, 1 older RF model |
| `ML/embedVphys1.js` | 21 basin outlines, 49 lidar scenes, 31 point tables, 11 Landsat SCF tiles |

Both also read SNODAS from `projects/climate-engine/snodas/daily`, which is
public and needs nothing from you.

### A warning before you start

**The twelve `SCF/Landsat_*` tiles no longer exist even in the original
project**, so both of these scripts are already broken against the account
that wrote them. These were previous runs that utilized user-created and uploaded 
Landsat SCF. You will hit errors on names of this shape regardless of
what you build:

```
SCF/Landsat_h003v001_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug
SCF/Landsat_h003v004_...   and ten more tiles
```

Delete or replace those references as you go. Their absence is not something
you have done wrong.

---

## What the private assets are, and how to make your own

Asset IDs appear as plain string literals, nearly all near the top of each
script, in the form:

```javascript
var roitb = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/tb_perim');
var sdtb  = ee.Image('projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160426');
```

Replace `ee-baird-a-quinn` with your own project and the asset name with
yours.

### `geom/*` — basin outlines (`ee.FeatureCollection`)

A polygon per study basin, used to clip everything else. The cheapest to
recreate: draw one in the Code Editor's geometry tools and save it as an
asset, or upload a shapefile or GeoJSON of a watershed boundary. Names follow
the basin's two-letter code — `tb_perim` is Tuolumne, `kc_perim` is Kings
Canyon, `er_multi` is East River, and so on.

These are the only family you can make in minutes, with no external data.

### `lidar/*` — observed snow depth (`ee.Image`, 50 m)

Airborne lidar snow depth, which is the ground truth everything is scored
against. Sources, all free but all requiring registration:

- **ASO** (`ASO_50M_SD_*`) — NASA/JPL Airborne Snow Observatory, via NSIDC:
  <https://nsidc.org/data/aso_50m_sd>. The naming carries straight through:
  `ASO_50M_SD_USCATB_20160426` is Tuolumne, 26 April 2016.
- **SnowEx** (`SNEX20_QSI_SD_3M_*`) — NASA SnowEx, also via NSIDC.
- **CLPX** (`CLPX_50M_SD_*`) — the Cold Land Processes Experiment, 2003.
- **NIVAL MCS** (`NIVAL_MCS_Lidar_*`) — Boise State's Mores Creek Summit
  series; ask the group that collected it.

Download the GeoTIFFs, then upload them as image assets (Assets → New → Image
upload). Keep the file naming, and the scripts need fewer edits.

### `train/*` — sampled point tables (`ee.FeatureCollection`)

Points where predictor values and lidar depth have already been extracted and
stored together — the training rows, in Earth Engine form. These exist purely
to avoid re-sampling on every run.

**You probably do not need to rebuild these.** `data/training_table_20k.csv`
in this folder is the same thing in portable form: 19,805 rows across 19
basins, with the seven predictors, the target, and the basin and date.

Upload it as a table asset (Assets → New → CSV file) and point the scripts at
it, or use it directly for training. Columns:

```
A02 A06 A11 A43 A59   five Satellite Embedding axes
era                   ERA5-Land snow depth for that cell and date (m)
scf                   snow-cover frequency, 0-1
elsd                  the target: observed depth / era
basin date            which scene the row came from
```

To make your own instead, `../python/06_build_training_table.py` does exactly
this from lidar and predictor stacks.

### `SCF/*` — Landsat snow-cover frequency (`ee.Image`)

Long-record snow persistence from Landsat, tiled. These are the dead
references above. `app_s2_scf.js` computes the modern Sentinel-2 equivalent
from scratch with no assets at all, and `../python/scf_ndsi.py` is the same
calculation — either is a better starting point than rebuilding the Landsat
tiles.

### `SnowModel/*` — SnowModel simulation output (`ee.Image`)

Gridded snow depth from the SnowModel physical model, at 50–100 m, used in
`ML/ERA.js` as a physical-model comparison. Not a public product; it comes
from whoever ran the simulation.

### `RF/ERA_4_14_finalMaybe` — an older trained model

`ML/ERA.js` loads a private, earlier classifier rather than one of the four
published ones. Repoint it at `RF/sub_v4all_t100` (world-readable, see Group
1) unless you specifically want to reproduce that older run — the seven band
names it expects are the same.

---

## Suggested order

1. Run `app_global_snow_depth.js` — nothing to set up, and it shows what the
   model does.
2. Upload one basin outline and one ASO lidar scene for the same basin.
3. Upload `data/training_table_20k.csv` as a table asset.
4. Open `ML/ERA.js` or `ML/embedVphys1.js` only if you need what they do.
   Each wants dozens of assets and they are the two largest files here, so
   work through one script and one asset family at a time, commenting out the
   sections you have not supplied data for yet.
