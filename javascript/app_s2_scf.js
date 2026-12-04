/////////////////////////////////////////////////////////////
// Sentinel-2 Snow-Cover Frequency - viewer and downloader
// baird, generated with Claude Code
//
// Standalone: it loads none of your assets and imports nothing. Paste it into
// the Code Editor (https://code.earthengine.google.com), press Run, draw an
// area, press Compute SCF. A sister script with the identical calculation for
// the Python API is in pipeline/scf_ndsi.py.
//
// WHAT IT COMPUTES. SCF is the fraction of clear observations of a pixel whose
// NDSI clears a threshold:
//
//     NDSI = (green - SWIR1) / (green + SWIR1)
//     SP   = NDSI > threshold                 per scene, per pixel
//     SCF  = mean(SP) over the clear scenes   per pixel
//
// Every term is a control in the sidebar: which product, which scenes (date
// range, month window, scene cloud limit), which pixels of them count as clear
// (cloud mask and its tolerance), where the threshold sits, and how many clear
// looks a pixel needs before it gets an answer at all.
//
// THE DEFAULTS REPRODUCE THE PRODUCTION PREDICTOR of the global snow-depth
// model (pipeline/05_download_predictor_stacks.py, build_s2_scf_image), so a
// first run is the real thing and every control moves away from a known
// starting point rather than toward one: S2 L2A, 2019-2024, April-August north
// of the equator and October-February south of it, CLOUDY_PIXEL_PERCENTAGE
// < 70, SCL 3/8/9/10 masked, NDSI > 0, 10 m, bilinear.
//
// ONE DELIBERATE DEPARTURE: the open-water mask is ON by default here and the
// production predictor has none. Water has a high NDSI, so an unmasked lake
// reads as near-permanent snow; the snow-depth app masks water downstream to
// undo exactly that, and this does it at the source instead. Set the water
// control to "No water mask" to reproduce the model input byte for byte.
//
// WHY THE THRESHOLD DEFAULTS TO 0 AND NOT 0.4. The literature value for snow
// is ~0.4 and the Sentinel-2 SCL snow class approximates it. On this model's
// basins 0 scored better, which is a statement about surface reflectance under
// canopy rather than about snow: a canopy-mixed snow pixel at L2A lands well
// below 0.4, and a 0.4 threshold calls it bare ground. Raise it toward 0.4 to
// match the literature and the published products; leave it at 0 to match this
// model. The slider exists because which is right depends on what the output
// feeds, and on which product is selected - see below.
//
// -------------------------------------------------------------------------
// THE THREE PRODUCTS, THEIR PROCESSING, AND WHAT EACH COSTS YOU
// -------------------------------------------------------------------------
//
// S2 L2A SURFACE REFLECTANCE  (COPERNICUS/S2_SR_HARMONIZED, 2017-03-28 on)
//   Processing: ESA Sen2Cor - atmospheric correction, terrain and cirrus
//     correction, plus the SCL scene classification raster.
//   Cloud mask: SCL, a per-pixel class code. Snow is its own class (11) and is
//     never masked here.
//   Drawbacks: the record starts in 2017, losing the first 21 months of the
//     mission. Sen2Cor is weakest exactly where this script is used - over
//     snow, at high solar zenith, and on steep terrain - and SCL confuses
//     bright snow with cloud along illuminated ridges. "Harmonized" shifts the
//     post-2022-01-25 processing-baseline-4 reflectance offset back onto the
//     earlier range, so a long time series does not step; the un-harmonized
//     COPERNICUS/S2_SR does step and is not offered.
//   This is the production choice and the default.
//
// S2 L1C TOP OF ATMOSPHERE  (COPERNICUS/S2_HARMONIZED, 2015-06-23 on)
//   Processing: geometric and radiometric correction only. No atmospheric
//     correction at all - what the sensor saw, including the air in between.
//   Cloud mask: s2cloudless or Cloud Score+ (see below). NOT QA60.
//   Drawbacks: atmospheric path radiance adds more to green than to SWIR, so
//     NDSI is biased UP relative to L2A and a threshold tuned on one is not
//     the same threshold on the other - this is the single biggest reason to
//     re-check the slider after switching product. Aerosol and thin haze move
//     it scene to scene, so the bias is not even constant.
//   WHY QA60 IS NOT OFFERED. QA60 is L1C's built-in cloud bitmask and it is a
//     trap: the polygons behind it stopped being produced on 2022-01-25 and
//     were only rebuilt from 2024-02-28. An empty bitmask does not fail - it
//     reads as "no cloud anywhere", silently - so two of the years in the
//     default range would enter the mean as clear sky. It is excluded rather
//     than offered with a warning.
//   Worth it for: the 2015-2017 window L2A does not have.
//
// HLS S30  (NASA/HLS/HLSS30/v002, November 2015 on, 30 m)
//   Processing: NASA LaSRC atmospheric correction, BRDF normalization to
//     nadir, and a bandpass adjustment onto Landsat 8 OLI's response, so a
//     Sentinel-2 and a Landsat observation can go in the same series.
//   Cloud mask: Fmask, carried as a bitmask. Bit 4 is snow/ice and is never
//     masked here.
//   Drawbacks: 30 m only, so the 10 m detail is gone and small alpine features
//     smear. The bandpass adjustment means these are deliberately NOT native
//     Sentinel-2 reflectances, which is the point of it but also means NDSI
//     sits at a third level again. Fmask over snow is conservative and eats
//     clear snow pixels along cloud edges. Latency is longer than ESA's.
//   Worth it for: joining Sentinel-2 to a Landsat record, and for 30 m work
//     where cross-sensor consistency matters more than resolution.
//
// NONE OF THE THREE HAS A HOLE IN 2022-2024. That gap belongs to the QA60
// band, not to any of these collections, and this script never reads QA60.
// Checked against the live catalog on 2026-11-02: all three, plus both joined
// cloud collections, carry imagery right up to the present day.
//
// -------------------------------------------------------------------------
// CLOUD MASKS
// -------------------------------------------------------------------------
//   SCL          L2A only. Per-pixel class codes from Sen2Cor. Free - it is
//                already in the image - and it is what production uses.
//   s2cloudless  COPERNICUS/S2_CLOUD_PROBABILITY, a per-pixel cloud
//                probability joined scene by scene. Works on L1C and L2A. In
//                snow country it is a real trade: s2cloudless and bright snow
//                are hard to tell apart, so a strict threshold quietly deletes
//                the snowiest scenes and biases SCF DOWN.
//   Cloud Score+ GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED, a learned
//                per-pixel quality score (cs: 1 is clear). Generally the best
//                of the three and the current Google recommendation, with the
//                same snow caveat as s2cloudless.
//   Fmask        HLS only, carried in the image.
//
// -------------------------------------------------------------------------
// WHAT GETS EXPORTED (one multi-band GeoTIFF)
// -------------------------------------------------------------------------
//   scf         the fraction on screen, 0-1
//   clear_obs   how many clear scenes that pixel had - the denominator
//   snow_obs    how many of those were over threshold - the numerator
// clear_obs is not a diagnostic afterthought. SCF from three looks and SCF
// from ninety are the same number with very different standing, and that band
// is the only thing downstream that can tell them apart.
//
// WHAT THIS IS NOT. The simple NDSI threshold only - no spectral unmixing, no
// random forest, no canopy or topographic correction. Under dense canopy it
// reads low because the sensor cannot see the ground. Over water the index
// clears the threshold with no snow present at all, which is what the water
// mask is for; over salt flats and some bright bare rock it can do the same
// and nothing here catches that. SCF is a seasonal persistence statistic so
// isolated false positives matter less than they would on one date, but they
// do not cancel.
//
// SPEED. Two controls cut the work without shortening the record: the map is
// drawn at a coarser grid than the file is written at, and the scenes can be
// randomly subsampled. The first is free; the second genuinely changes the
// numbers. Both are measured and explained in the Speed section of the
// sidebar. Nothing is clipped per scene - filterBounds already decides which
// scenes are read - which is worth about 1.7x on its own.
/////////////////////////////////////////////////////////////


///////////////////////////////////////
////////// product registry ///////////
///////////////////////////////////////

// Everything that differs between the three products lives here, so the SCF
// calculation below never asks which one is selected - it asks the registry
// for a band name or a mask.
var PRODUCTS = {
  s2_l2a: {
    label: 'Sentinel-2 L2A surface reflectance (10 m)',
    id: 'COPERNICUS/S2_SR_HARMONIZED',
    first: '2017-03-28',
    green: 'B3',
    swir: 'B11',
    extraBands: ['SCL'],
    swirResolution: 20,       // native meters of the SWIR band
    sceneCloudProp: 'CLOUDY_PIXEL_PERCENTAGE',
    cloudSources: ['scl', 'cloudless', 'csplus'],
    defaultCloud: 'scl',
    blurb: 'Sen2Cor surface reflectance with the SCL classification. The ' +
           'production choice. Record starts 2017-03-28.'
  },
  s2_l1c: {
    label: 'Sentinel-2 L1C top of atmosphere (10 m)',
    id: 'COPERNICUS/S2_HARMONIZED',
    first: '2015-06-23',
    green: 'B3',
    swir: 'B11',
    extraBands: [],
    swirResolution: 20,
    sceneCloudProp: 'CLOUDY_PIXEL_PERCENTAGE',
    cloudSources: ['cloudless', 'csplus'],
    defaultCloud: 'csplus',
    blurb: 'No atmospheric correction, so NDSI sits HIGHER than at L2A - ' +
           're-check the threshold after switching. Reaches back to ' +
           '2015-06-23. QA60 is deliberately not used (empty 2022-01-25 to ' +
           '2024-02-28).'
  },
  hls_s30: {
    label: 'HLS S30 - Sentinel-2 harmonized to Landsat (30 m)',
    id: 'NASA/HLS/HLSS30/v002',
    first: '2015-11-01',
    green: 'B3',
    swir: 'B11',
    extraBands: ['Fmask'],
    swirResolution: 30,
    sceneCloudProp: 'CLOUD_COVERAGE',
    cloudSources: ['fmask'],
    defaultCloud: 'fmask',
    blurb: 'LaSRC surface reflectance, BRDF-normalized and bandpass-adjusted ' +
           'onto Landsat 8 OLI, so it joins a Landsat series. 30 m only, and ' +
           'the adjustment puts NDSI at a third level again.'
  }
};

var CLOUD_LABELS = {
  scl: 'SCL scene classification (in the image)',
  cloudless: 's2cloudless probability (joined)',
  csplus: 'Cloud Score+ (joined)',
  fmask: 'Fmask (in the image)'
};

// Output projections. 'utm' is resolved per area from its centroid; everything
// else is a fixed code, and 'custom' reads the textbox. The polar pair are
// here because a high-latitude area in UTM is badly distorted and spans many
// zones, which is exactly where this model is often used.
var PROJECTIONS = [
  {label: 'UTM zone of the area (default)',          value: 'utm'},
  {label: 'WGS 84 geographic - EPSG:4326',           value: 'EPSG:4326'},
  {label: 'Web Mercator - EPSG:3857',                value: 'EPSG:3857'},
  {label: 'Polar stereographic north - EPSG:3413',   value: 'EPSG:3413'},
  {label: 'Polar stereographic south - EPSG:3031',   value: 'EPSG:3031'},
  {label: 'Custom EPSG code...',                     value: 'custom'}
];

function product() { return PRODUCTS[productSelect.getValue()]; }
function cloudSource() { return cloudSelect.getValue(); }


///////////////////////////////////////
////////// defaults ///////////////////
///////////////////////////////////////

var DEFAULT_START = '2019-01-01';
var DEFAULT_END = '2024-12-31';

// The production melt-season windows. calendarRange wraps when start > end, so
// (10, 2) selects Oct, Nov, Dec, Jan, Feb and needs no special case. The
// southern window is not a mirror for tidiness: April-August south of the
// equator is the ACCUMULATION season, so the identical arithmetic there
// measures close to the opposite thing.
var MONTHS_NORTH = [4, 8];
var MONTHS_SOUTH = [10, 2];

var DEFAULT_NDSI = 0;
var DEFAULT_SCENE_CLOUD = 70;     // scene-level cloud percentage limit
var DEFAULT_CLOUDLESS_PROB = 40;  // s2cloudless: drop above this probability
var DEFAULT_CSPLUS = 60;          // Cloud Score+: drop below this (cs * 100)
var DEFAULT_MIN_OBS = 5;
var DEFAULT_RESOLUTION = 10;      // meters of the exported grid
var DEFAULT_PREVIEW = 60;         // meters the map is drawn at
var SUBSAMPLE_SEED = 42;

// Sentinel-2 scene classification. 11 is snow/ice and is NEVER on this list -
// that is the signal the whole script exists to measure. The four on by
// default are the production set; the other three are offered because they are
// sometimes the difference between a usable winter scene and an empty one.
var SCL_CLASSES = [
  {value: 3,  label: '3  cloud shadow',          on: true},
  {value: 8,  label: '8  cloud, medium prob.',   on: true},
  {value: 9,  label: '9  cloud, high prob.',     on: true},
  {value: 10, label: '10 thin cirrus',           on: true},
  {value: 1,  label: '1  saturated / defective', on: false},
  {value: 2,  label: '2  dark area (shadow)',    on: false},
  {value: 7,  label: '7  unclassified',          on: false}
];

// HLS Fmask bits. Bit 4 is snow/ice and is not offered, for the same reason
// SCL 11 is not.
var FMASK_BITS = [
  {value: 1, label: '1  cloud',                   on: true},
  {value: 3, label: '3  cloud shadow',            on: true},
  {value: 2, label: '2  adjacent cloud / shadow', on: true},
  {value: 0, label: '0  cirrus',                  on: false}
];

var SCF_PALETTE = ['000000', 'AD0556', 'FFFFFF'];
var OBS_PALETTE = ['440154', '3b528b', '21918c', '5ec962', 'fde725'];
var AOI_COLOR = 'FFCC00';

var MAX_EXPORT_PIXELS = 1e13;


///////////////////////////////////////
////////// SCF construction ///////////
///////////////////////////////////////

function activeSclClasses() {
  var out = [];
  SCL_CLASSES.forEach(function (c) {
    if (sclBoxes[c.value].getValue()) out.push(c.value);
  });
  return out;
}

function activeFmaskBits() {
  var out = [];
  FMASK_BITS.forEach(function (b) {
    if (fmaskBoxes[b.value].getValue()) out.push(b.value);
  });
  return out;
}

// THE SAME LANDSAT WATER MASK THE SNOW-DEPTH DOWNSCALING USES. JRC Global
// Surface Water v1.4, 30 m, built from the whole Landsat archive: the
// occurrence band is the percentage of observations in which a pixel was
// water. The downscaling app cuts at 50%, and that is the default here too, so
// the two agree by construction.
//
// IT BELONGS HERE MORE THAN IT BELONGS THERE. Water has a high NDSI, so an
// unmasked lake reads as near-permanent snow; the downscaling app masks water
// downstream precisely to undo that. Masking at the source is the same
// correction applied one step earlier, where the error is made.
//
// THE CUT IS SELECTABLE because 50% is a judgement, not a measurement. A
// seasonal lake margin, a braided river bar or a reservoir drawdown zone sits
// between the cuts: 25% masks the whole seasonal envelope and will eat real
// snow on dry margins, 75% keeps only near-permanent water and lets seasonal
// ponds through as snow.
//
// Coverage ends near 80 N and excludes Antarctica; unmask(0) leaves those
// areas UNMASKED rather than blank, which is the safe direction - no mask
// beats a mask that is silently absent. Frozen lakes do hold real snow, and
// they are masked anyway, because the NDSI signal over them is not a
// measurement of that snow.
function waterOccurrenceCut() {
  var v = waterSelect.getValue();
  return v === 'off' ? null : parseInt(v, 10);
}

function waterMask(cut) {
  return ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence')
    .unmask(0).gte(cut);
}

// Base collection, filtered but not yet masked. Only the bands the index and
// the mask need are carried through: a Sentinel-2 SR image has ~25 of them and
// every one survives into the per-image work if it is not dropped here.
function baseCollection(roi, startStr, endStr) {
  var p = product();
  var src = cloudSource();
  var end = ee.Date(endStr).advance(1, 'day');

  var col = ee.ImageCollection(p.id)
    .filterDate(startStr, end)
    .filterBounds(roi)
    .filter(ee.Filter.lt(p.sceneCloudProp, sceneCloudSlider.getValue()))
    .select([p.green, p.swir].concat(p.extraBands));

  var m = monthWindow();
  if (m) col = col.filter(ee.Filter.calendarRange(m[0], m[1], 'month'));

  // SCENE SUBSAMPLE - the one speed control that does not shorten the record.
  // SCF is a mean of a per-scene 0/1, so a RANDOM subsample of scenes is an
  // unbiased estimate of the same fraction: 1 in 4 scenes costs about a
  // quarter of the compute and moves the answer only by sampling noise, which
  // shrinks as 1/sqrt(looks) and which clear_obs reports per pixel. Taking the
  // FIRST n scenes instead would not be unbiased - system:index order runs by
  // date and tile - which is why this is randomColumn and not limit().
  var frac = parseFloat(subsampleSelect.getValue());
  if (frac < 1) {
    // The cast back to ImageCollection matters: randomColumn returns a plain
    // Collection whose elements no longer behave as images, and a later
    // .select('SCL') on one fails with a bare "Invalid argument for ee.List".
    col = ee.ImageCollection(
      col.randomColumn('rnd', SUBSAMPLE_SEED).filter(ee.Filter.lt('rnd', frac)));
  }

  // The two joined masks attach as a property. Both are keyed on
  // system:index, which matches the S2 collections scene for scene; a scene
  // with no partner is dropped rather than silently treated as clear.
  if (src === 'cloudless' || src === 'csplus') {
    var id = src === 'cloudless'
      ? 'COPERNICUS/S2_CLOUD_PROBABILITY'
      : 'GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED';
    var side = ee.ImageCollection(id).filterDate(startStr, end).filterBounds(roi);
    col = ee.ImageCollection(
      ee.Join.saveFirst('cloudside').apply({
        primary: col,
        secondary: side,
        condition: ee.Filter.equals(
          {leftField: 'system:index', rightField: 'system:index'})
      })
    ).filter(ee.Filter.notNull(['cloudside']));
  }
  return col;
}

// Per-pixel clear mask for one image: 1 where the pixel may be counted.
function clearMask(img) {
  var src = cloudSource();
  var clear;
  if (src === 'scl') {
    var scl = img.select('SCL');
    clear = ee.Image(1);
    activeSclClasses().forEach(function (c) { clear = clear.and(scl.neq(c)); });
  } else if (src === 'fmask') {
    var f = img.select('Fmask');
    clear = ee.Image(1);
    activeFmaskBits().forEach(function (b) {
      clear = clear.and(f.bitwiseAnd(1 << b).eq(0));
    });
  } else {
    var side = ee.Image(img.get('cloudside'));
    clear = src === 'cloudless'
      ? side.select('probability').lt(cloudlessSlider.getValue())
      // Cloud Score+ runs 0-1 with HIGH meaning clear, the opposite sense to
      // s2cloudless - the easiest thing in this file to get backwards.
      : side.select('cs').gte(csplusSlider.getValue() / 100.0);
  }
  var cut = waterOccurrenceCut();
  if (cut !== null) clear = clear.and(waterMask(cut).not());
  return clear.rename('clear');
}

// Returns an image of three bands: scf, clear_obs, snow_obs.
//
// NOTHING IS CLIPPED PER SCENE. An earlier version clipped every image to the
// area inside the map, which is the reflex, and it cost about 40% of the
// runtime for nothing: filterBounds already decides which scenes are read, and
// the single clip at the end decides what is written. Measured over 292 scenes
// on one basin the two agree to 1.6e-06 in mean SCF and the uncut version is
// 1.7x faster, so the clip is gone.
//
// TWO PATHS, AND THE REASON IS THE CLASS RASTER. At or below the SWIR band's
// native resolution this is the validated calculation: mask the pixel,
// resample, take the index on the output grid. Coarser than that it cannot be,
// because Earth Engine serves a coarse request from an image pyramid it builds
// by AVERAGING every band - SCL and Fmask included. Averaged class codes are
// nonsense: an SCL snow (11) and vegetation (4) mix averages to 8, which reads
// as "cloud, medium probability", so a 100 m request would be masked close to
// randomly. The coarse path therefore aggregates up from the class raster's
// own grid instead, giving each output pixel the share of its clear native
// pixels that were over threshold, and dropping the pixel from a scene that
// saw less than half of it. Same quantity, computed where the codes still mean
// something.
function buildScf(roi, crs, resolution, startStr, endStr) {
  var p = product();
  var col = baseCollection(roi, startStr, endStr);
  var thr = ndsiThreshold();
  var fine = resolution <= p.swirResolution;

  var pairs = col.map(function (img) {
    var clear = clearMask(img);
    if (fine) {
      var m = img.updateMask(clear).resample('bilinear');
      var snow = m.normalizedDifference([p.green, p.swir]).gt(thr);
      return ee.Image.cat([
        clear.rename('clear_obs'),
        snow.unmask(0).updateMask(clear).rename('snow_obs')
      ]).toFloat();
    }
    var isSnow = img.normalizedDifference([p.green, p.swir]).gt(thr).and(clear);
    var agg = ee.Image.cat([clear, isSnow]).toFloat()
      .setDefaultProjection(img.select(p.swir).projection())
      .reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024});
    var clearFrac = agg.select(0);
    return ee.Image.cat([
      clearFrac.updateMask(clearFrac.gte(0.5)).rename('clear_obs'),
      agg.select(1).divide(clearFrac).updateMask(clearFrac.gte(0.5))
         .rename('snow_obs')
    ]).toFloat();
  });

  // sum / sum rather than the mean of a per-scene ratio: in the coarse path a
  // scene contributes a PARTIAL look, and summing the parts weights a scene
  // that saw most of the pixel above one that saw a sliver. mean() would not.
  var sums = pairs.sum();
  var clearObs = sums.select('clear_obs');
  var snowObs = sums.select('snow_obs');
  var scf = snowObs.divide(clearObs)
    .updateMask(clearObs.gte(minObsSlider.getValue()))
    .rename('scf');

  return ee.Image.cat([scf, clearObs.rename('clear_obs'),
                       snowObs.rename('snow_obs')])
    .reproject({crs: crs, scale: resolution})
    .clip(roi);
}


///////////////////////////////////////
////////// control readers ////////////
///////////////////////////////////////

function utmCrsForLonLat(lon, lat) {
  var zone = Math.floor((lon + 180) / 6) + 1;
  return 'EPSG:' + ((lat >= 0 ? 32600 : 32700) + zone);
}

// The output projection, resolved. 'utm' needs the area, so this is only
// meaningful once something has been drawn.
function outputCrs() {
  var v = projectionSelect.getValue();
  if (v === 'utm') {
    return utmCrsForLonLat(aoiLon === null ? 0 : aoiLon,
                           aoiLat === null ? 0 : aoiLat);
  }
  if (v === 'custom') {
    var typed = (customCrsBox.getValue() || '').trim().toUpperCase();
    if (!typed) return null;
    return typed.indexOf('EPSG:') === 0 ? typed : 'EPSG:' + typed;
  }
  return v;
}

// null means "every month in the range"; otherwise [start, end], inclusive,
// wrapping when start > end.
function monthWindow() {
  var mode = monthModeSelect.getValue();
  if (mode === 'all') return null;
  if (mode === 'custom') {
    return [parseInt(monthFromSelect.getValue(), 10),
            parseInt(monthToSelect.getValue(), 10)];
  }
  return (aoiLat !== null && aoiLat < 0) ? MONTHS_SOUTH : MONTHS_NORTH;
}

function ndsiThreshold() { return ndsiSlider.getValue(); }

function outputResolution() {
  return parseInt(resolutionSelect.getValue(), 10);
}

// What the MAP is drawn at, which is deliberately not what the file is written
// at. A reproject pins the computation to one grid at every zoom, so drawing
// at 10 m makes Earth Engine build 36 output pixels for every one a 60 m
// preview needs - the single biggest thing that makes this app feel slow. The
// export is untouched by it.
function previewResolution() {
  var v = previewSelect.getValue();
  return v === 'same' ? outputResolution()
                      : Math.max(parseInt(v, 10), outputResolution());
}


///////////////////////////////////////
////////// date pickers ///////////////
///////////////////////////////////////

var MONTH_ITEMS = [
  {label: 'Jan', value: '01'}, {label: 'Feb', value: '02'},
  {label: 'Mar', value: '03'}, {label: 'Apr', value: '04'},
  {label: 'May', value: '05'}, {label: 'Jun', value: '06'},
  {label: 'Jul', value: '07'}, {label: 'Aug', value: '08'},
  {label: 'Sep', value: '09'}, {label: 'Oct', value: '10'},
  {label: 'Nov', value: '11'}, {label: 'Dec', value: '12'}
];
var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                   'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad2(n) { return (n < 10 ? '0' : '') + n; }
// Day 0 of the next month, which Date rolls back to the last day of this one,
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
var YEAR_ITEMS = [];   // newest first: the useful end of the list
for (var yy = TODAY.getUTCFullYear(); yy >= 2015; yy--) YEAR_ITEMS.push(String(yy));

// Picked, not typed: no format to get wrong, and the day list is rebuilt for
// its month so February is never offered a 30th. Rebuilding calls setValue and
// a programmatic setValue fires onChange, so each picker carries a guard
// against re-entering its own handler.
function makeDatePicker(defaultStr) {
  var muted = false;
  var year = ui.Select({
    items: YEAR_ITEMS, value: defaultStr.slice(0, 4), onChange: changed,
    style: {width: '82px', margin: '4px 2px 4px 8px'}
  });
  var month = ui.Select({
    items: MONTH_ITEMS, value: defaultStr.slice(5, 7), onChange: changed,
    style: {width: '72px', margin: '4px 2px'}
  });
  var day = ui.Select({
    items: dayItemsFor(defaultStr.slice(0, 4), defaultStr.slice(5, 7)),
    value: defaultStr.slice(8, 10), onChange: changed,
    style: {width: '64px', margin: '4px 2px'}
  });

  function refreshDays() {
    var items = dayItemsFor(year.getValue(), month.getValue());
    if (items.length === day.items().length()) return;
    var want = day.getValue();
    day.items().reset(items);
    // keep the chosen day where the new month still has one: 31 Jan -> Feb
    // lands on the 28th or 29th, not on nothing
    day.setValue(want && items.indexOf(want) >= 0 ? want : items[items.length - 1],
                 false);
  }
  function changed() {
    if (muted) return;
    muted = true;
    refreshDays();
    muted = false;
    markStale();
  }

  return {
    row: ui.Panel({
      widgets: [year, month, day],
      layout: ui.Panel.Layout.flow('horizontal'),
      style: {margin: '0px', padding: '0px'}
    }),
    get: function () {
      return year.getValue() + '-' + month.getValue() + '-' + day.getValue();
    }
  };
}


///////////////////////////////////////
////////// small UI helpers ///////////
///////////////////////////////////////

var NOTE_STYLE = {fontSize: '11px', color: 'gray', margin: '2px 8px 6px 8px'};
var LABEL_STYLE = {fontSize: '13px', fontWeight: 'bold', margin: '10px 8px 2px 8px'};
var SUB_STYLE = {fontSize: '11px', color: 'gray', margin: '6px 8px 0px 8px'};
var INFO_STYLE = {padding: '0px', margin: '0px 8px 2px 8px', fontSize: '11px'};

// Hide `note` and return the button that shows it. The note's own `shown`
// style is the only state there is, so there is nothing to keep in sync.
function infoToggle(note, what) {
  note.style().set('shown', false);
  var shut = '▸ ' + (what || 'more info');
  var btn = ui.Button({label: shut, style: INFO_STYLE});
  btn.onClick(function () {
    var showing = !note.style().get('shown');
    note.style().set('shown', showing);
    btn.setLabel(showing ? '▾ less' : shut);
  });
  return btn;
}

function header(text) { return ui.Label(text, LABEL_STYLE); }
function note(text) { return ui.Label(text, NOTE_STYLE); }
function sub(text) { return ui.Label(text, SUB_STYLE); }


///////////////////////////////////////
////////// AOI: draw it ///////////////
///////////////////////////////////////

Map.setOptions('satellite');
Map.setCenter(-121.9971, 44.2683, 7);   // central Oregon Cascades

var aoi = null;        // ee.Geometry of the drawn shape
var aoiLat = null;     // centroid, for the hemisphere window and the UTM zone
var aoiLon = null;
var aoiLayer = null;   // our own outline of it
var lastResult = null; // the run on screen, which is what Export writes

var drawingTools = Map.drawingTools();
drawingTools.setShown(true);
drawingTools.setDrawModes(['polygon', 'rectangle']);
drawingTools.setLinked(false);
// The Code Editor keeps drawn shapes between runs. Each one has to be REMOVED:
// setEeObject(null) leaves the layer in the list, so a loop that only clears
// the object never shrinks the list and spins.
function clearDrawings() {
  while (drawingTools.layers().length() > 0) {
    drawingTools.layers().remove(drawingTools.layers().get(0));
  }
}
clearDrawings();

var aoiStatus = ui.Label(
  'Draw your area of interest: press a button below, then click out the shape ' +
  'on the map.',
  {fontSize: '12px', color: '#b35900', margin: '4px 8px 2px 8px'}
);

// AN OUTLINE, NOT A FILLED SHAPE. The Code Editor's own geometry layer paints
// a translucent fill that hides the imagery underneath - the thing you drew the
// shape to look at. So the drawn layer is removed as soon as the shape closes
// and replaced with a painted edge: ee.Image().paint() with a width and no
// fill color draws the boundary only.
//
// The cost is that the shape is no longer draggable afterwards. Redrawing is
// one button press, and being able to see the ground inside the area is worth
// more than vertex editing.
function showAoiOutline(geom) {
  if (aoiLayer) { Map.layers().remove(aoiLayer); aoiLayer = null; }
  var edge = ee.Image().byte().paint({
    featureCollection: ee.FeatureCollection([ee.Feature(geom)]),
    color: 1,
    width: 2
  });
  aoiLayer = ui.Map.Layer(edge, {palette: [AOI_COLOR]}, 'Area of interest', true);
  Map.layers().add(aoiLayer);
}

// The drawn ring, written out as the line to paste into scf_ndsi.py. The two
// scripts compute the same thing, so the only part of an app run that cannot
// be carried across by hand is the shape - this carries it. Rounded to six
// decimals, about 0.1 m and far finer than any output grid here; the raw
// doubles would be pages long for no gain.
var aoiPythonBox = ui.Textbox({
  placeholder: 'draw an area and the line to paste into scf_ndsi.py appears here',
  style: {stretch: 'horizontal', margin: '2px 8px', shown: false}
});

function setAoiPython(ring) {
  if (!ring || !ring.length) { aoiPythonBox.style().set('shown', false); return; }
  var pts = ring[0], parts = [];
  for (var i = 0; i < pts.length; i++) {
    parts.push('[' + pts[i][0].toFixed(6) + ', ' + pts[i][1].toFixed(6) + ']');
  }
  aoiPythonBox.setValue('AOI_POLYGON = [' + parts.join(', ') + ']', false);
  aoiPythonBox.style().set('shown', true);
}

function startDrawing(mode) {
  clearDrawings();
  if (aoiLayer) { Map.layers().remove(aoiLayer); aoiLayer = null; }
  aoi = null;
  setComputeEnabled(false);
  setExportEnabled(false);
  aoiPythonBox.style().set('shown', false);
  aoiStatus.setValue(mode === 'polygon'
    ? 'Click each corner on the map; double-click, or click the first point ' +
      'again, to close the polygon.'
    : 'Click one corner on the map and drag to the opposite one.');
  aoiStatus.style().set('color', '#b35900');
  drawingTools.setShape(mode);
  drawingTools.draw();
}

var drawPolyButton = ui.Button({
  label: 'Draw polygon',
  onClick: function () { startDrawing('polygon'); },
  style: {stretch: 'horizontal', margin: '4px 2px 4px 8px'}
});
var drawRectButton = ui.Button({
  label: 'Draw rectangle',
  onClick: function () { startDrawing('rectangle'); },
  style: {stretch: 'horizontal', margin: '4px 8px 4px 2px'}
});

// onDraw fires once the shape closes. Everything that needs the AOI's position
// - the UTM zone for the output, and the hemisphere that picks the melt-season
// months - comes from its centroid, which is one small round trip, so the rest
// of the sidebar waits for it rather than guessing.
drawingTools.onDraw(function (geometry) {
  drawingTools.stop();
  clearDrawings();              // drop the filled shape; we draw our own edge
  aoi = geometry;
  showAoiOutline(geometry);
  aoiStatus.setValue('Reading the shape...');
  aoiStatus.style().set('color', 'gray');
  ee.Dictionary({
    c: geometry.centroid(10).coordinates(),
    a: geometry.area(10).divide(1e6),
    ring: geometry.coordinates()
  }).evaluate(function (d, err) {
    if (err || !d) {
      aoiStatus.setValue('Could not read that shape - draw it again.');
      aoiStatus.style().set('color', 'red');
      return;
    }
    aoiLon = d.c[0];
    aoiLat = d.c[1];
    var km2 = d.a;
    var msg = 'Area ' + (km2 < 10 ? km2.toFixed(2) : Math.round(km2)) +
      ' km²  ·  ' + (aoiLat < 0 ? 'southern' : 'northern') +
      ' hemisphere';
    if (km2 > 20000) {
      msg += '  — large: raise the preview resolution, or subsample the ' +
             'scenes, before pressing Compute.';
    }
    aoiStatus.setValue(msg);
    aoiStatus.style().set('color', km2 > 20000 ? '#b35900' : 'gray');
    setAoiPython(d.ring);
    updateMonthNote();
    updateProjectionNote();
    setComputeEnabled(true);
    markStale();
  });
});

drawingTools.onErase(function () {
  aoi = null;
  if (aoiLayer) { Map.layers().remove(aoiLayer); aoiLayer = null; }
  setComputeEnabled(false);
  aoiPythonBox.style().set('shown', false);
  aoiStatus.setValue('Area erased - draw another.');
  aoiStatus.style().set('color', '#b35900');
});


///////////////////////////////////////
////////// controls ///////////////////
///////////////////////////////////////

var productSelect = ui.Select({
  items: [
    {label: PRODUCTS.s2_l2a.label, value: 's2_l2a'},
    {label: PRODUCTS.s2_l1c.label, value: 's2_l1c'},
    {label: PRODUCTS.hls_s30.label, value: 'hls_s30'}
  ],
  value: 's2_l2a',
  onChange: function () { syncProduct(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var productNote = note('');

var cloudSelect = ui.Select({
  items: [], value: null,
  onChange: function () { syncCloudControls(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var cloudNote = note(
  'SCL and Fmask ride along inside the image and cost nothing extra. ' +
  's2cloudless and Cloud Score+ are separate collections joined scene by ' +
  'scene on system:index; a scene with no partner is dropped rather than ' +
  'counted as clear. Both of those are a real trade in snow country: they are ' +
  'trained to find cloud, bright snow looks like cloud, and a strict setting ' +
  'quietly deletes the snowiest scenes and biases SCF DOWN. Cloud Score+ is ' +
  'generally the best of the three and is what Google now recommends.');

var waterSelect = ui.Select({
  items: [
    {label: 'Water in ≥ 50% of Landsat looks (default)', value: '50'},
    {label: 'Water in ≥ 25% - masks seasonal margins too', value: '25'},
    {label: 'Water in ≥ 75% - near-permanent water only', value: '75'},
    {label: 'No water mask', value: 'off'}
  ],
  value: '50',
  onChange: markStale,
  style: {width: '290px', margin: '4px 8px'}
});
var waterNote = note(
  'The same Landsat water mask the snow-depth downscaling uses: JRC Global ' +
  'Surface Water v1.4 at 30 m, whose occurrence band is the percentage of all ' +
  'Landsat observations in which a pixel was water. The downscaling cuts at ' +
  '50%, so leaving this at 50% makes the two agree by construction. It ' +
  'matters here more than it does there - water has a high NDSI, so an ' +
  'unmasked lake reads as near-permanent snow, and the downscaling app masks ' +
  'it downstream precisely to undo that. The cut is a judgement, not a ' +
  'measurement: 25% masks the whole seasonal envelope and will eat real snow ' +
  'on dry margins and river bars, 75% lets seasonal ponds through as snow. ' +
  'NOTE that masking water is the one place these defaults depart from the ' +
  'production SCF predictor, which uses no water mask - choose "No water ' +
  'mask" to reproduce the model input exactly. Coverage stops near 80 N and ' +
  'excludes Antarctica, where it masks nothing rather than masking everything.');

var startPicker = makeDatePicker(DEFAULT_START);
var endPicker = makeDatePicker(DEFAULT_END);
var coverageNote = note('');

var monthModeSelect = ui.Select({
  items: [
    {label: 'Melt season, by hemisphere', value: 'auto'},
    {label: 'Custom months', value: 'custom'},
    {label: 'Every month in the range', value: 'all'}
  ],
  value: 'auto',
  onChange: function () { syncMonthControls(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var monthFromSelect = ui.Select({
  items: MONTH_ITEMS, value: '04',
  onChange: function () { updateMonthNote(); markStale(); },
  style: {width: '72px', margin: '4px 2px 4px 8px'}
});
var monthToSelect = ui.Select({
  items: MONTH_ITEMS, value: '08',
  onChange: function () { updateMonthNote(); markStale(); },
  style: {width: '72px', margin: '4px 2px'}
});
var monthRow = ui.Panel({
  widgets: [ui.Label('from', {fontSize: '11px', margin: '8px 2px 4px 8px'}),
            monthFromSelect,
            ui.Label('to', {fontSize: '11px', margin: '8px 2px'}),
            monthToSelect],
  layout: ui.Panel.Layout.flow('horizontal'),
  style: {margin: '0px', padding: '0px', shown: false}
});
var monthNote = note('');
var monthInfoNote = note(
  'The window is the point of an SCF climatology: it is the fraction of ' +
  'scenes IN THE WINDOW still holding snow, so a melt-season window measures ' +
  'where snow SURVIVES into summer, which is what predicts depth. Widen it to ' +
  'every month and you measure how long winter lasts, which across most of ' +
  'the mid-latitudes is nearly the same everywhere and carries far less ' +
  'information. The window wraps: October to February is five months.');

var ndsiSlider = ui.Slider({
  min: -0.4, max: 0.8, value: DEFAULT_NDSI, step: 0.01,
  onChange: markStale, style: {width: '270px', margin: '4px 8px'}
});
var ndsiNote = note(
  'A pixel counts as snow in a scene when NDSI = (green - SWIR1)/(green + ' +
  'SWIR1) is above this. 0.4 is the literature value and what the SCL snow ' +
  'class approximates; 0 is what validated best for the global snow-depth ' +
  'model, because canopy pulls a snow-covered forest pixel well below 0.4 at ' +
  'L2A. THE RIGHT VALUE DEPENDS ON THE PRODUCT: L1C is uncorrected, so its ' +
  'NDSI runs higher than L2A, and HLS is bandpass-adjusted onto Landsat, so ' +
  'it runs at a third level again. Also note green is 10 m and SWIR1 is 20 m, ' +
  'so below 20 m the SWIR band is interpolated onto the green grid - that ' +
  'mismatch moves NDSI by about 0.01, nowhere near the gap between 0 and 0.4.');

var sceneCloudSlider = ui.Slider({
  min: 0, max: 100, value: DEFAULT_SCENE_CLOUD, step: 5,
  onChange: markStale, style: {width: '270px', margin: '4px 8px'}
});
var sceneCloudNote = note(
  'A scene-level pre-filter, applied before any pixel is read. It is a cost ' +
  'control, not a quality one - the per-pixel mask is what actually decides ' +
  'what counts. Lowering it throws away the clear corners of mostly-cloudy ' +
  'scenes, which in a maritime winter is most of the winter; raising it to ' +
  '100 keeps everything and costs more.');

var sclBoxes = {};
var sclPanel = ui.Panel({style: {margin: '0px', padding: '0px'}});
SCL_CLASSES.forEach(function (c) {
  sclBoxes[c.value] = ui.Checkbox({
    label: c.label, value: c.on, onChange: markStale,
    style: {fontSize: '11px', margin: '2px 8px'}
  });
  sclPanel.add(sclBoxes[c.value]);
});

var fmaskBoxes = {};
var fmaskPanel = ui.Panel({style: {margin: '0px', padding: '0px', shown: false}});
FMASK_BITS.forEach(function (b) {
  fmaskBoxes[b.value] = ui.Checkbox({
    label: b.label, value: b.on, onChange: markStale,
    style: {fontSize: '11px', margin: '2px 8px'}
  });
  fmaskPanel.add(fmaskBoxes[b.value]);
});

var classNote = note(
  'Ticked classes are treated as unusable and leave the pixel out of that ' +
  'scene entirely - out of the numerator AND the denominator - so masking ' +
  'does not push SCF toward zero, it just reduces clear_obs. The snow class ' +
  'is not on either list and is never masked: SCL 11 and Fmask bit 4 are the ' +
  'signal. SCL 2, dark area, is off by default because in a mountain winter ' +
  'scene it removes much of the shaded north-facing ground, which is exactly ' +
  'where the snow is.');

var cloudlessSlider = ui.Slider({
  min: 5, max: 95, value: DEFAULT_CLOUDLESS_PROB, step: 5,
  onChange: markStale, style: {width: '270px', margin: '2px 8px', shown: false}
});
var cloudlessLabel = sub('Drop pixels with cloud probability above (%)');
var csplusSlider = ui.Slider({
  min: 5, max: 95, value: DEFAULT_CSPLUS, step: 5,
  onChange: markStale, style: {width: '270px', margin: '2px 8px', shown: false}
});
var csplusLabel = sub('Keep pixels with Cloud Score+ cs above (x100)');

var minObsSlider = ui.Slider({
  min: 1, max: 50, value: DEFAULT_MIN_OBS, step: 1,
  onChange: markStale, style: {width: '270px', margin: '4px 8px'}
});
var minObsNote = note(
  'A pixel with fewer clear looks than this gets no SCF at all, rather than a ' +
  'number nobody should trust. One clear look can only ever produce 0 or 1, ' +
  'and at the edge of a persistently cloudy region those 0s and 1s are all ' +
  'the pattern there is. The clear_obs band is exported alongside so the cut ' +
  'can be revisited afterwards instead of being baked in.');

var projectionSelect = ui.Select({
  items: PROJECTIONS,
  value: 'utm',
  onChange: function () { syncProjection(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var customCrsBox = ui.Textbox({
  placeholder: 'e.g. 32610 or EPSG:32610',
  onChange: function () { updateProjectionNote(); markStale(); },
  style: {stretch: 'horizontal', margin: '2px 8px', shown: false}
});
var projectionNote = note('');
var projectionInfoNote = note(
  'UTM is the safe default: meters, low distortion, and the zone is taken ' +
  'from the area you drew. The others are for when the output has to line up ' +
  'with something else. Two cautions. GEOGRAPHIC (EPSG:4326) has degrees for ' +
  'units, so a resolution given in meters becomes a fixed degree grid sized ' +
  'at the equator - away from it the cells are no longer square, and at 60 ' +
  'degrees latitude a "10 m" cell is about 10 m tall and 5 m wide. WEB ' +
  'MERCATOR (EPSG:3857) inflates area with latitude and is a display ' +
  'projection, not one to measure on. The polar pair are the right answer ' +
  'above roughly 70 degrees, where UTM zones are narrow and a basin can cross ' +
  'several of them.');

var resolutionSelect = ui.Select({
  items: [
    {label: '10 m', value: '10'},
    {label: '20 m', value: '20'},
    {label: '30 m', value: '30'},
    {label: '60 m', value: '60'},
    {label: '100 m', value: '100'},
    {label: '500 m', value: '500'}
  ],
  value: String(DEFAULT_RESOLUTION),
  onChange: function () { updatePreviewNote(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var resolutionNote = note(
  'Past the SWIR band\'s own resolution the calculation changes on purpose. ' +
  'Earth Engine serves a coarse request from an image pyramid it builds by ' +
  'AVERAGING every band, the class rasters included, and averaged class codes ' +
  'are meaningless - an SCL snow (11) and vegetation (4) mix averages to 8, ' +
  '"cloud". So coarser runs aggregate up from the class raster\'s own grid ' +
  'instead, giving each pixel the share of its clear native pixels that were ' +
  'snow and dropping it from a scene that saw less than half of it. Same ' +
  'quantity, computed where the codes still mean something.');

var previewSelect = ui.Select({
  items: [
    {label: 'Same as the output (slowest)', value: 'same'},
    {label: '20 m', value: '20'},
    {label: '60 m (default)', value: '60'},
    {label: '120 m', value: '120'},
    {label: '240 m (fastest)', value: '240'}
  ],
  value: String(DEFAULT_PREVIEW),
  onChange: function () { updatePreviewNote(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var subsampleSelect = ui.Select({
  items: [
    {label: 'Every scene (most precise)', value: '1'},
    {label: '1 in 2 scenes', value: '0.5'},
    {label: '1 in 4 scenes', value: '0.25'},
    {label: '1 in 8 scenes (fastest)', value: '0.125'}
  ],
  value: '1',
  onChange: function () { updatePreviewNote(); markStale(); },
  style: {width: '290px', margin: '4px 8px'}
});
var previewNote = note('');
var speedNote = note(
  'What costs time is SCENES x AREA. Neither control below shortens the ' +
  'record, and they are not equally safe.\n\n' +
  'PREVIEW RESOLUTION is the safe one, and it never touches the exported ' +
  'file. A reproject pins the computation to one grid at every zoom level, so ' +
  'at 10 m Earth Engine builds 36 pixels for every one a 60 m preview needs ' +
  'and throws 35 away to draw a tile. Measured on one basin over 292 scenes, ' +
  'going 10 m -> 60 m cut the time about 2.5x and moved mean SCF by +0.010 - ' +
  'the preview is a slightly different computation past 20 m, where the ' +
  'coarse aggregation path takes over, but at that size it is a preview ' +
  'artifact, not a different answer.\n\n' +
  'SUBSAMPLING really does change the number, and not as noise. SCF is the ' +
  'mean of a per-scene 0/1, so a random subsample is unbiased IN EXPECTATION ' +
  '- but every pixel shares the same draw of scenes, so the error is ' +
  'spatially correlated and shows up as a shift of the whole map rather than ' +
  'as speckle that averages out. On that same basin, 1 in 2 moved mean SCF by ' +
  '-0.007 and 1 in 4 by -0.027. It is a random draw rather than the first N, ' +
  'so it carries no date or tile bias, and clear_obs reports the looks each ' +
  'pixel actually got. Use it while you are finding settings; set it back to ' +
  'every scene before the export.');

var displayMaxSelect = ui.Select({
  items: [
    {label: '0 - 1 (full range)', value: '1'},
    {label: '0 - 0.75', value: '0.75'},
    {label: '0 - 0.5', value: '0.5'},
    {label: '0 - 0.25', value: '0.25'},
    {label: 'Fit to the 95th percentile', value: 'auto'}
  ],
  value: '1',
  onChange: function () { if (lastResult) drawScfLayer(lastResult); },
  style: {width: '290px', margin: '4px 8px'}
});
var displayNote = note(
  'Display only - it never changes the exported numbers. SCF is a fraction, ' +
  'so 0-1 is the honest default and the one to compare two areas on. Away ' +
  'from the high alpine most of an area sits in the bottom fifth of that ' +
  'range and the map looks empty, which is what the fitted option is for.');


///////////////////////////////////////
////////// control plumbing ///////////
///////////////////////////////////////

function syncProduct() {
  var p = product();
  productNote.setValue(p.blurb);

  // Rebuild the cloud-source list for this product, keeping the current pick
  // where the new product still offers it.
  var want = cloudSelect.getValue();
  var items = p.cloudSources.map(function (s) {
    return {label: CLOUD_LABELS[s], value: s};
  });
  cloudSelect.items().reset(items);
  cloudSelect.setValue(
    want && p.cloudSources.indexOf(want) >= 0 ? want : p.defaultCloud, false);

  coverageNote.setValue(
    p.label.split(' (')[0] + ' covers ' + p.first + ' to roughly today (' +
    TODAY_STR + '); a range that ends before ' + p.first + ' returns nothing.');
  syncCloudControls();
}

function syncCloudControls() {
  var src = cloudSource();
  sclPanel.style().set('shown', src === 'scl');
  fmaskPanel.style().set('shown', src === 'fmask');
  cloudlessLabel.style().set('shown', src === 'cloudless');
  cloudlessSlider.style().set('shown', src === 'cloudless');
  csplusLabel.style().set('shown', src === 'csplus');
  csplusSlider.style().set('shown', src === 'csplus');
}

function syncMonthControls() {
  monthRow.style().set('shown', monthModeSelect.getValue() === 'custom');
  updateMonthNote();
}

function syncProjection() {
  customCrsBox.style().set('shown', projectionSelect.getValue() === 'custom');
  updateProjectionNote();
}

function updateProjectionNote() {
  var crs = outputCrs();
  if (!crs) {
    projectionNote.setValue('Type an EPSG code above.');
    projectionNote.style().set('color', '#b35900');
    return;
  }
  var extra = '';
  if (crs === 'EPSG:4326' && aoiLat !== null) {
    // cos(lat) is the east-west squeeze of a fixed degree grid.
    var w = Math.cos(Math.abs(aoiLat) * Math.PI / 180);
    extra = '  — at this latitude a cell is about ' +
            Math.round(w * 100) + '% as wide as it is tall.';
  }
  projectionNote.setValue(
    'Output ' + crs +
    (projectionSelect.getValue() === 'utm' && aoiLat === null
      ? ' (resolved once an area is drawn)' : '') + extra);
  projectionNote.style().set('color', 'gray');
}

function updatePreviewNote() {
  var o = outputResolution(), v = previewResolution();
  var frac = parseFloat(subsampleSelect.getValue());
  previewNote.setValue(
    (v === o ? 'Map and file both at ' + o + ' m.'
             : 'Map drawn at ' + v + ' m; the file is still written at ' + o +
               ' m, and the two differ by about 0.01 SCF.') +
    (frac < 1
      ? '  Using 1 in ' + Math.round(1 / frac) +
        ' scenes - this DOES change the exported numbers.'
      : ''));
  previewNote.style().set('color', frac < 1 ? '#b35900' : 'gray');
}

function updateMonthNote() {
  var m = monthWindow();
  if (!m) { monthNote.setValue('Every month in the date range.'); return; }
  var names = [], i = m[0];
  for (;;) {
    names.push(MONTH_NAMES[i - 1]);
    if (i === m[1]) break;
    i = i === 12 ? 1 : i + 1;
  }
  var why = '';
  if (monthModeSelect.getValue() === 'auto') {
    why = aoiLat === null
      ? ' (northern default until an area is drawn)'
      : (aoiLat < 0 ? ' (southern hemisphere)' : ' (northern hemisphere)');
  }
  monthNote.setValue(names.join(', ') + ' — ' + names.length +
                     ' month' + (names.length === 1 ? '' : 's') + why + '.');
}


///////////////////////////////////////
////////// run / draw /////////////////
///////////////////////////////////////

var computeButton = ui.Button({
  label: 'Compute SCF',
  disabled: true,
  onClick: run,
  style: {stretch: 'horizontal', margin: '8px 8px 2px 8px'}
});
var runStatus = ui.Label('', {fontSize: '11px', color: 'gray',
                              margin: '0px 8px 2px 8px'});
var sceneCountLabel = ui.Label('', {fontSize: '11px', color: 'gray',
                                    margin: '0px 8px 6px 8px'});

function setComputeEnabled(on) { computeButton.setDisabled(!on); }

// The map stays pointed at the last completed run until Compute is pressed
// again, and the export follows the run, not the controls. Changing a control
// therefore has to SAY that what is on screen is no longer what the sidebar
// describes - otherwise the easiest mistake in the whole script is exporting
// one thing while looking at another.
function markStale() {
  if (!lastResult) return;
  runStatus.setValue('Settings changed - the map and the export still show ' +
                     'the last run. Press Compute SCF.');
  runStatus.style().set('color', '#b35900');
}

var scfLayer = null;
var obsLayer = null;

function drawScfLayer(r) {
  if (scfLayer) { Map.layers().remove(scfLayer); scfLayer = null; }
  var choice = displayMaxSelect.getValue();
  if (choice !== 'auto') { addScf(r, parseFloat(choice)); return; }
  runStatus.setValue('Fitting the color range...');
  runStatus.style().set('color', 'gray');
  r.preview.select('scf').reduceRegion({
    reducer: ee.Reducer.percentile([95]),
    geometry: r.roi, scale: Math.max(r.previewResolution, 30),
    maxPixels: 1e9, bestEffort: true
  }).evaluate(function (d, err) {
    var cap = (err || !d || d.scf === null) ? 1 : Math.max(0.05, d.scf);
    addScf(r, cap);
    runStatus.setValue('Showing ' + r.label +
                       '. Color range fitted to ' + cap.toFixed(2) + '.');
    runStatus.style().set('color', 'green');
  });
}

function addScf(r, cap) {
  scfLayer = ui.Map.Layer(r.preview.select('scf'),
    {min: 0, max: cap, palette: SCF_PALETTE}, 'SCF  ' + r.label, true);
  Map.layers().add(scfLayer);
  setLegend(cap);
}

function run() {
  if (!aoi) return;
  var p = product();
  var startStr = startPicker.get();
  var endStr = endPicker.get();
  if (startStr > endStr) {
    runStatus.setValue('The start date is after the end date.');
    runStatus.style().set('color', 'red');
    return;
  }
  if (endStr < p.first) {
    runStatus.setValue(p.label.split(' (')[0] + ' begins ' + p.first +
                       '; this range ends before it.');
    runStatus.style().set('color', 'red');
    return;
  }
  var crs = outputCrs();
  if (!crs) {
    runStatus.setValue('Type an EPSG code, or pick another projection.');
    runStatus.style().set('color', 'red');
    return;
  }
  if (startStr < p.first) {
    runStatus.setValue('Note: the range starts before ' + p.first +
                       ', where this product has no data.');
    runStatus.style().set('color', '#b35900');
  }

  var res = outputResolution();
  var pres = previewResolution();
  var m = monthWindow();
  var frac = parseFloat(subsampleSelect.getValue());
  var water = waterOccurrenceCut();

  // Two graphs off the same settings. Earth Engine is lazy, so building both
  // costs nothing until one is asked for a pixel: the preview is what the map
  // renders, the export is what the button writes, and they differ only in the
  // grid they are pinned to.
  var preview = buildScf(aoi, crs, pres, startStr, endStr);
  var full = (pres === res) ? preview
                            : buildScf(aoi, crs, res, startStr, endStr);

  var label = p.label.split(' (')[0] + ', ' + startStr + ' to ' + endStr +
    (m ? ', months ' + m[0] + '-' + m[1] : ', all months') +
    ', NDSI>' + ndsiThreshold().toFixed(2) + ', ' + res + ' m' +
    (frac < 1 ? ', 1 in ' + Math.round(1 / frac) + ' scenes' : '') +
    (water === null ? ', no water mask' : ', water ≥' + water + '%');

  lastResult = {
    preview: preview, image: full, roi: aoi, crs: crs,
    resolution: res, previewResolution: pres, label: label,
    startStr: startStr, endStr: endStr, months: m,
    ndsi: ndsiThreshold(), minObs: minObsSlider.getValue(),
    productKey: productSelect.getValue(), cloud: cloudSource(),
    subsample: frac, water: water
  };

  if (obsLayer) { Map.layers().remove(obsLayer); obsLayer = null; }
  obsLayer = ui.Map.Layer(preview.select('clear_obs'),
    {min: 0, max: 60, palette: OBS_PALETTE},
    'Clear observations  ' + label, false);
  Map.layers().add(obsLayer);

  drawScfLayer(lastResult);
  setExportEnabled(true);

  // The scene count is a cheap, honest check on every filter above it: a
  // window that cut too hard shows up here as a handful of scenes long before
  // anyone squints at the map.
  sceneCountLabel.setValue('Counting scenes...');
  sceneCountLabel.style().set('color', 'gray');
  baseCollection(aoi, startStr, endStr).size().evaluate(function (n, err) {
    if (err || n === null || n === undefined) {
      sceneCountLabel.setValue('');
      return;
    }
    sceneCountLabel.setValue(
      n + ' scene' + (n === 1 ? '' : 's') + ' passed the filters' +
      (n === 0 ? ' - nothing to average, so the map will be empty.'
       : n < 10 ? ' - few enough that the mean is noisy.' : '.'));
    sceneCountLabel.style().set('color', n < 10 ? '#b35900' : 'gray');
  });
}


///////////////////////////////////////
////////// inspector //////////////////
///////////////////////////////////////

var inspectPanel = ui.Panel({style: {margin: '0px 8px 6px 8px'}});
var inspectCheckbox = ui.Checkbox({
  label: 'Click the map to read a pixel',
  value: false,
  onChange: function (v) { if (!v) inspectPanel.clear(); },
  style: {fontSize: '12px', margin: '6px 8px 2px 8px'}
});

Map.onClick(function (coords) {
  if (!inspectCheckbox.getValue() || !lastResult) return;
  inspectPanel.clear();
  inspectPanel.add(ui.Label('Reading...', {fontSize: '11px', color: 'gray'}));
  var pt = ee.Geometry.Point([coords.lon, coords.lat]);
  // Read the EXPORT grid, not the preview: the inspector is how a number gets
  // quoted, and quoting a 240 m preview cell as if it were the 10 m output
  // would be wrong.
  lastResult.image.reduceRegion({
    reducer: ee.Reducer.first(), geometry: pt, scale: lastResult.resolution
  }).evaluate(function (d, err) {
    inspectPanel.clear();
    if (err || !d) {
      inspectPanel.add(ui.Label('No value here.',
        {fontSize: '11px', color: 'gray'}));
      return;
    }
    if (d.scf === null || d.scf === undefined) {
      inspectPanel.add(ui.Label(
        'Masked here' +
        (d.clear_obs ? ' - only ' + Math.round(d.clear_obs) + ' clear look' +
         (Math.round(d.clear_obs) === 1 ? '' : 's') +
         ', below the minimum of ' + lastResult.minObs + '.'
         : ' - no clear observations.'),
        {fontSize: '11px', color: 'gray'}));
      return;
    }
    inspectPanel.add(ui.Label('SCF  ' + d.scf.toFixed(3),
      {fontSize: '13px', fontWeight: 'bold', margin: '2px 0px'}));
    inspectPanel.add(ui.Label(
      Math.round(d.snow_obs) + ' snow of ' + Math.round(d.clear_obs) +
      ' clear observations',
      {fontSize: '11px', color: 'gray', margin: '0px'}));
    inspectPanel.add(ui.Label(
      coords.lat.toFixed(4) + ', ' + coords.lon.toFixed(4) +
      '   (' + lastResult.resolution + ' m grid)',
      {fontSize: '11px', color: 'gray', margin: '0px'}));
  });
});


///////////////////////////////////////
////////// legend /////////////////////
///////////////////////////////////////

var legendBar = ui.Panel({style: {margin: '2px 8px 0px 8px'}});
var legendTicks = ui.Panel({
  layout: ui.Panel.Layout.flow('horizontal'),
  style: {margin: '0px 8px 6px 8px'}
});

function setLegend(cap) {
  legendBar.clear();
  legendTicks.clear();
  // pixelLonLat runs -180..180, so this maps it onto 0..cap and the thumbnail
  // renders one row of it as the ramp.
  var ramp = ee.Image.pixelLonLat().select('longitude')
    .multiply(cap / 360.0).add(cap / 2.0);
  legendBar.add(ui.Thumbnail({
    image: ramp.visualize({min: 0, max: cap, palette: SCF_PALETTE}),
    params: {bbox: [-180, 0, 180, 1], dimensions: '274x14', format: 'png'},
    style: {padding: '0px', margin: '0px'}
  }));
  for (var i = 0; i <= 4; i++) {
    legendTicks.add(ui.Label((cap * i / 4).toFixed(2), {
      fontSize: '10px', color: 'gray', margin: '0px', stretch: 'horizontal',
      textAlign: i === 0 ? 'left' : (i === 4 ? 'right' : 'center')
    }));
  }
}


///////////////////////////////////////
////////// export /////////////////////
///////////////////////////////////////

var fileNameBox = ui.Textbox({
  placeholder: 'file name (blank = automatic)',
  style: {stretch: 'horizontal', margin: '4px 8px'}
});
var driveFolderBox = ui.Textbox({
  placeholder: 'Drive folder (blank = s2_scf)',
  style: {stretch: 'horizontal', margin: '4px 8px'}
});
var exportStatus = ui.Label('', {fontSize: '11px', color: 'gray',
                                 margin: '2px 8px 8px 8px'});

function exportName() {
  var typed = fileNameBox.getValue();
  if (typed) return typed.replace(/[^A-Za-z0-9_.-]/g, '_');
  var r = lastResult;
  return 'scf_' + r.productKey + '_' + r.startStr.replace(/-/g, '') + '_' +
         r.endStr.replace(/-/g, '') +
         (r.months ? '_m' + pad2(r.months[0]) + pad2(r.months[1]) : '_mall') +
         '_ndsi' + String(r.ndsi.toFixed(2)).replace('-', 'n').replace('.', 'p') +
         '_' + r.cloud + (r.water === null ? '' : '_w' + r.water) +
         (r.subsample < 1 ? '_sub' + Math.round(1 / r.subsample) : '') +
         '_' + r.crs.replace('EPSG:', 'epsg') + '_' + r.resolution + 'm';
}

var exportButton = ui.Button({
  label: 'Export GeoTIFF to Drive',
  disabled: true,
  style: {stretch: 'horizontal', margin: '6px 8px 2px 8px'},
  onClick: function () {
    if (!lastResult) return;
    var r = lastResult;
    var name = exportName();
    Export.image.toDrive({
      image: r.image.toFloat(),
      description: name,
      folder: driveFolderBox.getValue() || 's2_scf',
      fileNamePrefix: name,
      region: r.roi,
      scale: r.resolution,
      crs: r.crs,
      maxPixels: MAX_EXPORT_PIXELS
    });
    exportStatus.setValue('Task "' + name + '" created (' + r.crs + ', ' +
      r.resolution + ' m). Open the Tasks tab on the right and press Run.');
    exportStatus.style().set('color', 'green');
  }
});

function setExportEnabled(on) {
  exportButton.setDisabled(!on);
  exportStatus.setValue(on
    ? 'Writes the run on screen at the OUTPUT resolution, whatever the map is ' +
      'previewed at - and it follows the last Compute, not the controls as ' +
      'they stand now.'
    : '');
  exportStatus.style().set('color', 'gray');
}

var exportNote = note(
  'Export.image.toDrive does not download anything by itself: it adds a task ' +
  'to the Tasks tab, which you then press Run on. Three bands are written - ' +
  'scf, clear_obs and snow_obs - because SCF from three looks and SCF from ' +
  'ninety are the same number with very different standing, and clear_obs is ' +
  'the only thing downstream that can tell them apart.');


///////////////////////////////////////
////////// sidebar ////////////////////
///////////////////////////////////////

var panel = ui.Panel({style: {width: '340px', padding: '0px 0px 12px 0px'}});

panel.add(ui.Label('Sentinel-2 Snow-Cover Frequency',
  {fontSize: '17px', fontWeight: 'bold', margin: '10px 8px 2px 8px'}));
panel.add(note(
  'The fraction of clear scenes in which a pixel\'s NDSI is over the ' +
  'threshold. The defaults reproduce the predictor used by the global 10 m ' +
  'snow-depth model.'));

panel.add(header('1. Area'));
panel.add(ui.Panel({
  widgets: [drawPolyButton, drawRectButton],
  layout: ui.Panel.Layout.flow('horizontal'),
  style: {margin: '0px', padding: '0px'}
}));
panel.add(aoiStatus);
panel.add(aoiPythonBox);

panel.add(header('2. Product'));
panel.add(productSelect);
panel.add(productNote);

panel.add(header('3. Dates'));
panel.add(sub('Start'));
panel.add(startPicker.row);
panel.add(sub('End'));
panel.add(endPicker.row);
panel.add(coverageNote);

panel.add(header('4. Months within that range'));
panel.add(monthModeSelect);
panel.add(monthRow);
panel.add(monthNote);
panel.add(infoToggle(monthInfoNote, 'why the window matters'));
panel.add(monthInfoNote);

panel.add(header('5. NDSI threshold'));
panel.add(ndsiSlider);
panel.add(infoToggle(ndsiNote, 'why 0 and not 0.4'));
panel.add(ndsiNote);

panel.add(header('6. Cloud and water masking'));
panel.add(cloudSelect);
panel.add(infoToggle(cloudNote, 'the trade each one makes'));
panel.add(cloudNote);
panel.add(sub('Drop scenes cloudier than (%)'));
panel.add(sceneCloudSlider);
panel.add(infoToggle(sceneCloudNote, 'what this does, and does not, do'));
panel.add(sceneCloudNote);
panel.add(cloudlessLabel);
panel.add(cloudlessSlider);
panel.add(csplusLabel);
panel.add(csplusSlider);
panel.add(sclPanel);
panel.add(fmaskPanel);
panel.add(infoToggle(classNote, 'why the snow class is not listed'));
panel.add(classNote);
panel.add(sub('Open water'));
panel.add(waterSelect);
panel.add(infoToggle(waterNote, 'which mask, and where the cut goes'));
panel.add(waterNote);

panel.add(header('7. Minimum clear observations'));
panel.add(minObsSlider);
panel.add(infoToggle(minObsNote, 'why a pixel is dropped instead'));
panel.add(minObsNote);

panel.add(header('8. Projection'));
panel.add(projectionSelect);
panel.add(customCrsBox);
panel.add(projectionNote);
panel.add(infoToggle(projectionInfoNote, 'two cautions'));
panel.add(projectionInfoNote);

panel.add(header('9. Output resolution'));
panel.add(resolutionSelect);
panel.add(infoToggle(resolutionNote, 'what changes at coarse resolutions'));
panel.add(resolutionNote);

panel.add(header('10. Speed'));
panel.add(sub('Draw the map at'));
panel.add(previewSelect);
panel.add(sub('Use'));
panel.add(subsampleSelect);
panel.add(previewNote);
panel.add(infoToggle(speedNote, 'what actually costs time'));
panel.add(speedNote);

panel.add(computeButton);
panel.add(runStatus);
panel.add(sceneCountLabel);

panel.add(header('Display'));
panel.add(displayMaxSelect);
panel.add(legendBar);
panel.add(legendTicks);
panel.add(infoToggle(displayNote, 'display only'));
panel.add(displayNote);
panel.add(inspectCheckbox);
panel.add(inspectPanel);

panel.add(header('Download'));
panel.add(fileNameBox);
panel.add(driveFolderBox);
panel.add(exportButton);
panel.add(exportStatus);
panel.add(infoToggle(exportNote, 'what lands in Drive'));
panel.add(exportNote);

ui.root.insert(0, panel);

syncProduct();
syncMonthControls();
syncProjection();
updateMonthNote();
updatePreviewNote();
setLegend(1);
