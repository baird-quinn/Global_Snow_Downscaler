/////////////////////////////////////////////////////////////
// Global 10m Snow Depth Predictor - GEE Code Editor App
// baird, generated with Claude Code
//
// TWO MODELS, THREE FORESTS. The Model dropdown picks the predictors:
//  - Full: 5 Satellite Embedding axes (2017-2025 mean) + ERA5-Land snow_depth
//    (date-matched) + Sentinel-2-derived SCF (fixed Apr-Aug composite,
//    computed on the fly).
//  - Fast: embeddings + ERA5-Land only, never touches Sentinel-2 - much
//    cheaper per run, at a real accuracy cost, since SCF is the
//    second-most-important predictor after ERA5.
// Either model runs on one of four FORESTS (Forest dropdown), which are two
// choices crossed: v2's five basins or v3's fourteen, at 100 trees or 30.
//  - Lite v2 (the default): 30 trees. r 0.98 against Full v2, bias < 0.02 m,
//    and 3-8x quicker to apply - loading the forest is a fixed cost every tile
//    pays before a single pixel is read, so it is the part a visitor feels.
//  - Full v2 (100 trees): the asset every published validation number came
//    from, and the one to reproduce them with.
//  - Lite v3 (30 trees) and v3 (100 trees): fourteen basins instead of five,
//    reaching Arctic tundra, boreal forest, Norway and coastal BC.
// The no-Taylor forest is an investigation tool - it exists to make East River
// a held-out test - and is deliberately NOT offered here. It is still in the
// downloader, app_snow_depth_downloader.js.
// Every forest has both builds, so the two dropdowns are independent.
// Target: elsd = lidar_sd / era_sd (multiplicative correction factor).
// predicted_sd = classify(rf) * era_sd
//
// MODEL v2 (current). Trained on 29 scenes across 5 basins: Tuolumne and
// Kings (CA), Rio Grande and Gunnison-Taylor (CO), Olympics (WA). Two
// changes from v1, both validated against lidar:
//   1. The training target is now a 10 m MEAN of the 3 m ASO rasters, not a
//      single 3 m pixel sampled per 10 m point. Point-sampling biased the
//      target toward drifts wherever snow cover is patchy - caught because
//      the Olympics are 62% snow-free in February. This was the larger of
//      the two effects.
//   2. Added the Olympics, the only maritime-forest basin in the ASO
//      archive, filling the low-SCF / deep-snow regime the alpine basins
//      leave empty.
// Pearson r against lidar, v1 -> v2:
//   East River CO   0.795 -> 0.819  (4/4 dates improved)
//   Mores Creek ID  0.442 -> 0.533  (11/12 dates improved)
// External sites (v2, no training data on that continent):
//   Dischma CH      0.842  (3 lidar dates)
//   Hardangervidda  0.776  (2 dates, predictors ~15 yr after survey)
// v1 remains at .../global_snow_depth_rf[_no_scf] for rollback.
//
// No lake mask / SNODAS / terrain-physiography / CDM PREDICTORS (removed
// per the global-10m redesign). OUTPUT masks are applied after the model
// runs - all global, none changes what the model sees (see "output masks"):
//   - ERA5-Land glacier cells (the 33.33 m sentinel) and their bilinear halo
//   - open water, JRC Global Surface Water v1.4 occurrence >= 50%
//   - optional: GLIMS glacier outlines (off by default, never validated)
// CRS is dynamic per-request UTM, computed from the area's center each run -
// never a single global CRS.
//
// AREA. Defaults to one ERA5-Land cell (0.1 deg) picked with a click - the
// smallest area the ERA5 input resolves, so it bounds the compute; a drawn
// rectangle is still available from the Area dropdown. Picking a cell or
// finishing a rectangle runs the prediction straight away and clears the
// previous one; Re-run repeats it after a setting changes.
/////////////////////////////////////////////////////////////

///////////////////////
///////// config ////////
///////////////////////
// THE TWO FORESTS THIS APP SERVES. They differ by one predictor and nothing
// else. Both are the Lite recipe - 30 trees, minLeafPopulation 100 - on the
// whole v4 pool: nineteen basins, ninety scenes, 199,962 rows drawn as an
// equal share of each depth bin per basin, so no one basin's row count decides
// the fit. The nineteen run from the Arctic Coastal Plain and the Brooks Range
// through boreal interior Alaska, Hardangervidda and coastal British Columbia
// to the maritime Sierra.
//
// The v2 (five-basin) and v3 (fourteen-basin) forests are deliberately not
// offered here or in the downloader any more. They still exist as assets and
// every published validation number came from v2, but a dropdown of eight
// near-identical forests asks for a choice the user has no way to evaluate.
//
// WHY LITE AND NOT THE 100-TREE BUILD. Applying a forest is a FIXED cost every
// map tile pays before a single pixel is read, and it dominated an interactive
// run: on a constant image, with no data reads at all, the 100-tree v2 forest
// took 27.8 s on the first request and 5-10 s after, against 3.3 s then
// 1.7-2.3 s for its 30-tree build - 0.8 MB of asset against 27 MB. The
// downloader script offers the 100-tree v4 forest for anyone who wants it.
var CLASSIFIER_ASSET_ID_V4_LITE = 'projects/ee-baird-a-quinn/assets/RF/sub_v4all_lite_t30';
// The Fast build of the SAME forest: same rows, same seed, same per-bin draw,
// with the scf column dropped from inputProperties and nothing else changed.
// variablesPerSplit 2 rather than the 3 its with-SCF twin uses -
// An input-ablation run scored these same six inputs at both settings over 88
// scenes and 3 was 0.010 worse pooled, the mtry = sqrt(p) rule of thumb
// agreeing with the measurement (sqrt(6) = 2.4).
//
// Dropping SCF costs real accuracy - it is the second-most-important predictor
// after ERA5-Land, and on the v2 pair out-of-bag R2 fell from 0.505 to 0.431 -
// but it skips the Sentinel-2 composite, which is the single most expensive
// part of the computation.
var CLASSIFIER_ASSET_ID_V4_LITE_NO_SCF = 'projects/ee-baird-a-quinn/assets/RF/sub_v4all_lite_noscf_t30';
// >>> PASTE THE DOWNLOADER'S CODE EDITOR LINK HERE <<<
// Open app_snow_depth_downloader.js in the Code Editor, press "Get Link", and
// paste the URL between the quotes. Empty = no button, just an instruction.
var DOWNLOADER_URL = 'https://code.earthengine.google.com/cc77bf932074ac3351339dcba53fbf0a';
// >>> PASTE A LINK TO THE WRITTEN DOCUMENTATION HERE (GitHub README, a doc,
// anything with a URL) <<<. Every explanation this sidebar collapses is also
// worth having in one readable place; set this and a link to it appears at the
// top of the sidebar. Empty = no link row.
var README_URL = '';

var EMBED_BANDS = ['A02', 'A06', 'A11', 'A43', 'A59'];
// 2017-2025. The v2 classifier was trained and validated on the 2017-2024
// mean (pipeline/config.py still uses 2024); 2025 was added here once that
// year was published. Adding it moves the mean by 1-7% of the bands' spatial
// SD within an ERA5 cell (Davos, Tuolumne, Aoraki; 2026-09-18), far inside
// the spread the model was trained across.
var EMBED_YEAR_START = 2017, EMBED_YEAR_END = 2025;
var S2_SCF_YEAR_START = 2019, S2_SCF_YEAR_END = 2024;
var S2_SCF_MONTH_START = 4, S2_SCF_MONTH_END = 8; // Apr-Aug, N hemisphere
// Southern-hemisphere mirror. SCF is the fraction of scenes in the window with
// NDSI > 0 - a melt-season persistence proxy. Apr-Aug is the melt season only
// north of the equator; south of it those months are the ACCUMULATION season,
// so the same calculation measures close to the opposite thing. Measured at
// Rio del Yeso, Chile (33.6 S) against a 0.34 m lidar truth: the northern
// window gave r = +0.457 and a raw bias of +2.88 m, the mirrored window
// r = +0.546 and +0.23 m.
//
// Switched at PREDICTION time only - the classifier is unchanged and is fed
// the mirrored-window SCF as the same predictor, since "fraction of local
// melt-season scenes still holding snow" means the same physical thing in
// either hemisphere once the months are the local melt season. All training
// basins are northern, so nothing about the fit changes.
var S2_SCF_MONTH_START_SH = 10, S2_SCF_MONTH_END_SH = 2; // Oct-Feb, wraps year
// SCL classes to mask (cloud shadow, cloud med/high prob, cirrus).
// NOT 11 (snow/ice) - that's the signal SCF is meant to capture.
var S2_SCL_MASK_CLASSES = [3, 8, 9, 10];
// Scene-level pre-filter before the (expensive) per-image clip+reproject
// step: heavily-clouded scenes contribute little after per-pixel masking
// anyway, but cost the same work regardless - drop them first. 20% (the
// validated pipeline uses 70%) keeps roughly a third of the scenes where
// clouds are common - Davos 36 of 115, Aoraki 34 of 115, Olympics 103 of
// 221 over 2019-2024 - and most of them where skies are clear (Tuolumne 268
// of 343). The SCF is a fraction of clear observations, so fewer scenes
// make it noisier, not biased by cloud.
var S2_MAX_CLOUDY_PIXEL_PERCENT = 20;
// The scale the model was trained and validated at.
var PREDICTOR_SCALE = 10;
// Scale the app builds the predictors at. FIXED at 10 m - see DEFAULT_SCALE
// below for why the Resolution dropdown was removed. The very timings that
// dropdown was added for are the reason it went:
//     Davos     100 m  2.8 s | 30 m  4.2 s | 10 m 19.7 s
//     Tuolumne  100 m 21.0 s | 30 m 14.2 s | 10 m 17.0 s
// At Tuolumne, where enough Sentinel-2 scenes cover the area to matter,
// coarsening bought nothing - 100 m was SLOWER than 10 m. The snow-cover
// input is read at 20 m whatever the output scale and applying the classifier
// is a fixed per-tile cost, so the coarse options only ever produced depths
// that had never been validated.
var DEFAULT_SCALE = PREDICTOR_SCALE;
var MAX_AREA_KM2_WARN = 5000; // soft warning threshold, not a hard block

// LOW-SNOW CHECK. depth = classify(rf) x ERA5, so where ERA5-Land has no snow
// the whole map is zero, whatever the model says, and where it has only a few
// cm the downscaled map is too shallow to show much. When the date's ERA5
// depth is under ERA_SEARCH_MIN_M the app looks back for the most recent date
// that reached it and offers that. "No snow" (ERA_SNOW_MIN_M) is a threshold,
// not == 0: ERA5-Land's bare-ground value at 00 UTC is not exactly zero
// (-7e-24 m at Tuolumne, 2024-09-15) and 1 mm traces come and go all summer.
// Measured cost of the 365-day look-back over one cell: 6-8 s, in the
// background - the map does not wait for it.
var ERA_SNOW_MIN_M = 0.01;    // below this ERA5 has no snow (also the global layer's cut-off)
var ERA_SEARCH_MIN_M = 0.25;  // the look-back wants at least this much
var ERA_SEARCH_DAYS = 365;
// ERA5-Land pins glacier and ice-sheet cells at 10 m w.e. = 33.33 m (32.2 m
// at Aletsch, 33.33 m on Greenland, Vostok and Austfonna, 2024-04-01); no
// real seasonal snowpack reaches this. Same test as glacierHalo.
var ERA_GLACIER_M = 30;
// ERA5-Land's native grid: reduceRegion on it reads each cell exactly once
var ERA5_CRS = 'EPSG:4326';
var ERA5_TRANSFORM = [0.1, 0, -180.05, 0, -0.1, 90.05];

// DEPTH COLOR SCALE. Linear 0 to DEPTH_MAX_DEFAULT, which covers most
// mountain snowpacks; deeper cells saturate white. Tick "Color scale: 95th
// percentile" to fit the scale to the run instead - worth it for shallow
// ground (tundra at 0.2-0.6 m is one flat color on a 4 m ramp) and for very
// deep snow that would otherwise clip. A percentile and not the maximum,
// because a few drift cells would otherwise set the scale for the whole map -
// but 95 and not 90: at 90 a tenth of the pixels sit at or past the top of the
// ramp, which is enough white to flatten the deep end of the map into one
// tone. 95 keeps the same protection from outliers and leaves the gradient
// readable where the snow is deepest.
// Display only: the inspector and the volume factor are meters whatever the
// scale says.
var DEPTH_MAX_DEFAULT = 4;     // m at the top of the fixed scale
var AUTO_SCALE_PCT = 95;       // percentile the auto scale fits to
var AUTO_SCALE_STEP = 0.25;    // round the fitted cap up to this, for tidy ticks
var AUTO_SCALE_MIN = 0.25;     // never collapse the scale to nothing
var PALETTE = ['#000000', '#0b1a3a', '#123a7a', '#1f5fbf', '#4a90e2', '#7ec8ff', '#cfeeff', '#ffffff'];

// vis params for a depth layer at whatever cap this run is using
function depthVisParams(cap) {
  return {min: 0, max: cap, palette: PALETTE};
}
var embedVis = {min: -0.15, max: 0.15, palette: ['67001f', 'f7f7f7', '053061']};
var scfVis = {min: 0, max: 1, palette: ['000000', 'AD0556', 'FFFFFF']};

// The eight forests the two dropdowns reach between them: v2 and v3, each at
// 100 trees and 30, each with and without SCF. The no-Taylor asset is not
// loaded here - see the header.
var rfV4Lite = ee.Classifier.load(CLASSIFIER_ASSET_ID_V4_LITE);
var rfV4LiteNoScf = ee.Classifier.load(CLASSIFIER_ASSET_ID_V4_LITE_NO_SCF);

/////////////////////////////////////
////// predictor construction //////
/////////////////////////////////////
// mirrors pipeline/05_download_predictor_stacks.py at scale = 10 - keep both
// in sync. Deliberate differences: the embedding mean includes 2025, the
// scene cloud limit is 20% not 70% (see config), and at scales above 20 m
// the SCF is aggregated from 20 m (buildS2ScfImage).
// Every builder takes `scale`, the grid the predictors are built on.

function buildEmbedImage(crs, roiGeom, scale) {
  // ImageCollection.mean() has no well-defined native projection for a
  // multi-image reduction - EE picks some default (coarse) grid to align
  // the images before combining them, and the reduction itself is computed
  // at that grid. Reprojecting only the aggregate result afterward can't
  // recover fine-scale detail already averaged away at reduction time
  // (confirmed empirically: aggregate-only reproject gave near-zero
  // point-to-point variation at 1km separation). The fix that actually
  // matters is clipping each source image to roiGeom before reducing - a
  // per-image .reproject() on top of that gives the same values but is far
  // more expensive (confirmed: pushed a single scene's export from ~1min to
  // 50+min and climbing, and even blew EE's interactive memory limit for
  // sparse point sampling), so it's skipped; reproject the aggregate once.
  // filterDate selects the same years as calendarRange(..., 'year') but
  // through the collection's time index instead of a per-image scan
  var col = ee.ImageCollection('GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL')
    .filterDate(ee.Date.fromYMD(EMBED_YEAR_START, 1, 1), ee.Date.fromYMD(EMBED_YEAR_END + 1, 1, 1))
    .filterBounds(roiGeom)
    .select(EMBED_BANDS)
    .map(function(img) {
      return img.clip(roiGeom).resample('bilinear');
    });
  return col.mean().reproject({crs: crs, scale: scale});
}

// The one ERA5-Land hour used for a date (00 UTC). The predictor, the
// volume-adjustment reference and the glacier mask all read this same image.
function eraHourly(dateStr) {
  var d = ee.Date(dateStr);
  return ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY')
    .select('snow_depth')
    .filter(ee.Filter.date(d, d.advance(1, 'day')))
    .first();
}

// ERA5-Land is a 0.1 deg field (~11 km). `bilinear` interpolates between
// neighboring CELL CENTERS, which is why a single cell shows a smooth
// gradient rather than one flat value - correct behavior, and what the model
// was trained on: every training point sampled a bilinear ERA5 value at 10 m.
// `nearest` instead reads ERA5's own cell values as flat blocks. It is the
// default in ONE-CELL mode, where the area is a single ERA5 pixel and a
// gradient across it is misleading - it shows what ERA5 actually resolves
// rather than a smoothness the reanalysis does not have. A drawn rectangle
// spans several cells, where interpolation is the trained behavior and
// stays the default, as it does in the downloader. Know what it costs. Measured
// over one cell at 10 m, nearest saves 0.3 s of a 1.3 s read at Davos and
// 0.6 s of 1.9 s at Tuolumne (a small part of a 5-20 s run) and moves the
// ERA5 value by up to 0.09 m (Davos) and 0.23 m (Tuolumne) - 5-10% of the
// cell's depth, carried straight into the prediction because depth =
// classify(rf) x era. It is off-model: the classifier was fitted against
// bilinear ERA5, and every validation number in the header came from it.
// Expect hard steps at cell edges, and untick the box to reproduce those
// numbers. The validation work and the rest of the pipeline stay bilinear.
function buildEraImage(dateStr, crs, scale, nearest) {
  var img = eraHourly(dateStr).rename('era');
  if (!nearest) {
    img = img.resample('bilinear');
  }
  return img.reproject({crs: crs, scale: scale}).max(0);
}

function maskS2Clouds(img) {
  var scl = img.select('SCL');
  var bad = ee.Image(0);
  S2_SCL_MASK_CLASSES.forEach(function(c) { bad = bad.add(scl.eq(c)); });
  var goodMask = bad.eq(0);
  return img.updateMask(goodMask);
}

// UTM EPSG codes carry the hemisphere: 326xx north, 327xx south. The CRS is
// already derived from the drawn ROI's center, so the window costs nothing
// extra to pick. ee.Filter.calendarRange wraps when start > end, so (10, 2)
// selects Oct, Nov, Dec, Jan and Feb.
function scfMonthsForCrs(crs) {
  var code = parseInt(String(crs).replace('EPSG:', ''), 10);
  var south = code >= 32700 && code < 32800;
  return south ? [S2_SCF_MONTH_START_SH, S2_SCF_MONTH_END_SH]
               : [S2_SCF_MONTH_START, S2_SCF_MONTH_END];
}

function buildS2ScfImage(roiGeom, crs, scale) {
  var m = scfMonthsForCrs(crs);
  // Speed: the date and bounds filters use the collection's indexes, so they
  // go first; the year range is the same as calendarRange(..., 'year'). Only
  // the three bands the SCF needs are carried into the per-image clip,
  // resample and mask, instead of all ~25 S2 SR bands.
  var col = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
    .filterDate(ee.Date.fromYMD(S2_SCF_YEAR_START, 1, 1), ee.Date.fromYMD(S2_SCF_YEAR_END + 1, 1, 1))
    .filterBounds(roiGeom)
    .filter(ee.Filter.calendarRange(m[0], m[1], 'month'))
    .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', S2_MAX_CLOUDY_PIXEL_PERCENT))
    .select(['B3', 'B11', 'SCL']);

  // same multi-image-reduction issue as buildEmbedImage - clipping each
  // source image before reducing is what fixes the flat/homogeneous output;
  // a per-image .reproject() on top gives the same values but is far more
  // expensive (confirmed: blew EE's interactive memory limit for sparse
  // point sampling over a realistically-sized SCF collection), so it's
  // skipped here - reproject the aggregate once instead.
  var spCol;
  if (scale <= 20) {
    // the validated path: per-pixel cloud mask, NDSI > 0 at the output grid
    spCol = col.map(maskS2Clouds).map(function(img) {
      img = img.clip(roiGeom).resample('bilinear');
      var ndsi = img.normalizedDifference(['B3', 'B11']).rename('NDSI');
      return ndsi.gt(0).rename('SP');
    });
  } else {
    // Coarser than S2's 20 m: aggregate from 20 m instead of reading the
    // coarse pyramid levels. Earth Engine builds those levels by AVERAGING
    // every band, SCL included, so a 100 m request would test averaged class
    // codes - a snow (11) / vegetation (4) mix reads as 8, "cloud" - and the
    // cloud mask would be close to random. Here each output pixel gets the
    // fraction of its clear 20 m pixels with NDSI > 0, and is left out of
    // that scene if fewer than half of them are clear: the same "share of
    // clear observations that are snow" as the 10 m path.
    spCol = col.map(function(img) {
      img = img.clip(roiGeom);
      var scl = img.select('SCL');
      var clear = scl.neq(S2_SCL_MASK_CLASSES[0]);
      S2_SCL_MASK_CLASSES.slice(1).forEach(function(c) { clear = clear.and(scl.neq(c)); });
      var snow = img.normalizedDifference(['B3', 'B11']).gt(0).and(clear);
      var agg = ee.Image.cat([clear, snow]).toFloat()
        .setDefaultProjection(scl.projection())   // aggregate from 20 m
        .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 64});
      var clearFrac = agg.select(0);
      return agg.select(1).divide(clearFrac).updateMask(clearFrac.gte(0.5)).rename('SP');
    });
  }

  return spCol.mean().rename('scf').reproject({crs: crs, scale: scale});
}

// Returns the components as well as the stack. The map's input layers and the
// inspector read the components directly, never stack.select(...): a band
// selected from a stack that also holds the SCF is not guaranteed to be
// computed without it, and the ERA5 and embedding layers must not wait on
// hundreds of Sentinel-2 scenes. In the Fast model no SCF image is built at
// all, so nothing in that path can wait on Sentinel-2.
function buildPredictors(roiGeom, dateStr, crs, includeScf, scale, eraNearest) {
  var embed = buildEmbedImage(crs, roiGeom, scale).clip(roiGeom);
  var era = buildEraImage(dateStr, crs, scale, eraNearest).clip(roiGeom);
  var stack = embed.addBands(era);
  var scf = null;
  if (includeScf) {
    // the expensive part - only computed for the "full" model, never for
    // "fast" (embed+era only), which is the whole point of that option.
    scf = buildS2ScfImage(roiGeom, crs, scale).clip(roiGeom);
    stack = stack.addBands(scf);
  }
  return {stack: stack, embed: embed, era: era, scf: scf};
}

function utmEpsgForLonLat(lon, lat) {
  var zone = Math.floor((lon + 180) / 6) + 1;
  var base = lat >= 0 ? 32600 : 32700;
  return 'EPSG:' + (base + zone);
}

/////////////////////////////////////////////
////////// output masks /////////////////////
/////////////////////////////////////////////
// Applied to the prediction AFTER the model runs; the model's inputs are
// untouched. Both sources are global, so the masks behave the same anywhere a
// rectangle is drawn. Masked pixels are no-data on the map and in the export.
// Mirrors pipeline/09_predict_polygon.py.
//
// 1. ERA5-Land glacier cells. ERA5-Land fixes snow on glacier-classed cells
//    at 10 m of water equivalent, i.e. a constant 33.33 m "snow depth" -
//    ten times the deepest ERA5 value in the v2 training set (3.23 m), so
//    the prediction there (ratio x 33 m) is meaningless. buildEraImage's
//    bilinear resample also spreads that value into every 10 m pixel whose
//    bilinear support includes a glacier cell. Resampling a 0/1 glacier
//    indicator the same way and keeping > 0 flags exactly those pixels; a
//    focalMax buffer would over-mask by half a cell on every side. (Southern
//    Alps NZ, 2004-08-15: 539 km2 flagged.) This masks ERA5's glacier cells,
//    not real glaciers - RGI ice outside them is predicted as usual.
function glacierHalo(dateStr, crs, scale, nearest) {
  var h = eraHourly(dateStr);
  var ind = h.gte(30).unmask(0).toFloat().setDefaultProjection(h.projection());
  // the mask has to be built the same way the ERA5 predictor is: with
  // bilinear it must cover every pixel the interpolation reaches, with
  // nearest only the glacier cells themselves
  if (!nearest) {
    ind = ind.resample('bilinear');
  }
  return ind.reproject({crs: crs, scale: scale}).gt(0).rename('glacier_halo');
}

// 2. Open water. Water has a high NDSI, so the Sentinel-2 SCF climatology
//    reads lakes and wide rivers as near-permanent snow and the model
//    predicts deep snow on them. JRC Global Surface Water v1.4, pixels
//    that are water in >= 50% of Landsat observations (30 m). Coverage ends
//    near 80 N and excludes Antarctica; unmask(0) leaves those areas
//    unmasked rather than blank. Frozen lakes can hold real snow in winter -
//    they are masked anyway, because the SCF input there is not snow signal.
function openWater() {
  return ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence')
    .unmask(0).gte(50).rename('water');
}

// 3. Optional: glacier ice from GLIMS (the "current" outline of each
//    glacier). Mask 1 only masks ERA5-Land's own glacier cells, which are far
//    coarser than the ice - ERA5 flags none at Hardangerjokulen - so mapped
//    glaciers elsewhere are predicted like any other ground. Off by default
//    because no validation number used it. `glac_bound` is the outer outline
//    (`debris_cov` parts lie inside it); `intrnl_rock` nunataks are painted
//    back to 0 where a region has them. Checked 2026-09-25 over Aletsch:
//    582 outlines, 462 glac_bound and 120 debris_cov.
function glimsGlaciers(region, crs, scale) {
  var fc = ee.FeatureCollection('GLIMS/current').filterBounds(region);
  return ee.Image(0).byte()
    .paint(fc.filter(ee.Filter.eq('line_type', 'glac_bound')), 1)
    .paint(fc.filter(ee.Filter.eq('line_type', 'intrnl_rock')), 0)
    .reproject({crs: crs, scale: scale})
    .rename('glims_glacier');
}

/////////////////////////////////////////////
////////// volume adjustment ////////////////
/////////////////////////////////////////////
// One fixed multiplicative factor for the whole scene: the model's mean
// predicted depth is rescaled so it matches ERA5-Land's mean depth over the
// same footprint. Because a single positive scalar is applied uniformly,
// Pearson r against lidar is mathematically unchanged - only the bias moves,
// while ubRMSE is NOT simply scaled with it - ubRMSE is sqrt(var(pred) +
// var(obs) - 2cov), so rescaling the prediction moves it toward, or past, the
// truth's own spread (over the 2009 Hardangervidda strips a factor of 0.576
// took ubRMSE from 0.95 m to 0.90 m, not to 0.55 m). The spatial pattern you
// see is identical with the box ticked or unticked; only the magnitude changes.
//
// The means are taken over the WHOLE ERA5 cells containing the drawn
// rectangle, not the rectangle itself. That matters whenever the rectangle is
// smaller than an ERA5 pixel (~11 km): a small rectangle is generally not
// representative of the cell ERA5 is describing - typically it is the higher,
// snowier part of it - so dividing the cell-wide ERA5 value by a
// rectangle-only model mean charges that mismatch to the model as if it were
// model error. Measured at Mores Creek Summit (66 km2 inside an ~89 km2 cell),
// whole-cell cut bias 61% and 52% on the two deep-snow dates where the
// rectangle-only variant managed 38% and 31%.
//
// Validated against lidar with this correction applied (v2, whole-cell):
//   East River CO   mean |bias| 0.301 -> 0.192 m
//   Mores Creek ID  mean |bias| 0.323 -> 0.181 m
//   Dischma CH / Hardangervidda: raw over-prediction of +0.15..+0.75 m
//                   reduced to within +/-0.24 m on 5 of 6 dates.
//
// COST: the model's mean has to be sampled over every 10 m pixel of the whole
// cells, on top of drawing the map. One predictor stack serves both - built
// over the whole cells, drawn clipped to the area - so nothing is computed
// twice in the request graph. In the default one-cell mode the area IS the
// cell, so the factor covers exactly the ground on the map; with a small
// drawn rectangle it still covers the full cells around it. Opt-in for that
// reason.
//
// Known limitation: the factor can only ever pull the model to ERA5's own
// mean, so where ERA5 is itself wrong the correction inherits that error. At
// East River 2019-04-07 ERA5 read 1.28 m against ~1.80 m of lidar truth, and
// the adjustment made bias slightly worse. It is not a substitute for truth.
//
// Open water is always left out of the factor (see volumeFactor's `exclude`).
// Set this false to reproduce the published factors, which included it.
// Measured 2026-09-25 over a 26% water cell at Hardangervidda: 0.614 with
// water in, 0.701 with it out.
var VOLUME_EXCLUDE_WATER = true;

function era5CellRect(ringCoords) {
  // Snap the drawn rectangle outward to whole ERA5-Land cells. ERA5 cells are
  // centered on 0.1-deg multiples, so their edges sit on the +/-0.05 lines.
  var CELL = 0.1;
  var lons = ringCoords.map(function(c) { return c[0]; });
  var lats = ringCoords.map(function(c) { return c[1]; });
  var i0 = Math.round(Math.min.apply(null, lons) / CELL);
  var i1 = Math.round(Math.max.apply(null, lons) / CELL);
  var j0 = Math.round(Math.min.apply(null, lats) / CELL);
  var j1 = Math.round(Math.max.apply(null, lats) / CELL);
  return ee.Geometry.Rectangle(
    [(i0 - 0.5) * CELL, (j0 - 0.5) * CELL, (i1 + 0.5) * CELL, (j1 + 0.5) * CELL],
    null, false);
}

function buildEraNative(dateStr) {
  // No resample/reproject: the reference must be ERA5's own cell value, not a
  // bilinearly smoothed version of it.
  return eraHourly(dateStr)
    .rename('eranat')
    .max(0);
}

// cellPred: the unmasked prediction over (at least) cellRegion, from the same
// stack the map is drawn from. exclude: 1 where a pixel stays out of both
// means.
//   - ERA5 glacier cells, always: one 33.33 m cell (see output masks) would
//     otherwise dominate the factor. None of the 101 validation factor
//     samples contains a glacier cell (deepest ERA5 3.79 m), so this changes
//     no validated number.
//   - open water, whenever the adjustment is on. The checkbox that used to
//     choose this is gone: it asked a question whose answer never changed,
//     and it only ever appeared alongside an adjustment that wants it. The
//     SCF reads water as snow, so lakes carry deep predicted snow that pushes
//     the model mean up and the factor down, and the map then shows none of
//     that water - with it left out, the factor matches ERA5 over exactly the
//     ground the map shows. Note what it is NOT: the published factors
//     INCLUDED lakes (pipeline/10_volume_adjust.py), so this is a
//     deliberate departure from them, and VOLUME_EXCLUDE_WATER = false
//     reproduces those numbers.
//     Measured 2026-09-25, Hardangervidda cell 7.7 E 60.2 N (26% water),
//     2024-04-01, Full lite model at 20 m: mean prediction 4.33 m on water
//     against 2.80 m on land, factor 0.614 with water in and 0.701 with it
//     out (+14%). With the Fast model (no SCF) the same leave-out moved a 3%
//     water cell only 0.987 -> 0.989 - it is the SCF that makes lakes snowy.
//   - GLIMS glaciers, whenever that mask is on, for the same reason.
function volumeFactor(cellPred, cellRegion, dateStr, scale, exclude) {
  var samp = cellPred.rename('rfsd').updateMask(exclude.not())
    .addBands(buildEraNative(dateStr))
    .sample({region: cellRegion, scale: scale, numPixels: 6000,
             seed: 2, tileScale: 4});
  var meanRF = ee.Number(samp.reduceColumns({reducer: ee.Reducer.mean(), selectors: ['rfsd']}).get('mean'));
  var meanERA = ee.Number(samp.reduceColumns({reducer: ee.Reducer.mean(), selectors: ['eranat']}).get('mean'));
  // guard against an all-glacier region, divide-by-tiny, and clamp - same
  // bounds as the validated Python implementation
  var f = ee.Number(ee.Algorithms.If(samp.size().gt(0),
    ee.Algorithms.If(meanRF.gt(0.01), meanERA.divide(meanRF), 1), 1));
  return f.max(0.1).min(10.0);
}

// The one ERA5-Land cell containing a point. Cells are centered on multiples
// of 0.1 deg (native transform [0.1, 0, -360.05, 0, -0.1, 90.05]), so the
// edges sit on the +/-0.05 lines. Returned with its ring so the caller never
// has to re-snap edges that sit exactly on a rounding boundary.
function era5CellAt(lon, lat) {
  var CELL = 0.1;
  var cx = Math.round(lon / CELL) * CELL, cy = Math.round(lat / CELL) * CELL;
  var w = cx - CELL / 2, e = cx + CELL / 2, s = cy - CELL / 2, n = cy + CELL / 2;
  return {
    geom: ee.Geometry.Rectangle([w, s, e, n], null, false),
    ring: [[w, s], [e, s], [e, n], [w, n], [w, s]],
    center: [cx, cy]
  };
}

/////////////////////////////////////////////
////////// ERA5 no-snow check ///////////////
/////////////////////////////////////////////
// Deepest ERA5-Land depth over `region` on the model's hour, read at ERA5's
// own cells; then, only if that is under ERA_SEARCH_MIN_M, the most recent
// earlier date that reached ERA_SEARCH_MIN_M. The look-back is one reduceRegion over the
// year of 00 UTC images stacked into bands (toBands): mapping a reduceRegion
// over the collection and sorting it ran out of memory in testing, while this
// takes 6-8 s. Calls back with one of
//   {kind: 'snow'}                      nothing to report
//   {kind: 'missing', latest: 'Y-M-D'}  no ERA5-Land image for the date yet
//   {kind: 'nodata'}                    no land cell here (sea)
//   {kind: 'none', days: N, dayMax: m}  nothing deep enough in the window
//   {kind: 'last', date: 'Y-M-D', depth: m, dayMax: m}
function checkEraSnow(dateStr, region, callback) {
  var d = ee.Date(dateStr);
  var col = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth');
  var day = col.filter(ee.Filter.date(d, d.advance(1, 'day')));
  var reduceOpts = {reducer: ee.Reducer.max(), geometry: region,
                    crs: ERA5_CRS, crsTransform: ERA5_TRANSFORM, maxPixels: 1e8};
  ee.Dictionary({
    n: day.size(),
    max: ee.Algorithms.If(day.size().gt(0),
      ee.Image(day.first()).reduceRegion(reduceOpts).get('snow_depth'), null)
  }).evaluate(function(r, err) {
    if (err || !r) return;               // the prediction reports its own errors
    if (r.n === 0) {
      // ERA5-Land runs a few days behind real time
      var now = ee.Date(Date.now());
      ee.Date(col.filter(ee.Filter.date(now.advance(-60, 'day'), now))
        .aggregate_max('system:time_start')).format('YYYY-MM-dd')
        .evaluate(function(latest) { callback({kind: 'missing', latest: latest}); });
      return;
    }
    if (r.max === null || r.max === undefined) return callback({kind: 'nodata'});
    if (r.max >= ERA_SEARCH_MIN_M) return callback({kind: 'snow'});
    col.filter(ee.Filter.date(d.advance(-ERA_SEARCH_DAYS, 'day'), d))
      .filter(ee.Filter.calendarRange(0, 0, 'hour'))
      .toBands().reduceRegion(reduceOpts)
      .evaluate(function(vals, err2) {
        if (err2 || !vals) return;
        // band names are '<YYYYMMDD>T00_snow_depth'; they sort by date
        var hits = Object.keys(vals).filter(function(k) {
          return vals[k] !== null && vals[k] >= ERA_SEARCH_MIN_M;
        }).sort();
        if (hits.length === 0) {
          return callback({kind: 'none', days: ERA_SEARCH_DAYS, dayMax: r.max});
        }
        var k = hits[hits.length - 1];
        callback({kind: 'last', depth: vals[k], dayMax: r.max,
                  date: k.slice(0, 4) + '-' + k.slice(4, 6) + '-' + k.slice(6, 8)});
      });
  });
}


///////////////////////
////////// view ///////
///////////////////////
// Zoom so the prediction fills as much of the map as possible. centerObject
// fits the WHOLE area, which leaves wide empty margins whenever the area's
// shape differs from the map's (an ERA5 cell is tall and narrow away from the
// equator; the map is wide). Instead: step in from the fitting zoom while at
// least MIN_AREA_IN_VIEW of the area stays on screen. Map zoom is whole
// levels, each 2x, so this is the closest whole-level compromise.
var MIN_AREA_IN_VIEW = 0.7;

function mercY(lat) {
  var r = lat * Math.PI / 180;
  return Math.log(Math.tan(Math.PI / 4 + r / 2));
}

function zoomToArea(ring, geom) {
  var lons = ring.map(function(c) { return c[0]; });
  var lats = ring.map(function(c) { return c[1]; });
  var w = Math.min.apply(null, lons), e = Math.max.apply(null, lons);
  var s = Math.min.apply(null, lats), n = Math.max.apply(null, lats);
  var b = Map.getBounds();   // [west, south, east, north] of the current view
  var z0 = Map.getZoom();
  var spanLon = b[2] - b[0];
  if (!(spanLon > 0 && spanLon < 360) || z0 === null || z0 === undefined) {
    Map.centerObject(geom);  // view wraps the globe: no usable pixel size
    return;
  }
  // map size in pixels (Web Mercator, 256 px tiles), and the area's size in
  // pixels at zoom 0
  var vw = spanLon / 360 * 256 * Math.pow(2, z0);
  var vh = (mercY(b[3]) - mercY(b[1])) / (2 * Math.PI) * 256 * Math.pow(2, z0);
  var aw = (e - w) / 360 * 256;
  var ah = (mercY(n) - mercY(s)) / (2 * Math.PI) * 256;
  var z = Math.floor(Math.log(Math.min(vw / aw, vh / ah)) / Math.LN2);
  while (z < 18) {
    var k = Math.pow(2, z + 1);
    var inView = Math.min(1, vw / (aw * k)) * Math.min(1, vh / (ah * k));
    if (inView < MIN_AREA_IN_VIEW) break;
    z += 1;
  }
  Map.setCenter((w + e) / 2, (s + n) / 2, z);
}

///////////////////////
////////// UI /////////
///////////////////////
Map.setOptions('satellite');
Map.setCenter(-119.4, 37.9, 2.5);   // world view

var drawingTools = Map.drawingTools();
drawingTools.setShown(true);
drawingTools.setDrawModes(['rectangle']);
// Clear geometry layers left over from an earlier run - the Code Editor keeps
// drawn shapes between runs. Each layer has to be REMOVED: setEeObject(null)
// leaves it in the list, so the old loop never shrank the list and threw.
while (drawingTools.layers().length() > 0) {
  drawingTools.layers().remove(drawingTools.layers().get(0));
}
var dummyLayer = drawingTools.addLayer([]);
dummyLayer.setShown(false);

// EVERY EXPLANATION IN THIS SIDEBAR IS COLLAPSED. The panel has to fit one
// screen without a scrollbar, and the notes are longer than the controls they
// describe, so each one hides behind a disclosure and the body keeps only what
// a visitor needs to act. The Earth Engine UI has no accordion widget, so one
// is made from the two things it does have: a button, and a panel whose
// `shown` style the button flips. Nothing is deleted - open the note and the
// full text is still there - and README_URL (top of file) is where a longer
// write-up goes once there is one to link.
var NOTE_STYLE = {fontSize: '11px', color: 'gray', margin: '0px 8px 4px 8px'};
var LABEL_STYLE = {fontWeight: 'bold', fontSize: '12px', margin: '6px 8px 0px 8px'};
var INFO_STYLE = {fontSize: '11px', padding: '0px 2px',
                  margin: '0px 8px 2px 8px', color: '#1b6ca8'};

// Hide `note` and return the button that shows it. The caller puts the button
// above the note in its panel; the note's own `shown` style is the only state
// there is, so there is nothing to keep in sync.
function infoToggle(note, what) {
  note.style().set('shown', false);
  var shut = '\u25b8 ' + (what || 'more info');
  var btn = ui.Button({label: shut, style: INFO_STYLE});
  btn.onClick(function() {
    var showing = !note.style().get('shown');
    note.style().set('shown', showing);
    btn.setLabel(showing ? '\u25be less' : shut);
  });
  return btn;
}

// Area. Default is ONE ERA5-Land cell (0.1 deg, ~11 x 11 km at the equator,
// narrower east-west toward the poles), picked with a single click: the
// smallest area the model's ERA5 input actually resolves, so it bounds the
// compute, and with Volume Adjustment on the factor comes from exactly the
// ground on the map. Draw a rectangle for anything else.
var areaSelect = ui.Select({
  items: [
    {label: 'One ERA5-Land cell (click the map)', value: 'cell'},
    {label: 'Draw a rectangle', value: 'rect'}
  ],
  value: 'cell',
  onChange: applyAreaMode,
  style: {width: '260px'}
});
var areaNote = ui.Label(
  'One cell is the smallest area ERA5-Land resolves, so it bounds the ' +
  'computation, and it reads ERA5 at its own native cells - a bilinear ' +
  'gradient across ground the reanalysis describes with one number is a ' +
  'smoothness it does not have. A drawn rectangle spans several cells, where ' +
  'interpolation is what the model was trained on and every validation ' +
  'number used. Either one runs as soon as it is chosen.',
  NOTE_STYLE
);
var areaInfo = infoToggle(areaNote);
var cell = null;        // era5CellAt() result for the picked cell
var rectGeom = null;    // the last rectangle drawn (the drawing itself is removed)
var areaLayer = null;   // outline of the picked cell or drawn rectangle

// DATE. Picked, not typed: a year, a month and a day, so there is no format
// to get wrong and no date that cannot be reached, and the day list is rebuilt
// for its month so February is never offered a 30th. The list runs from
// ERA5-Land's own first year to today - the reanalysis itself lands about a
// week behind, and a date it has not reached yet is caught by checkEraSnow,
// which offers the latest it has.
var DATE_YEAR_MIN = 1950;        // ERA5-Land's record begins here
var DEFAULT_DATE = '2024-04-01';
var MONTH_ITEMS = [
  {label: 'Jan', value: '01'}, {label: 'Feb', value: '02'},
  {label: 'Mar', value: '03'}, {label: 'Apr', value: '04'},
  {label: 'May', value: '05'}, {label: 'Jun', value: '06'},
  {label: 'Jul', value: '07'}, {label: 'Aug', value: '08'},
  {label: 'Sep', value: '09'}, {label: 'Oct', value: '10'},
  {label: 'Nov', value: '11'}, {label: 'Dec', value: '12'}
];

function pad2(n) { return (n < 10 ? '0' : '') + n; }
// Day 0 of the NEXT month, which Date rolls back to the last day of this one -
// so leap years need no rule of their own.
function daysInMonth(year, month) {
  return new Date(Date.UTC(parseInt(year, 10), parseInt(month, 10), 0)).getUTCDate();
}
function dayItemsFor(year, month) {
  var items = [], n = daysInMonth(year, month);
  for (var d = 1; d <= n; d++) items.push(pad2(d));
  return items;
}

var TODAY = new Date();
var TODAY_STR = TODAY.getUTCFullYear() + '-' + pad2(TODAY.getUTCMonth() + 1) +
                '-' + pad2(TODAY.getUTCDate());
var YEAR_ITEMS = [];   // newest first: the useful end of a 77-year list
for (var yy = TODAY.getUTCFullYear(); yy >= DATE_YEAR_MIN; yy--) {
  YEAR_ITEMS.push(String(yy));
}

// Rebuilding the day list calls setValue, and a programmatic setValue fires
// onChange; this is the guard that stops one pick re-entering the handler.
var dateMuted = false;

var yearSelect = ui.Select({
  items: YEAR_ITEMS, value: DEFAULT_DATE.slice(0, 4), onChange: onDateChange,
  style: {width: '84px', margin: '4px 2px 4px 8px'}
});
var monthSelect = ui.Select({
  items: MONTH_ITEMS, value: DEFAULT_DATE.slice(5, 7), onChange: onDateChange,
  style: {width: '74px', margin: '4px 2px'}
});
var daySelect = ui.Select({
  items: dayItemsFor(DEFAULT_DATE.slice(0, 4), DEFAULT_DATE.slice(5, 7)),
  value: DEFAULT_DATE.slice(8, 10), onChange: onDateChange,
  style: {width: '66px', margin: '4px 2px'}
});
var dateRow = ui.Panel({
  widgets: [yearSelect, monthSelect, daySelect],
  layout: ui.Panel.Layout.flow('horizontal'),
  style: {margin: '0px', padding: '0px'}
});

function currentDate() {
  return yearSelect.getValue() + '-' + monthSelect.getValue() + '-' +
         daySelect.getValue();
}

// Fit the day list to the month, keeping the chosen day where the new month
// still has one (31 Jan -> Feb lands on the 28th or 29th, not on nothing).
function refreshDays() {
  var items = dayItemsFor(yearSelect.getValue(), monthSelect.getValue());
  if (items.length === daySelect.items().length()) return;
  var want = daySelect.getValue();
  daySelect.items().reset(items);
  daySelect.setValue(
    want && items.indexOf(want) >= 0 ? want : items[items.length - 1], false);
}

function onDateChange() {
  if (dateMuted) return;
  dateMuted = true;
  refreshDays();
  dateMuted = false;
  updateGlobalEra();
}

// Set all three selects at once, for the ERA5 hint's "Run on <date>" button
function setDate(dateStr) {
  dateMuted = true;
  yearSelect.setValue(dateStr.slice(0, 4), false);
  monthSelect.setValue(dateStr.slice(5, 7), false);
  refreshDays();
  daySelect.setValue(dateStr.slice(8, 10), false);
  dateMuted = false;
  updateGlobalEra();
}

var dateRangeNote = ui.Label(
  'Any day from ' + DATE_YEAR_MIN + ' to ' + TODAY_STR + '. ERA5-Land lands ' +
  'about a week behind; if the date is ahead of it the app offers its latest.',
  NOTE_STYLE
);
var dateNote = ui.Label(
  'Only the date\'s ERA5-Land depth follows the date. The pattern it is ' +
  'downscaled with does not: the embedding axes are a ' + EMBED_YEAR_START +
  '-' + EMBED_YEAR_END + ' mean, the snow-cover frequency a ' +
  S2_SCF_YEAR_START + '-' + S2_SCF_YEAR_END + ' melt-season composite, and ' +
  'the lidar the forest learned from spans 2008-2026. So a 1950 date still ' +
  'runs, and runs honestly on that day\'s reanalysis - but it borrows a ' +
  'pattern no observation of its own year informs, and the further it sits ' +
  'from that era the more of a loan it is. The global ERA5-Land layer under ' +
  'the map follows this date too.',
  NOTE_STYLE
);
var dateInfo = infoToggle(dateNote, 'what the date does, and does not, change');

// ERA5-Land for the whole globe on the chosen date, to find snow before
// picking a cell. ALWAYS BUILT: it is the field every prediction is scaled
// from and the cheapest way to see where there is any snow to downscale, so
// the checkbox that used to turn it off is gone - it is a map layer, and the
// Layers control on the map is where a map layer is turned off. Rebuilding it
// for a new date carries the old layer's visibility across, so switching the
// date does not undo that.
// One native 0.1 deg image, so it costs a tile read per map tile whatever the
// zoom - no model, no Sentinel-2. Cells under ERA_SNOW_MIN_M are transparent
// so the basemap shows where there is none; glacier and ice-sheet cells
// (ERA_GLACIER_M) are flat gray, because the prediction is masked there -
// they are not worth picking. Always on the fixed 0-DEPTH_MAX_DEFAULT scale,
// whatever the color-scale setting does to a run. It is the only ERA5 layer:
// it sits under the prediction, so turning the prediction off shows the field
// it was downscaled from, and it survives new runs.
var ICE_GRAY = '9e9e9e';
var globalEraLayer = null;

function updateGlobalEra() {
  var wasShown = globalEraLayer ? globalEraLayer.getShown() : true;
  if (globalEraLayer) {
    Map.layers().remove(globalEraLayer);
    globalEraLayer = null;
  }
  var dateStr = currentDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
  var e = buildEraNative(dateStr);
  var ice = e.gte(ERA_GLACIER_M);
  var snow = e.updateMask(e.gte(ERA_SNOW_MIN_M).and(ice.not()))
    .visualize(depthVisParams(DEPTH_MAX_DEFAULT));
  var img = snow.blend(ice.selfMask().visualize({palette: [ICE_GRAY]}));
  globalEraLayer = ui.Map.Layer(img, {}, 'ERA5-Land snow depth (' + dateStr + '; gray = ice)',
    wasShown, 0.8);
  Map.layers().insert(0, globalEraLayer);   // bottom, under any prediction
}

// ONE FOREST, TWO INPUT SETS. There is no Forest dropdown - the app serves
// the 30-tree nineteen-basin build and nothing else - but Full and Fast are a
// real choice with a real trade-off, so that one stays.
var modelSelect = ui.Select({
  items: [
    {label: 'Full (embed + ERA5 + SCF)', value: 'full'},
    {label: 'Fast (embed + ERA5 only, no Sentinel-2)', value: 'fast'}
  ],
  value: 'full',
  style: {width: '260px'}
});
var modelNote = ui.Label(
  'One 30-tree forest trained on 19 lidar basins, from Arctic tundra to the ' +
  'maritime Sierra, serves both: they differ by one input and nothing else. ' +
  'Fast drops the Sentinel-2 snow-cover frequency - the second-most-important ' +
  'predictor after ERA5-Land, worth 0.07 of out-of-bag R2 - and in exchange ' +
  'skips the Sentinel-2 composite, which is the single most expensive part of ' +
  'the computation. Quicker, and measurably less accurate.',
  NOTE_STYLE
);
var modelInfo = infoToggle(modelNote);

// Color scale and volume adjustment share one box because they share one
// computation: both need a pass over the finished prediction before the map
// can be drawn, so both go to the server in ONE request (predictFor) and the
// map waits for it once, not twice. The results come back as plain numbers
// and are baked into the layers as constants, so the map tiles never
// recompute the volume factor's sample.
var autoScaleCheckbox = ui.Checkbox({
  label: 'Color scale: 95th percentile of this run',
  value: false
});
var volumeCheckbox = ui.Checkbox({
  label: 'Volume adjustment (match ERA5-Land mean)',
  value: false
});
var adjustNote = ui.Label(
  'Color scale off: a fixed 0-' + DEPTH_MAX_DEFAULT + ' m scale, so runs ' +
  'compare; on: this run\'s 95th percentile, which is worth having wherever ' +
  'the whole scene would otherwise be one flat color. Volume adjustment ' +
  'rescales depth to match ERA5-Land\'s mean over the whole ERA5 cell(s) ' +
  'around the area - magnitude only; one positive scalar over every pixel ' +
  'leaves the pattern and Pearson r exactly as they were. Open water is left ' +
  'out of that factor, so it matches ERA5 over exactly the ground the map ' +
  'shows; the published factors included it (VOLUME_EXCLUDE_WATER). Both ' +
  'settings need a pass over the finished prediction, so the map waits once ' +
  'before it draws.',
  NOTE_STYLE
);
var adjustInfo = infoToggle(adjustNote);
var adjustBox = ui.Panel({
  widgets: [
    ui.Label('Color scale & volume adjustment',
             {fontWeight: 'bold', fontSize: '12px', margin: '0px 0px 4px 0px'}),
    autoScaleCheckbox,
    volumeCheckbox,
    adjustInfo,
    adjustNote
  ],
  style: {border: '1px solid #bbbbbb', padding: '6px', margin: '6px 8px'}
});

var glimsCheckbox = ui.Checkbox({
  label: 'Mask glaciers (GLIMS outlines)',
  value: false
});
var glimsNote = ui.Label(
  'ERA5-Land glacier cells and open water are always masked. ERA5\'s ' +
  'glacier cells are far coarser than the ice, so mapped glaciers are ' +
  'otherwise predicted like any other ground; tick to mask them too (and ' +
  'leave them out of the volume factor). Off by default - no validation ' +
  'number used it.',
  NOTE_STYLE
);
var glimsInfo = infoToggle(glimsNote);

// ERA5 RESAMPLING IS NO LONGER A CONTROL - it follows the area mode, which is
// what the checkbox defaulted to anyway and what it was almost never worth
// overriding. One ERA5-Land cell reads ERA5 at its NATIVE cells (no
// interpolation): the area is a single ERA5 pixel, and a bilinear gradient
// across ground the reanalysis describes with one number is a smoothness it
// does not have. A drawn rectangle spans several cells, so it keeps the
// bilinear interpolation the model was trained on and every validation number
// used. The two differ by up to 5-10% of the ERA5 depth, which carries
// straight into the predicted depth (depth = classify(rf) x era). To force one
// or the other, set this in applyAreaMode rather than at the call site - it is
// read once per run, in runPrediction.
var eraNearest = true;        // one-cell mode is the default area mode


// Inspector. Picking a cell, drawing and inspecting all want map clicks, so
// turning the inspector on stops the area tools (the cell or rectangle
// already chosen survives) and turning it off puts the chosen tool back.
var inspectorCheckbox = ui.Checkbox({
  label: 'Inspector (click the map to query)',
  value: false,
  onChange: onInspectorToggle
});
var inspectPanel = ui.Panel({
  style: {shown: false, padding: '4px', margin: '2px 0 0 0'}
});

var statusLabel = ui.Label('', {color: 'gray', fontSize: '11px',
                              margin: '4px 8px'});
// Filled by the ERA5 no-snow check (checkEraSnow): a warning, and a button to
// re-run on the last date ERA5 had snow
var eraHintPanel = ui.Panel({style: {shown: false, padding: '0px', margin: '0px'}});

// Picking a cell or finishing a rectangle runs the prediction by itself, so
// this is the one control to find after changing a setting - wide, large and
// centered for that reason. `stretch: horizontal` fills the sidebar and a GEE button centers
// its own label, so the panel around it only has to stop the button sitting
// flush against the sidebar's edges.
var runButton = ui.Button({
  label: 'Re-run with current settings',
  onClick: function() { runPrediction(); },
  style: {stretch: 'horizontal', fontSize: '15px', fontWeight: 'bold',
          padding: '8px 0px', margin: '0px'}
});
var runButtonRow = ui.Panel({
  widgets: [runButton],
  layout: ui.Panel.Layout.flow('horizontal'),
  style: {stretch: 'horizontal', textAlign: 'center',
          margin: '4px 4px 2px 4px', padding: '0px'}
});

// Color bar for the depth layers: one small server-rendered gradient and
// three tick labels (0, half, cap). IT FLOATS IN THE MAP'S BOTTOM-LEFT CORNER,
// not in the sidebar, for two reasons: it sits next to the colors it
// describes, and it is out of the 320 px sidebar, where this widget kept
// growing scrollbars. Two separate causes, both fixed here:
//   - a horizontal flow panel puts a gap between inline children, so a tick
//     row whose label widths summed to the panel width came out wider than its
//     own panel and scrolled sideways. The ticks are an ABSOLUTE layout pinned
//     left / center / right instead, which has no gaps to add.
//   - a panel shorter than its content grows a VERTICAL scrollbar, and a 10 px
//     label's line box is ~16 px. The row is given 26 px, comfortably more
//     than it needs, rather than the 20 px that was still occasionally short.
var LEGEND_W = 220;
// The gradient itself never changes - the palette is always stretched over
// 0..1 - so only the caption and the tick numbers are redrawn when the cap
// changes, and the thumbnail is rendered once.
var legendCaption = ui.Label('', {fontSize: '11px', margin: '0px 0px 3px 0px'});
var legendTicks = ui.Panel({
  layout: ui.Panel.Layout.absolute(),
  style: {margin: '0px', padding: '0px', width: LEGEND_W + 'px', height: '26px'}
});

function tickText(v) {
  return v >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function setLegend(cap, note) {
  legendCaption.setValue('Snow depth (m)' + (note ? ' - ' + note : ''));
  legendTicks.clear();
  ['top-left', 'top-center', 'top-right'].forEach(function(pos, i) {
    legendTicks.add(ui.Label(tickText(cap * i / 2), {
      fontSize: '10px', color: 'gray', margin: '0px', padding: '0px', position: pos
    }));
  });
}

function buildLegend() {
  var bar = ui.Thumbnail({
    image: ee.Image.pixelLonLat().select('longitude').visualize({min: 0, max: 1, palette: PALETTE}),
    params: {bbox: [0, 0, 1, 0.06], dimensions: LEGEND_W + 'x14', format: 'png'},
    style: {width: LEGEND_W + 'px', height: '14px', margin: '1px 0px 0px 0px', padding: '0px'}
  });
  setLegend(DEPTH_MAX_DEFAULT, null);
  return ui.Panel({
    widgets: [legendCaption, bar, legendTicks],
    style: {position: 'bottom-left', margin: '10px', padding: '6px 8px',
            width: (LEGEND_W + 32) + 'px',
            backgroundColor: 'white'}
  });
}

// THE DOWNLOADER LINK. DOWNLOADER_URL is set at the top of this file; paste
// the downloader's Code Editor share link there (open
// app_snow_depth_downloader.js in the Code Editor, press Get Link, copy the
// URL) and this becomes a real, clickable button near the top of the sidebar.
// Left empty it degrades to an instruction, so the app never shows a dead
// button.
//
// There is no export button in the app itself. Export.image.toDrive does not
// download anything: in the Code Editor it adds a task to the RUNNING user's
// Tasks tab that they must then start by hand, and in a published app, where
// visitors have no Tasks tab, it can do nothing at all. The downloader does
// the same export properly, with the inputs, for anyone with an Earth Engine
// account.
// A full write-up, once there is one to point at: set README_URL at the top
// of this file and this becomes a link in the sidebar. Left empty it is never
// built, and the row it would have occupied is never added, so the sidebar
// carries nothing dead.
var docsLink = README_URL
  ? ui.Label('\u2139  How this works (full documentation)',
             {fontSize: '12px', textAlign: 'center', stretch: 'horizontal',
              padding: '4px', margin: '2px 4px 2px 4px', color: '#1b6ca8'},
             README_URL)
  : null;

var downloaderLink = DOWNLOADER_URL
  ? ui.Label('\u2b07  Download a GeoTIFF (Earth Engine account needed)',
             {fontSize: '13px', fontWeight: 'bold', textAlign: 'center',
              stretch: 'horizontal', padding: '8px 4px',
              margin: '6px 4px 8px 4px', border: '1px solid #1b6ca8',
              backgroundColor: '#eaf3fb'},
             DOWNLOADER_URL)
  : ui.Label('To export a GeoTIFF, open app_snow_depth_downloader.js in the ' +
             'Earth Engine Code Editor (an account is needed) - or paste its ' +
             'share link into DOWNLOADER_URL at the top of this script to put ' +
             'a download button here.',
             {fontSize: '11px', color: 'gray', textAlign: 'center',
              stretch: 'horizontal', padding: '6px 4px',
              margin: '6px 4px 8px 4px', border: '1px dashed #bbbbbb'});

// SIDEBAR ORDER. What you DO sits at the top - run, read the status, query a
// pixel - and what you SET sits below it, because the controls are chosen once
// and the top three are reached after every change. Picking a cell or
// finishing a rectangle still runs by itself; Re-run is for everything else.
// Nothing here is longer than one line unless its note is open, which is what
// keeps the whole sidebar on one screen with no scrollbar.
var panel = ui.Panel({
  widgets: [
    ui.Label('Global 10m Snow Depth Predictor',
             {fontWeight: 'bold', fontSize: '16px', margin: '4px 8px 2px 8px'}),
    downloaderLink,
    runButtonRow,
    statusLabel,
    eraHintPanel,
    inspectorCheckbox,
    inspectPanel,
    ui.Label('Area', LABEL_STYLE),
    areaSelect,
    areaInfo,
    areaNote,
    ui.Label('Date', LABEL_STYLE),
    dateRow,
    dateRangeNote,
    dateInfo,
    dateNote,
    ui.Label('Model', LABEL_STYLE),
    modelSelect,
    modelInfo,
    modelNote,
    adjustBox,
    glimsCheckbox,
    glimsInfo,
    glimsNote
  ],
  style: {width: '320px', padding: '8px'}
});
if (docsLink) panel.widgets().insert(1, docsLink);   // under the title
// A sidebar docked to the right of the map rather than a panel floating over
// it: it never hides map tiles and stays put while the map pans and zooms.
ui.root.add(panel);
Map.add(buildLegend());                 // floats over the map, bottom-left
applyAreaMode(areaSelect.getValue());   // start in one-cell mode
updateGlobalEra();                       // the global ERA5 layer is on by default

var lastResult = null; // {crs, scale, dateStr, inspect, ...} of the map on screen
var markerLayer = null;
// Every run takes a new id, and every asynchronous callback checks it before
// touching the map or the sidebar. Without it a slow volume factor,
// percentile or ERA5 check from the PREVIOUS pick could land after a new cell
// was picked and draw the old area's layers, legend or warning over the new.
var runId = 0;

// Outline of the picked cell. A LinearRing, not a styled FeatureCollection:
// .style() renders server-side into image tiles (compute, and a wait), while
// a bare geometry is drawn by the browser for free - and a ring has no fill
// to tint the prediction underneath it.
function cellOutline(ring) {
  return ee.Geometry.LinearRing(ring);
}

// Put the area outline on top of whatever layers are there now
function showAreaLayer() {
  if (!areaLayer) return;
  Map.layers().remove(areaLayer);   // no-op if absent; avoids a duplicate
  Map.layers().add(areaLayer);
}

// Drop everything the previous run left: its layers, inspector readout and
// marker, ERA5 warning, and legend. Only the global ERA5 layer is kept.
// Bumping runId orphans any callback still in flight.
function clearResults() {
  runId += 1;
  Map.layers().reset();
  markerLayer = null;   // reset() dropped it; do not hold a stale reference
  lastResult = null;
  if (globalEraLayer) Map.layers().add(globalEraLayer);
  eraHintPanel.clear();
  eraHintPanel.style().set('shown', false);
  inspectPanel.clear();
  if (inspectorCheckbox.getValue()) {
    inspectPanel.add(ui.Label('Run a prediction first, then click a pixel.', NOTE_STYLE));
  }
  setLegend(DEPTH_MAX_DEFAULT, null);
}

// A click in one-cell mode picks the cell and runs it straight away
function pickCell(lon, lat) {
  cell = era5CellAt(lon, lat);
  areaLayer = ui.Map.Layer(cellOutline(cell.ring), {color: 'FFFF00'}, 'ERA5-Land cell');
  runPrediction();
}

function applyAreaMode(mode) {
  // The area mode sets how ERA5 is read (see eraNearest, and areaNote in the
  // sidebar): the point of one-cell mode is to look at a single ERA5 pixel,
  // where bilinear draws a gradient across ground ERA5 describes with one
  // number. A drawn rectangle usually spans cells, so it keeps the trained
  // interpolation.
  eraNearest = (mode === 'cell');
  // the outline belongs to the other mode's area: drop it
  if (areaLayer) Map.layers().remove(areaLayer);
  areaLayer = null;
  if (mode === 'cell') {
    drawingTools.stop();
    drawingTools.setShown(false);
    Map.style().set('cursor', 'crosshair');
    if (cell) {
      areaLayer = ui.Map.Layer(cellOutline(cell.ring), {color: 'FFFF00'}, 'ERA5-Land cell');
      showAreaLayer();
    } else {
      statusLabel.setValue('Set the date, then click the map to pick an ' +
                           'ERA5-Land cell (~11 km) - it runs straight away.');
      statusLabel.style().set('color', 'gray');
    }
  } else {
    drawingTools.setShown(true);
    drawingTools.setShape('rectangle');
    drawingTools.draw();
    Map.style().set('cursor', 'hand');
    statusLabel.setValue('Set the date, then draw a rectangle - it runs as soon as ' +
                         'the rectangle is finished.');
    statusLabel.style().set('color', 'gray');
  }
}

function setStatus(text, color) {
  statusLabel.setValue(text);
  statusLabel.style().set('color', color);
}

function runPrediction() {
  clearResults();
  var id = runId;
  setStatus('Running...', 'gray');

  // The three selects cannot compose a malformed date, so this is a guard
  // against a future edit rather than against the user.
  var dateStr = currentDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    showAreaLayer();
    setStatus('Invalid date - pick a year, month and day.', 'red');
    return;
  }

  var mode = areaSelect.getValue();
  var roiGeom;
  if (mode === 'cell') {
    if (!cell) {
      setStatus('Click the map to pick an ERA5-Land cell first.', 'red');
      return;
    }
    showAreaLayer();
    roiGeom = cell.geom;
  } else {
    if (!rectGeom) {
      setStatus('Draw a rectangle first.', 'red');
      return;
    }
    roiGeom = rectGeom;

    // soft compute-budget warning, not a hard block
    roiGeom.area(1000).divide(1e6).evaluate(function(areaKm2) {
      if (id === runId && areaKm2 > MAX_AREA_KM2_WARN) {
        setStatus('Warning: large rectangle (~' + Math.round(areaKm2) + ' km^2). ' +
                  'This may be slow or hit compute limits.', 'orange');
      }
    });
  }

  // Every setting is read NOW, so a box ticked while this run is still
  // computing applies to the next run rather than half of this one.
  // The forest is fixed; only the input set is chosen. Both builds saw exactly
  // the same rows, so switching here changes one predictor and nothing else.
  var useScf = modelSelect.getValue() === 'full';
  var forest = useScf ? 'v4lite' : 'v4lite_noscf';
  var rfPick = useScf ? rfV4Lite : rfV4LiteNoScf;
  var o = {
    useScf: useScf,
    rf: rfPick,
    // display only, for the layer name and the status line
    modelName: useScf ? 'embeddings + ERA5 + SCF' : 'embeddings + ERA5',
    forestName: forest,
    scale: DEFAULT_SCALE,
    eraNearest: eraNearest,
    useVolume: volumeCheckbox.getValue(),
    excludeWater: VOLUME_EXCLUDE_WATER,
    autoScale: autoScaleCheckbox.getValue(),
    maskGlims: glimsCheckbox.getValue()
  };

  // The area's corners must be known client-side before building the
  // predictor stack: the UTM zone comes from its center, since each component
  // image needs an explicit .reproject() to a real fine-resolution grid (see
  // buildEmbedImage), and the volume adjustment needs them to snap outward to
  // whole ERA5 cells. A picked cell already has them; a drawn rectangle costs
  // one round trip.
  if (mode === 'cell') {
    predictFor(roiGeom, cell.ring, cell.geom, dateStr, o, id);
  } else {
    roiGeom.bounds(1000).coordinates().evaluate(function(coords) {
      if (id !== runId) return;
      // an outline, like the cell's, in place of the filled drawing
      areaLayer = ui.Map.Layer(cellOutline(coords[0]), {color: 'FFFF00'}, 'Drawn rectangle');
      showAreaLayer();
      predictFor(roiGeom, coords[0], era5CellRect(coords[0]), dateStr, o, id);
    });
  }
}

// Show what checkEraSnow found, with a button to re-run on the date it offers
function reportEraSnow(r, dateStr) {
  if (r.kind === 'snow') return;
  var txt, offer = null;
  // what the date itself has: none at all, or just a little
  var have = r.dayMax < ERA_SNOW_MIN_M
    ? 'ERA5-Land has no snow here on ' + dateStr + ', so the predicted depth is 0 everywhere'
    : 'ERA5-Land has only ' + r.dayMax.toFixed(2) + ' m of snow here on ' + dateStr +
      ', so the predicted depth is shallow throughout';
  if (r.kind === 'missing') {
    txt = 'ERA5-Land has no data for ' + dateStr + ' yet - it runs a few days ' +
          'behind real time. Latest available: ' + r.latest + '.';
    offer = r.latest;
  } else if (r.kind === 'nodata') {
    txt = 'ERA5-Land has no land cell here, so there is nothing to predict from.';
  } else if (r.kind === 'none') {
    txt = have + ' - and no date in the ' + r.days + ' days before it reached ' +
          ERA_SEARCH_MIN_M + ' m.';
  } else {
    txt = have + '. Most recent date with at least ' + ERA_SEARCH_MIN_M + ' m: ' +
          r.date + ' (' + r.depth.toFixed(2) + ' m in the deepest cell, 00 UTC).';
    offer = r.date;
  }
  eraHintPanel.clear();
  eraHintPanel.add(ui.Label(txt, {fontSize: '11px', color: '#b35900', margin: '0px 8px'}));
  if (offer) {
    eraHintPanel.add(ui.Button({
      label: 'Run on ' + offer,
      onClick: function() {
        setDate(offer);
        runPrediction();
      }
    }));
  }
  eraHintPanel.style().set('shown', true);
}

function predictFor(roiGeom, ring, cellRegion, dateStr, o, id) {
  var lons = ring.map(function(c) { return c[0]; });
  var lats = ring.map(function(c) { return c[1]; });
  var midLon = (Math.min.apply(null, lons) + Math.max.apply(null, lons)) / 2;
  var midLat = (Math.min.apply(null, lats) + Math.max.apply(null, lats)) / 2;
  var crs = utmEpsgForLonLat(midLon, midLat);
  var scale = o.scale;

  // report which SCF window applied - south of the equator it is mirrored,
  // and that is worth being visible rather than silent
  var scfM = scfMonthsForCrs(crs);
  var scfNote = o.useScf ? (', SCF ' + scfM[0] + '-' + scfM[1] +
    (midLat < 0 ? ' (S. hemisphere)' : '')) : '';
  var runDesc = dateStr + ' (' + crs + ', ' + scale + ' m, ' + o.modelName + scfNote + ')';

  // ONE stack serves the map and the volume factor: built over the whole
  // ERA5 cells when the factor needs them (the area itself in one-cell mode),
  // drawn clipped to the area. Values inside the area do not depend on the
  // build region - every source image is only clipped by it.
  var buildRegion = o.useVolume ? cellRegion : roiGeom;
  var p = buildPredictors(buildRegion, dateStr, crs, o.useScf, scale, o.eraNearest);
  var predAll = p.stack.classify(o.rf).multiply(p.era);
  var halo = glacierHalo(dateStr, crs, scale, o.eraNearest);
  var water = openWater();
  var glims = o.maskGlims ? glimsGlaciers(buildRegion, crs, scale) : null;
  var keep = halo.not().and(water.not());
  if (glims) keep = keep.and(glims.not());
  var rawSd = predAll.updateMask(keep).clip(roiGeom).rename('predicted_sd');
  // display copies of the inputs, from the components (see buildPredictors)
  var eraRoi = p.era.clip(roiGeom);
  var embedRoi = p.embed.clip(roiGeom);
  var scfRoi = p.scf ? p.scf.clip(roiGeom) : null;

  // Zoom in on the area (see zoomToArea). Every predictor is reprojected to
  // `scale`, so a map tile costs its footprint in `scale` pixels whatever the
  // zoom - a zoomed-out tile covering far more than the area would still be
  // computed at full resolution. Zooming to the area keeps tiles small.
  zoomToArea(ring, roiGeom);
  // No per-area ERA5 layer: the global ERA5 layer (on by default) is already
  // under the prediction, showing the field it was downscaled from.
  showAreaLayer();

  // runs alongside everything else; the map never waits for it
  checkEraSnow(dateStr, cellRegion, function(r) {
    if (id === runId) reportEraSnow(r, dateStr);
  });

  var label = 'Predicted snow depth ' + dateStr + ' (' + o.modelName +
    ', ' + scale + ' m, ' + o.forestName + ')';

  // Draw the rest once the factor and the cap are known. `factor` is a plain
  // number (or null for no adjustment), so the tiles multiply by a constant
  // instead of each re-deriving the factor's sample.
  function finish(factor, cap, capNote, msg, color) {
    var predictedSd = factor === null ? rawSd
                                      : rawSd.multiply(factor).rename('predicted_sd');
    var vis = depthVisParams(cap);
    // Layer order, bottom to top: global ERA5 (already on), then everything else
    // off by default - a hidden layer requests no tiles until it is shown -
    // and the prediction last.
    if (factor !== null) {
      Map.addLayer(rawSd, vis, 'Predicted snow depth (unadjusted)', false);
    }
    Map.addLayer(halo.clip(roiGeom).selfMask(), {palette: ['FF00FF']}, 'mask: ERA5 glacier cells', false);
    Map.addLayer(water.clip(roiGeom).selfMask(), {palette: ['00FFFF']}, 'mask: open water', false);
    if (glims) {
      Map.addLayer(glims.clip(roiGeom).selfMask(), {palette: ['FFA500']}, 'mask: GLIMS glaciers', false);
    }
    if (scfRoi) {
      Map.addLayer(scfRoi, scfVis, 'input: scf', false);
    }
    EMBED_BANDS.forEach(function(b) {
      Map.addLayer(embedRoi.select(b), embedVis, 'input: ' + b, false);
    });
    Map.addLayer(predictedSd, vis, label + (factor !== null ? ' [volume-adjusted]' : ''));
    showAreaLayer();
    setLegend(cap, capNote);

    // One multi-band image for the inspector to query, so a click costs a
    // single reduceRegion instead of one per quantity. Built from the same
    // objects that produced the map layers, so what the inspector reports is
    // by construction what is drawn - not a recomputation that could drift.
    var inspectImage = predictedSd.rename('snow_depth_m');
    if (factor !== null) {
      inspectImage = inspectImage.addBands(rawSd.rename('snow_depth_unadjusted_m'));
    }
    inspectImage = inspectImage.addBands(eraRoi.rename('era5_depth_m'));
    if (scfRoi) {
      inspectImage = inspectImage.addBands(scfRoi.rename('scf'));
    }
    inspectImage = inspectImage.addBands(embedRoi).addBands(halo).addBands(water);
    if (glims) inspectImage = inspectImage.addBands(glims);

    lastResult = {dateStr: dateStr, crs: crs, scale: scale, volume: factor !== null,
                  factor: factor, inspect: inspectImage, scfMonths: scfM, useScf: o.useScf};
    setStatus(msg, color);
  }

  // Color scale and volume factor: ONE request for both.
  //  - factor: see volumeFactor.
  //  - cap: the 95th percentile of the UNADJUSTED prediction, times the
  //    factor. A single positive factor scales every pixel alike, so this is
  //    exactly the percentile of the adjusted map, and it lets both come back
  //    together instead of the percentile waiting for the factor. Taken at
  //    the coarser of the run's scale and 100 m: the cap only needs to be
  //    about right, and a 10 m pass over a whole cell would cost as much as
  //    the map itself. bestEffort keeps it inside the interactive limit on a
  //    large rectangle.
  var stats = {};
  if (o.useVolume) {
    var exclude = halo;
    if (o.excludeWater) exclude = exclude.or(water);
    if (glims) exclude = exclude.or(glims);
    stats.factor = volumeFactor(predAll, cellRegion, dateStr, scale, exclude);
  }
  if (o.autoScale) {
    stats.pct = rawSd.reduceRegion({
      reducer: ee.Reducer.percentile([AUTO_SCALE_PCT]),
      geometry: roiGeom, scale: Math.max(scale, 100), maxPixels: 1e8,
      bestEffort: true, tileScale: 4
    }).values().get(0);   // one band, one percentile: whatever EE names it
  }

  if (!o.useVolume && !o.autoScale) {
    finish(null, DEPTH_MAX_DEFAULT, null, 'Done: ' + runDesc + ' - tiles render as they compute', 'green');
    return;
  }
  var what = [];
  if (o.useVolume) what.push('volume factor');
  if (o.autoScale) what.push('color scale');
  setStatus('Computing the ' + what.join(' and ') + ' before drawing...', 'gray');
  ee.Dictionary(stats).evaluate(function(s, err) {
    if (id !== runId) return;
    if (err || !s) {
      finish(null, DEPTH_MAX_DEFAULT, 'fixed', 'The ' + what.join(' and ') + ' failed (' + err +
             ') - showing the unadjusted depth on the fixed scale.', 'red');
      return;
    }
    var factor = o.useVolume ? s.factor : null;
    var cap = DEPTH_MAX_DEFAULT, capNote = null;
    if (o.autoScale) {
      var v = s.pct;
      if (v === null || v === undefined || !(v > 0)) {
        // everything masked: fall back rather than draw a map on a scale
        // that means nothing
        capNote = 'fixed (percentile unavailable)';
      } else {
        v = v * (factor === null ? 1 : factor);
        cap = Math.max(AUTO_SCALE_MIN, Math.ceil(v / AUTO_SCALE_STEP) * AUTO_SCALE_STEP);
        capNote = 'p' + AUTO_SCALE_PCT + ' of this run';
      }
    }
    finish(factor, cap, capNote, 'Done: ' + runDesc +
           (factor !== null ? ' - volume factor ' + factor.toFixed(3) : ''), 'green');
  });
}

function onInspectorToggle(checked) {
  if (checked) {
    drawingTools.stop();
    drawingTools.setShown(false);
    Map.style().set('cursor', 'crosshair');
    inspectPanel.style().set('shown', true);
    inspectPanel.clear();
    inspectPanel.add(ui.Label(
      lastResult ? 'Click a pixel to read its values.'
                 : 'Run a prediction first, then click a pixel.',
      {fontSize: '11px', color: 'gray'}));
  } else {
    inspectPanel.style().set('shown', false);
    if (markerLayer) {
      Map.layers().remove(markerLayer);
      markerLayer = null;
    }
    // back to whichever area tool is chosen, without resetting the status
    if (areaSelect.getValue() === 'cell') {
      Map.style().set('cursor', 'crosshair');
    } else {
      drawingTools.setShown(true);
      drawingTools.setShape('rectangle');
      drawingTools.draw();
      Map.style().set('cursor', 'hand');
    }
  }
}

// Number formatting that does not lie about precision: snow depth to the
// centimeter, SCF and embeddings to three decimals, and a plain dash where
// the pixel is masked rather than a misleading 0.
function fmt(v, digits, unit) {
  if (v === null || v === undefined) return '—';
  return v.toFixed(digits) + (unit || '');
}

function onMapClick(coords) {
  if (!inspectorCheckbox.getValue()) {
    // with the inspector off, a click in one-cell mode picks the cell
    if (areaSelect.getValue() === 'cell') pickCell(coords.lon, coords.lat);
    return;
  }
  inspectPanel.clear();
  if (!lastResult) {
    inspectPanel.add(ui.Label('Run a prediction first.',
                              {fontSize: '11px', color: 'red'}));
    return;
  }
  var lon = coords.lon, lat = coords.lat;
  inspectPanel.add(ui.Label('Querying ' + lon.toFixed(5) + ', ' + lat.toFixed(5) + ' ...',
                            {fontSize: '11px', color: 'gray'}));

  var pt = ee.Geometry.Point([lon, lat]);
  var res = lastResult;
  if (markerLayer) Map.layers().remove(markerLayer);
  markerLayer = ui.Map.Layer(pt, {color: 'FF00FF'}, 'inspected point');
  Map.layers().add(markerLayer);

  // first() over a point at the prediction's own scale and CRS returns the
  // value of the exact pixel the map is displaying
  lastResult.inspect.reduceRegion({
    reducer: ee.Reducer.first(),
    geometry: pt,
    scale: lastResult.scale,
    crs: lastResult.crs
  }).evaluate(function(vals, err) {
    if (res !== lastResult) return;   // a new run has replaced that map
    inspectPanel.clear();
    if (err) {
      inspectPanel.add(ui.Label('Query failed: ' + err,
                                {fontSize: '11px', color: 'red'}));
      return;
    }
    if (!vals) {
      inspectPanel.add(ui.Label('No data returned.',
                                {fontSize: '11px', color: 'red'}));
      return;
    }
    var rows = [ui.Label(lon.toFixed(5) + ', ' + lat.toFixed(5) +
                         '  (' + lastResult.dateStr + ')',
                         {fontSize: '11px', fontWeight: 'bold'})];
    if (vals.snow_depth_m === null || vals.snow_depth_m === undefined) {
      // say WHY there is no value rather than showing a row of dashes
      var why = 'outside the drawn rectangle, or masked input.';
      if (vals.glacier_halo === 1) {
        why = 'ERA5-Land glacier cell (fixed 33.33 m depth; see output masks).';
      } else if (vals.water === 1) {
        why = 'open water (JRC Global Surface Water, >= 50% occurrence).';
      } else if (vals.glims_glacier === 1) {
        why = 'GLIMS glacier outline (the optional glacier mask).';
      }
      rows.push(ui.Label('No prediction at this pixel - ' + why,
                         {fontSize: '11px', color: 'orange'}));
    } else {
      rows.push(ui.Label('Snow depth: ' + fmt(vals.snow_depth_m, 2, ' m') +
        (lastResult.volume ? '  [volume-adjusted]' : ''),
        {fontSize: '12px', fontWeight: 'bold'}));
      if (lastResult.volume) {
        rows.push(ui.Label('  unadjusted: ' +
          fmt(vals.snow_depth_unadjusted_m, 2, ' m'), {fontSize: '11px'}));
      }
      rows.push(ui.Label('ERA5-Land depth: ' + fmt(vals.era5_depth_m, 3, ' m'),
                         {fontSize: '11px'}));
      if (lastResult.useScf) {
        rows.push(ui.Label('SCF (months ' + lastResult.scfMonths[0] + '-' +
          lastResult.scfMonths[1] + '): ' + fmt(vals.scf, 3, ''),
          {fontSize: '11px'}));
      }
      var embedTxt = EMBED_BANDS.map(function(b) {
        return b + ' ' + fmt(vals[b], 3, '');
      }).join('   ');
      rows.push(ui.Label('Embeddings: ' + embedTxt,
                         {fontSize: '10px', color: 'gray'}));
    }
    rows.forEach(function(w) { inspectPanel.add(w); });
  });
}

Map.onClick(onMapClick);

// A finished rectangle runs straight away, like a picked cell. The drawing
// tools paint a shape as a filled, semi-opaque polygon that covers the
// prediction and basemap under it, so the geometry is kept here and the
// drawing itself removed; runPrediction draws a plain outline instead (as for
// a cell). To try another area, pick the rectangle tool and draw again.
drawingTools.onDraw(function(geometry, layer) {
  rectGeom = geometry;
  layer.geometries().reset();
  runPrediction();
});
