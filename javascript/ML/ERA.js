// modified from embedVphys1 to compare snodas and era5 one last time. the snake eats its tail and we never escape
// comparing embedding to physiography 1:1
// baird, 1/12/2026, last edited 4/20/26

/////////////////////////////////////
///////////// inputs ////////////////
/////////////////////////////////////
// basemaps
Map.setOptions('satellite');
// constant-color basemap for screenshot contrast
Map.addLayer(ee.Image.constant(1), {min: 0, max: 1, palette: ['black']}, 'Black Blanket', false); // blanket of constant color for contrast with predicted
// visualization palettes
var svis = {'min': 0, 'max': 4, palette: ['#000000','#0b1a3a','#123a7a','#1f5fbf','#4a90e2','#7ec8ff','#cfeeff','#ffffff']}; // snow depth visibility, blue to white

//// ROIs /////
// hand-drawn minimum common extent of lidar scenes in basin (ish... Quinn Brencher probably has better ones)
var roitb = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/tb_perim');
var roisj = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/sj_perim2'); // smaller perim for comp efficiency
var roikc = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/kc_perim');
var roiol = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/ol_perim');
var roirg = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/rg_perim');
var roier = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/er_multi');
var roibr = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/br_perim');
var roifr = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/fr_perim');
var roibs = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/bs_perim');
var roigt = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/gt_multi');
var roilc = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/lc_perim');
var roigm = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/gm_perim_20170208');
var roisb = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/sb_perim');
var roifa = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/fa_perim');
var roiff = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/ff_perim');
var roifs = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/fs_perim');
var roimc = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/mc_perim_l8');
var roims = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/ms_perim');

//// lake mask ////
// per state (limited to landsat tiles of interest currently). Created in arcGIS at 50m EPSG:5070 (WGS 84 default)
// rasterized national hydrography dataset - swamps, rivers, ice, and lakes masked
var lkwa = ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h003v001'); // olympic
var lkca = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h003v010'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h004v010'),
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h003v009')])
                              .mosaic(); // southern sierra. might need reprojecting after mosaic...
var lkid = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h006v005'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h007v005')])
                              .mosaic(); // central idaho
var lkut = ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h008v008'); // Wasatch 
var lkco = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h010v009'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h010v010'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h011v009'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h011v010')])
                              .mosaic(); // central colorado
    
//// snow cover frequency ////
// (# scenes w/ landsat canopy-adjusted FSCA > 10%) / (total clear scenes, apr-aug) 
// 30m, should be in EPSG:5070
var scfwa = ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v001_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')
                                .reproject({crs: 'EPSG:5070', scale: 30}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024})
                                .reproject({crs: 'EPSG:5070', scale: 50}).rename('scf');
var scfca = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h004v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'),
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v009_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')])
                                .mosaic().reproject({crs: 'EPSG:5070', scale: 30}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024})
                                .reproject({crs: 'EPSG:5070', scale: 50}).rename('scf'); // kings
var scfid = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h006v005_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h007v005_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')])
                                .mosaic().reproject({crs: 'EPSG:5070', scale: 30}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024})
                                .reproject({crs: 'EPSG:5070', scale: 50}).rename('scf'); // banner summit
var scfut = ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h008v008_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')
                                .reproject({crs: 'EPSG:5070', scale: 30}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024})
                                .reproject({crs: 'EPSG:5070', scale: 50}).rename('scf');
var scfco = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h010v009_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h010v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h011v009_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h011v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')])
                                .mosaic().reproject({crs: 'EPSG:5070', scale: 30}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024})
                                .reproject({crs: 'EPSG:5070', scale: 50}).rename('scf'); // colorado
var scfor = ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v004_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')
                                .reproject({crs: 'EPSG:5070', scale: 30}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024})
                                .reproject({crs: 'EPSG:5070', scale: 50}).rename('scf');

Map.addLayer(ee.ImageCollection.fromImages([scfwa, scfca, scfid, scfut, scfco, scfor]), {'min': 0.0, 'max': 0.9, 'palette': ['000000', 'AD0556', 'FFFFFF']}, "scf", false);


//// PRISM 1991-2020 Mean Monthly Temp - using Sturm's cooling degree month (CDM) ////
var tempCol = ee.ImageCollection('OREGONSTATE/PRISM/Norm91m').select('tmean').filterDate('2020-01-01', '2021-12-01');
var tempProj = tempCol.first().projection();

// Function to compute (10 - Tmean) where Tmean < 10, else 0
var deficitImages = tempCol.map(function(img) {
  var tmean = img;
  var deficit = ee.Image(10).subtract(tmean).max(0); // (10 - Tmean) but clamp to ≥ 0
  return deficit.copyProperties(img, img.propertyNames());
});

// Sum all months, interpolate and reproject to 50m
var cdmRaw = deficitImages.sum().reproject({crs: tempProj, scale: tempProj.nominalScale()});
var cdm = cdmRaw.rename('cdm').resample('bicubic').reproject({crs: 'EPSG:5070', scale: 50});
Map.addLayer(cdm, {min: 50, max: 200, palette: ['CB31EB', '001CAD', 'FFFFFF']}, 'CDM', false);


//// physiography ////
// dem and relative elevation compared to snodas
var dem_30 = (ee.Image('NASA/NASADEM_HGT/001').select('elevation'));
var dem = dem_30.reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:5070', scale: 50});
var sno = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first().rename('sno');
var sno_proj = sno.projection();
var sno_scale = sno_proj.nominalScale();
var sno_elev = dem_30.reduceResolution({
    reducer: ee.Reducer.mean(),
    bestEffort: false, // if too computationally costly and this evidently turns out to be not too influential, then use true
    maxPixels: 1024
  }).reproject({crs: sno_proj,scale: sno_scale});
var sno_elev_interp = sno_elev.resample('bicubic').reproject({crs: 'EPSG:5070', scale: 50});
var sno_relev = dem.subtract(sno_elev_interp).rename('srelev');
var era = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first();
var era_proj = era.projection();
var era_scale = era_proj.nominalScale();
var era_elev_500 = dem_30.reduceResolution({
    reducer: ee.Reducer.mean(),
    bestEffort: false, // if too computationally costly and this evidently turns out to be not too influential, then use true
    maxPixels: 1024
  }).reproject({crs: era_proj,scale: 500});
var era_elev = era_elev_500.reduceResolution({
    reducer: ee.Reducer.mean(),
    bestEffort: false, // if too computationally costly and this evidently turns out to be not too influential, then use true
    maxPixels: 1024
  }).reproject({crs: era_proj,scale: era_scale});
var era_elev_interp = era_elev.resample('bicubic').reproject({crs: 'EPSG:5070', scale: 50});
var era_relev = dem.subtract(era_elev_interp).rename('erelev');
Map.addLayer(sno_relev, {min: -1000, max: 1000, palette: ['0D2DFF', '2BA6FF', 'ffffff', 'FF4F4F', 'C40000']}, 'srelev', false);
Map.addLayer(era_relev, {min: -1000, max: 1000, palette: ['0D2DFF', '2BA6FF', 'ffffff', 'FF4F4F', 'C40000']}, 'erelev', false);

// northness
var pi = Math.PI;
var nt = ee.Terrain.slope(dem).multiply((ee.Terrain.aspect(dem).multiply(pi/180)).cos()).rename('nt');
Map.addLayer(nt, {min: -50, max: 50, palette: ['000000', 'ffffff']}, 'nt', false);

// eastness
var et = ee.Terrain.slope(dem).multiply((ee.Terrain.aspect(dem).multiply(pi/180)).sin()).rename('et');
Map.addLayer(et, {min: -50, max: 50, palette: ['000000', 'ffffff']}, 'et', false);

// tpi - 300m radius (from center of pixel = 2.5 pixels out from edge-ish)
var tpi = dem.subtract(
  dem.focal_mean({
    radius: 3,
  }).reproject({crs: 'EPSG:5070', scale: 50})).rename('tpi');
Map.addLayer(tpi, {min: -20, max: 20, palette: ['0D2DFF', '2BA6FF', 'ffffff', 'FF4F4F', 'C40000']}, 'tpi', false);

// forest cover, select based on year and reduce resolution from 30 to 50m
var tcCol = (ee.ImageCollection("USGS/NLCD_RELEASES/2023_REL/TCC/v2023-5")
          .select('NLCD_Percent_Tree_Canopy_Cover')
          .filter(ee.Filter.calendarRange(2003, 2023, 'year'))  
          .filter(ee.Filter.eq('study_area', 'CONUS'))); // not reprojected eiter - don't use
var tcProj = tcCol.first().projection();
var tc = tcCol.mean().setDefaultProjection(tcProj) // take mean for 2003-2023
             .rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:5070', scale: 50});
Map.addLayer(tc, {min: 0, max: 80, palette: ['ffffff', '#94CC8E', '#57B04F', '#387133', '#091208']}, 'tc', false);


//// GEE's embeddings //// 
// average over all available years (2017-2024). Selected 10 highest predictor importance-ish...
// projection dependent on UTM zone, so doing the unscientific thing and cheating and reprojecting first then upscaling
var embedBands = ['A02', 'A06', 'A11', 'A43', 'A59']; // subset of the subset for training and visualization,  
var embed = ee.ImageCollection("GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL").select(embedBands).mean()
                              .reproject({crs: 'EPSG:5070', scale: 10}).reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:5070', scale: 50});  
var embedVis = {min: -0.15, max: 0.15, palette: ['67001f', 'f7f7f7', '053061']};

// function to visualize each band separately
// embedBands.forEach(function(b) {Map.addLayer(embedRaw.select(b), embedVis, 'Embedding ' + b + 'Raw', false);}); // unprojected/upscaled bands
embedBands.forEach(function(b) {Map.addLayer(embed.select(b), embedVis, 'Embedding ' + b, false);});


//// lidar //// 
var ol20160208 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/WA/ASO_50M_SD_USWAOL_20160208").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roiol).updateMask(lkwa);
var ol20160329 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/WA/ASO_50M_SD_USWAOL_20160329").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roiol).updateMask(lkwa);
var tb20140323 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140323").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20140428 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140428").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20140527 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140527").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20140605 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140605").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150305 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150305").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150217 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150217").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca); // need to add respective models
var tb20150409 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150409").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150501 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150501").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150528 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150528").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160326 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160326").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160426 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160426").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160527 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160527").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160708 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160708").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190324 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190324").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190417 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190417").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190503 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190503").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190613 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190613").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roitb).updateMask(lkca);
var sj20170129 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20170129").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20170719 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20170719").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20180304 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20180304").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20180422 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20180422").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20180601 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20180601").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20190325 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20190325").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20190614 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20190614").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var sj20190713 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20190713").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisj).updateMask(lkca);
var kc20150403 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20150403").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var kc20150426 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20150426").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var kc20150531 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20150531").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var kc20180426 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20180426").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var kc20190316 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20190316").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var kc20190427 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20190427").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var kc20190608 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20190608").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roikc).updateMask(lkca);
var rg20150407 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCORG_20150407").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roirg).updateMask(lkco);
var rg20150602 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCORG_20150602").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roirg).updateMask(lkco);
var rg20160403 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCORG_20160403").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roirg).updateMask(lkco);
var er20180331 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20180331").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roier).updateMask(lkco);
var er20180524 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20180524").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roier).updateMask(lkco);
var er20190407 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20190407").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roier).updateMask(lkco);
var er20190610 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20190610").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roier).updateMask(lkco);
var br20190624 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOBR_20190624").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roibr).updateMask(lkco);
var br20190419 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOBR_20190419").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roibr).updateMask(lkco);
var gt20180330 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGT_20180330").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roigt).updateMask(lkco);
var gt20190408 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGT_20190408").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roigt).updateMask(lkco);
var gt20190609 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGT_20190609").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roigt).updateMask(lkco);
var fr20200211 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USCOFR_20200211_20200211").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roifr).updateMask(lkco);
var fr20210319 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USCOFR_20210319_20210320").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roifr).updateMask(lkco);
var bs20200218 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USIDBS_20200218_20200219").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roibs).updateMask(lkid);
var bs20210315 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USIDBS_20210315_20210315").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roibs).updateMask(lkid);
var lc20210318 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USUTLC_20210318_20210318").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roilc).updateMask(lkut);
var gm20170208 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGM_20170208").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roigm).updateMask(lkco);
var sb20170208 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOSB_20170208").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisb).updateMask(lkco);
// var fa20030408 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CLPX_50M_SD_USCOFA_20030408").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roifa).updateMask(lkco); 
// var ff20030408 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CLPX_50M_SD_USCOFF_20030408").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roiff).updateMask(lkco);
// var fs20030408 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CLPX_50M_SD_USCOFS_20030408").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roifs).updateMask(lkco);
var mc20250501 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/OR/ASO_50M_SD_USORMC_20250501").rename('lsd').reproject({crs: 'EPSG:5070', scale: 50}).clip(roimc);

// Map.addLayer(ff20030408, {min: 0, max: 2, palette: ["202fff","ffffff","5fbe26"]}, 'ff', false);

//// SNODAS //// 
// bicubic interpolation and clamping negative values to 0
var sno20030408 = ee.Image.constant(1); // need as placeholder for workflow, but out of date range (>20031001)
var sno20160208 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20160329 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-03-29', '2016-03-30')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20140323 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-03-23', '2014-03-24')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20140428 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-04-28', '2014-04-29')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20140527 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-05-27', '2014-05-28')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20140605 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-06-05', '2014-06-06')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150217 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-02-17', '2015-02-18')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150305 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-03-05', '2015-03-06')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150409 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-09', '2015-04-10')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150501 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-05-01', '2015-05-02')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150528 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-05-28', '2015-05-29')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20160326 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-03-26', '2016-03-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20160426 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-04-26', '2016-04-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20160527 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-05-27', '2016-05-28')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20160708 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-07-08', '2016-07-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190324 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-03-24', '2019-03-25')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190417 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-17', '2019-04-18')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190503 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-05-03', '2019-05-04')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190613 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-13', '2019-06-14')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20170129 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2017-01-29', '2017-01-30')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20170719 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2017-07-19', '2017-07-20')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180304 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-03-04', '2018-03-05')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180422 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-04-22', '2018-04-23')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180601 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-06-01', '2018-06-02')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190325 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-03-25', '2019-03-26')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190614 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-14', '2019-06-15')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190713 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-07-13', '2019-07-14')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150403 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-03', '2015-04-04')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150426 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-26', '2015-04-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150531 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-05-31', '2015-06-01')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180426 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-04-26', '2018-04-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190316 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-03-16', '2019-03-17')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190427 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-27', '2019-04-28')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190608 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-08', '2019-06-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150407 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-07', '2015-04-08')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20150602 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-06-02', '2015-06-03')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20160403 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-04-03', '2016-04-04')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180331 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-03-31', '2018-04-01')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180524 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-05-24', '2018-05-25')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190407 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-07', '2019-04-08')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190610 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-10', '2019-06-11')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190624 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-24', '2019-06-25')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190419 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-19', '2019-04-20')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20180330 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-03-30', '2018-03-31')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190408 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-08', '2019-04-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20190609 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-09', '2019-06-10')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20200211 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2020-02-11', '2020-02-12')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20210319 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2021-03-19', '2021-03-20')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20200218 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2020-02-18', '2020-02-19')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20210315 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2021-03-15', '2021-03-16')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20210318 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2021-03-18', '2021-03-19')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20170208 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2017-02-08', '2017-02-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var sno20250501 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2025-05-01', '2025-05-02')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});

//// ERA5-Land Hourly //// 
// Same treatment as SNODAS
var era20030408 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2003-04-08', '2003-04-09')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160208 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160329 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-03-29', '2016-03-30')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20140323 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2014-03-23', '2014-03-24')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20140428 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2014-04-28', '2014-04-29')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20140527 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2014-05-27', '2014-05-28')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20140605 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2014-06-05', '2014-06-06')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150217 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-02-17', '2015-02-18')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150305 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-03-05', '2015-03-06')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150409 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-04-09', '2015-04-10')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150501 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-05-01', '2015-05-02')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150528 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-05-28', '2015-05-29')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160326 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-03-26', '2016-03-27')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160426 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-04-26', '2016-04-27')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160527 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-05-27', '2016-05-28')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160708 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-07-08', '2016-07-09')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190324 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-03-24', '2019-03-25')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190417 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-04-17', '2019-04-18')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190503 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-05-03', '2019-05-04')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190613 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-06-13', '2019-06-14')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20170129 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2017-01-29', '2017-01-30')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20170719 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2017-07-19', '2017-07-20')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180304 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-03-04', '2018-03-05')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180422 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-04-22', '2018-04-23')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180601 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-06-01', '2018-06-02')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190325 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-03-25', '2019-03-26')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190614 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-06-14', '2019-06-15')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190713 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-07-13', '2019-07-14')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150403 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-04-03', '2015-04-04')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150426 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-04-26', '2015-04-27')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150531 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-05-31', '2015-06-01')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180426 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-04-26', '2018-04-27')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190316 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-03-16', '2019-03-17')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190427 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-04-27', '2019-04-28')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190608 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-06-08', '2019-06-09')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150407 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-04-07', '2015-04-08')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20150602 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2015-06-02', '2015-06-03')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20160403 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-04-03', '2016-04-04')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180331 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-03-31', '2018-04-01')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180524 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-05-24', '2018-05-25')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190407 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-04-07', '2019-04-08')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190610 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-06-10', '2019-06-11')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190624 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-06-24', '2019-06-25')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190419 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-04-19', '2019-04-20')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20180330 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2018-03-30', '2018-03-31')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190408 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-04-08', '2019-04-09')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20190609 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-06-09', '2019-06-10')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20200211 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2020-02-11', '2020-02-12')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20210319 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2021-03-19', '2021-03-20')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20200218 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2020-02-18', '2020-02-19')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20210315 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2021-03-15', '2021-03-16')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20210318 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2021-03-18', '2021-03-19')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20170208 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2017-02-08', '2017-02-09')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});
var era20250501 = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2025-05-01', '2025-05-02')).first().rename('era').resample('bicubic').max(0).reproject({crs: 'EPSG:5070', scale: 50});

Map.addLayer(ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2019-04-08', '2019-04-09')).first().rename('era'), svis, 'era 20160426', false);

// turn into img collection with era
var col20160208 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((ol20160208.divide(era20160208).rename('elsd'))).addBands((ol20160208.divide(sno20160208).rename('slsd'))).addBands(scfwa).addBands(era20160208).addBands(sno20160208).clip(roiol);
var col20160329 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((ol20160329.divide(era20160329).rename('elsd'))).addBands((ol20160329.divide(sno20160329).rename('slsd'))).addBands(scfwa).addBands(era20160329).addBands(sno20160329).clip(roiol);
var ctb20140323 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20140323.divide(era20140323).rename('elsd'))).addBands((tb20140323.divide(sno20140323).rename('slsd'))).addBands(scfca).addBands(era20140323).addBands(sno20140323).clip(roitb);
var ctb20140428 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20140428.divide(era20140428).rename('elsd'))).addBands((tb20140428.divide(sno20140428).rename('slsd'))).addBands(scfca).addBands(era20140428).addBands(sno20140428).clip(roitb);
var ctb20140527 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20140527.divide(era20140527).rename('elsd'))).addBands((tb20140527.divide(sno20140527).rename('slsd'))).addBands(scfca).addBands(era20140527).addBands(sno20140527).clip(roitb);
var ctb20140605 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20140605.divide(era20140605).rename('elsd'))).addBands((tb20140605.divide(sno20140605).rename('slsd'))).addBands(scfca).addBands(era20140605).addBands(sno20140605).clip(roitb);
var ctb20150217 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20150217.divide(era20150217).rename('elsd'))).addBands((tb20150217.divide(sno20150217).rename('slsd'))).addBands(scfca).addBands(era20150217).addBands(sno20150217).clip(roitb);
var ctb20150305 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20150305.divide(era20150305).rename('elsd'))).addBands((tb20150305.divide(sno20150305).rename('slsd'))).addBands(scfca).addBands(era20150305).addBands(sno20150305).clip(roitb);
var ctb20150409 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20150409.divide(era20150409).rename('elsd'))).addBands((tb20150409.divide(sno20150409).rename('slsd'))).addBands(scfca).addBands(era20150409).addBands(sno20150409).clip(roitb);
var ctb20150501 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20150501.divide(era20150501).rename('elsd'))).addBands((tb20150501.divide(sno20150501).rename('slsd'))).addBands(scfca).addBands(era20150501).addBands(sno20150501).clip(roitb);
var ctb20150528 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20150528.divide(era20150528).rename('elsd'))).addBands((tb20150528.divide(sno20150528).rename('slsd'))).addBands(scfca).addBands(era20150528).addBands(sno20150528).clip(roitb);
var ctb20160326 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20160326.divide(era20160326).rename('elsd'))).addBands((tb20160326.divide(sno20160326).rename('slsd'))).addBands(scfca).addBands(era20160326).addBands(sno20160326).clip(roitb);
var ctb20160426 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20160426.divide(era20160426).rename('elsd'))).addBands((tb20160426.divide(sno20160426).rename('slsd'))).addBands(scfca).addBands(era20160426).addBands(sno20160426).clip(roitb);
var ctb20160527 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20160527.divide(era20160527).rename('elsd'))).addBands((tb20160527.divide(sno20160527).rename('slsd'))).addBands(scfca).addBands(era20160527).addBands(sno20160527).clip(roitb);
var ctb20160708 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20160708.divide(era20160708).rename('elsd'))).addBands((tb20160708.divide(sno20160708).rename('slsd'))).addBands(scfca).addBands(era20160708).addBands(sno20160708).clip(roitb);
var ctb20190324 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20190324.divide(era20190324).rename('elsd'))).addBands((tb20190324.divide(sno20190324).rename('slsd'))).addBands(scfca).addBands(era20190324).addBands(sno20190324).clip(roitb);
var ctb20190417 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20190417.divide(era20190417).rename('elsd'))).addBands((tb20190417.divide(sno20190417).rename('slsd'))).addBands(scfca).addBands(era20190417).addBands(sno20190417).clip(roitb);
var ctb20190503 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20190503.divide(era20190503).rename('elsd'))).addBands((tb20190503.divide(sno20190503).rename('slsd'))).addBands(scfca).addBands(era20190503).addBands(sno20190503).clip(roitb);
var ctb20190613 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((tb20190613.divide(era20190613).rename('elsd'))).addBands((tb20190613.divide(sno20190613).rename('slsd'))).addBands(scfca).addBands(era20190613).addBands(sno20190613).clip(roitb);
var csj20170129 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20170129.divide(era20170129).rename('elsd'))).addBands((sj20170129.divide(sno20170129).rename('slsd'))).addBands(scfca).addBands(era20170129).addBands(sno20170129).clip(roisj);
var csj20170719 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20170719.divide(era20170719).rename('elsd'))).addBands((sj20170719.divide(sno20170719).rename('slsd'))).addBands(scfca).addBands(era20170719).addBands(sno20170719).clip(roisj);
var csj20180304 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20180304.divide(era20180304).rename('elsd'))).addBands((sj20180304.divide(sno20180304).rename('slsd'))).addBands(scfca).addBands(era20180304).addBands(sno20180304).clip(roisj);
var csj20180422 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20180422.divide(era20180422).rename('elsd'))).addBands((sj20180422.divide(sno20180422).rename('slsd'))).addBands(scfca).addBands(era20180422).addBands(sno20180422).clip(roisj);
var csj20180601 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20180601.divide(era20180601).rename('elsd'))).addBands((sj20180601.divide(sno20180601).rename('slsd'))).addBands(scfca).addBands(era20180601).addBands(sno20180601).clip(roisj);
var csj20190325 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20190325.divide(era20190325).rename('elsd'))).addBands((sj20190325.divide(sno20190325).rename('slsd'))).addBands(scfca).addBands(era20190325).addBands(sno20190325).clip(roisj);
var csj20190614 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20190614.divide(era20190614).rename('elsd'))).addBands((sj20190614.divide(sno20190614).rename('slsd'))).addBands(scfca).addBands(era20190614).addBands(sno20190614).clip(roisj);
var csj20190713 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sj20190713.divide(era20190713).rename('elsd'))).addBands((sj20190713.divide(sno20190713).rename('slsd'))).addBands(scfca).addBands(era20190713).addBands(sno20190713).clip(roisj);
var ckc20150403 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20150403.divide(era20150403).rename('elsd'))).addBands((kc20150403.divide(sno20150403).rename('slsd'))).addBands(scfca).addBands(era20150403).addBands(sno20150403).clip(roikc);
var ckc20150426 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20150426.divide(era20150426).rename('elsd'))).addBands((kc20150426.divide(sno20150426).rename('slsd'))).addBands(scfca).addBands(era20150426).addBands(sno20150426).clip(roikc);
var ckc20150531 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20150531.divide(era20150531).rename('elsd'))).addBands((kc20150531.divide(sno20150531).rename('slsd'))).addBands(scfca).addBands(era20150531).addBands(sno20150531).clip(roikc);
var ckc20180426 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20180426.divide(era20180426).rename('elsd'))).addBands((kc20180426.divide(sno20180426).rename('slsd'))).addBands(scfca).addBands(era20180426).addBands(sno20180426).clip(roikc);
var ckc20190316 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20190316.divide(era20190316).rename('elsd'))).addBands((kc20190316.divide(sno20190316).rename('slsd'))).addBands(scfca).addBands(era20190316).addBands(sno20190316).clip(roikc);
var ckc20190427 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20190427.divide(era20190427).rename('elsd'))).addBands((kc20190427.divide(sno20190427).rename('slsd'))).addBands(scfca).addBands(era20190427).addBands(sno20190427).clip(roikc);
var ckc20190608 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((kc20190608.divide(era20190608).rename('elsd'))).addBands((kc20190608.divide(sno20190608).rename('slsd'))).addBands(scfca).addBands(era20190608).addBands(sno20190608).clip(roikc);
var crg20150407 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((rg20150407.divide(era20150407).rename('elsd'))).addBands((rg20150407.divide(sno20150407).rename('slsd'))).addBands(scfco).addBands(era20150407).addBands(sno20150407).clip(roirg);
var crg20150602 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((rg20150602.divide(era20150602).rename('elsd'))).addBands((rg20150602.divide(sno20150602).rename('slsd'))).addBands(scfco).addBands(era20150602).addBands(sno20150602).clip(roirg);
var crg20160403 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((rg20160403.divide(era20160403).rename('elsd'))).addBands((rg20160403.divide(sno20160403).rename('slsd'))).addBands(scfco).addBands(era20160403).addBands(sno20160403).clip(roirg);
var cer20180331 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((er20180331.divide(era20180331).rename('elsd'))).addBands((er20180331.divide(sno20180331).rename('slsd'))).addBands(scfco).addBands(era20180331).addBands(sno20180331).clip(roier);
var cer20180524 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((er20180524.divide(era20180524).rename('elsd'))).addBands((er20180524.divide(sno20180524).rename('slsd'))).addBands(scfco).addBands(era20180524).addBands(sno20180524).clip(roier);
var cer20190407 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((er20190407.divide(era20190407).rename('elsd'))).addBands((er20190407.divide(sno20190407).rename('slsd'))).addBands(scfco).addBands(era20190407).addBands(sno20190407).clip(roier);
var cer20190610 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((er20190610.divide(era20190610).rename('elsd'))).addBands((er20190610.divide(sno20190610).rename('slsd'))).addBands(scfco).addBands(era20190610).addBands(sno20190610).clip(roier);
var cbr20190624 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((br20190624.divide(era20190624).rename('elsd'))).addBands((br20190624.divide(sno20190624).rename('slsd'))).addBands(scfco).addBands(era20190624).addBands(sno20190624).clip(roibr);
var cbr20190419 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((br20190419.divide(era20190419).rename('elsd'))).addBands((br20190419.divide(sno20190419).rename('slsd'))).addBands(scfco).addBands(era20190419).addBands(sno20190419).clip(roibr);
var cgt20180330 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((gt20180330.divide(era20180330).rename('elsd'))).addBands((gt20180330.divide(sno20180330).rename('slsd'))).addBands(scfco).addBands(era20180330).addBands(sno20180330).clip(roigt);
var cgt20190408 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((gt20190408.divide(era20190408).rename('elsd'))).addBands((gt20190408.divide(sno20190408).rename('slsd'))).addBands(scfco).addBands(era20190408).addBands(sno20190408).clip(roigt);
var cgt20190609 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((gt20190609.divide(era20190609).rename('elsd'))).addBands((gt20190609.divide(sno20190609).rename('slsd'))).addBands(scfco).addBands(era20190609).addBands(sno20190609).clip(roigt);
var cfr20200211 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((fr20200211.divide(era20200211).rename('elsd'))).addBands((fr20200211.divide(sno20200211).rename('slsd'))).addBands(scfco).addBands(era20200211).addBands(sno20200211).clip(roifr);
var cfr20210319 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((fr20210319.divide(era20210319).rename('elsd'))).addBands((fr20210319.divide(sno20210319).rename('slsd'))).addBands(scfco).addBands(era20210319).addBands(sno20210319).clip(roifr);
var cbs20200218 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((bs20200218.divide(era20200218).rename('elsd'))).addBands((bs20200218.divide(sno20200218).rename('slsd'))).addBands(scfid).addBands(era20200218).addBands(sno20200218).clip(roibs);
var cbs20210315 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((bs20210315.divide(era20210315).rename('elsd'))).addBands((bs20210315.divide(sno20210315).rename('slsd'))).addBands(scfid).addBands(era20210315).addBands(sno20210315).clip(roibs);
var clc20210318 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((lc20210318.divide(era20210318).rename('elsd'))).addBands((lc20210318.divide(sno20210318).rename('slsd'))).addBands(scfut).addBands(era20210318).addBands(sno20210318).clip(roilc);
var cgm20170208 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((gm20170208.divide(era20170208).rename('elsd'))).addBands((gm20170208.divide(sno20170208).rename('slsd'))).addBands(scfco).addBands(era20170208).addBands(sno20170208).clip(roigm);
var csb20170208 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((sb20170208.divide(era20170208).rename('elsd'))).addBands((sb20170208.divide(sno20170208).rename('slsd'))).addBands(scfco).addBands(era20170208).addBands(sno20170208).clip(roisb);
// var cfa20030408 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((fa20030408.divide(era20030408).rename('elsd'))).addBands((fa20030408.divide(sno20030408).rename('slsd'))).addBands(scfco).addBands(era20030408).addBands(sno20030408).clip(roifa);
// var cff20030408 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((ff20030408.divide(era20030408).rename('elsd'))).addBands((ff20030408.divide(sno20030408).rename('slsd'))).addBands(scfco).addBands(era20030408).addBands(sno20030408).clip(roiff);
// var cfs20030408 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((fs20030408.divide(era20030408).rename('elsd'))).addBands((fs20030408.divide(sno20030408).rename('slsd'))).addBands(scfco).addBands(era20030408).addBands(sno20030408).clip(roifs);
var cmc20250501 = embed.addBands(tc).addBands(tpi).addBands(et).addBands(nt).addBands(era_relev).addBands(sno_relev).addBands(cdm).addBands((mc20250501.divide(era20250501).rename('elsd'))).addBands((mc20250501.divide(sno20250501).rename('slsd'))).addBands(scfor).addBands(era20250501).addBands(sno20250501).clip(roimc);

Map.addLayer(ctb20160326.select('tc'), {min: 0, max: 2, palette: ["202fff","ffffff","5fbe26"]}, 'tc', false);
Map.addLayer(ctb20160326.select('elsd'), {min: 0, max: 2, palette: ['67001f', 'f7f7f7', '053061']}, 'rsd', false);
Map.addLayer(ctb20160326.select('era'), svis, 'sd', false);

// //// training points - saved as asset and commented. factor to 9-10k points/scene, randomly subsampled with varying seeds per basin ////
// var ptsol20160208 = col20160208.sample({region: roiol, scale: 50, factor: 0.010, seed: 0,geometries: true});
// var ptsol20160329 = col20160329.sample({region: roiol, scale: 50, factor: 0.010, seed: 1,geometries: true});
// var ptstb20140323 = ctb20140323.sample({region: roitb, scale: 50, factor: 0.025, seed: 0,geometries: true});
// var ptstb20140428 = ctb20140428.sample({region: roitb, scale: 50, factor: 0.025, seed: 1,geometries: true});
// var ptstb20140527 = ctb20140527.sample({region: roitb, scale: 50, factor: 0.025, seed: 2,geometries: true});
// var ptstb20150217 = ctb20150217.sample({region: roitb, scale: 50, factor: 0.025, seed: 3,geometries: true});
// var ptstb20150305 = ctb20150305.sample({region: roitb, scale: 50, factor: 0.025, seed: 4,geometries: true});
// var ptstb20150501 = ctb20150501.sample({region: roitb, scale: 50, factor: 0.025, seed: 5,geometries: true});
// var ptstb20160326 = ctb20160326.sample({region: roitb, scale: 50, factor: 0.025, seed: 6,geometries: true});
// var ptstb20160426 = ctb20160426.sample({region: roitb, scale: 50, factor: 0.025, seed: 7,geometries: true});
// var ptstb20160527 = ctb20160527.sample({region: roitb, scale: 50, factor: 0.025, seed: 8,geometries: true});
// var ptstb20190417 = ctb20190503.sample({region: roitb, scale: 50, factor: 0.025, seed: 9,geometries: true});
// var ptstb20190503 = ctb20190503.sample({region: roitb, scale: 50, factor: 0.025, seed:10,geometries: true});
// var ptskc20150403 = ckc20150403.sample({region: roikc, scale: 50, factor: 0.040, seed: 0,geometries: true});
// var ptskc20180426 = ckc20180426.sample({region: roikc, scale: 50, factor: 0.040, seed: 1,geometries: true});
// var ptskc20190316 = ckc20190316.sample({region: roikc, scale: 50, factor: 0.040, seed: 2,geometries: true});
// var ptskc20190427 = ckc20190427.sample({region: roikc, scale: 50, factor: 0.040, seed: 3,geometries: true});
// var ptsrg20150407 = crg20150407.sample({region: roirg, scale: 50, factor: 0.015, seed: 0,geometries: true});
// var ptsrg20150602 = crg20150602.sample({region: roirg, scale: 50, factor: 0.015, seed: 1,geometries: true});
// var ptsrg20160403 = crg20160403.sample({region: roirg, scale: 50, factor: 0.015, seed: 2,geometries: true});
// var ptsgt20180330 = cgt20180330.sample({region: roigt, scale: 50, factor: 0.040, seed: 0,geometries: true});
// var ptsgt20190408 = cgt20190408.sample({region: roigt, scale: 50, factor: 0.040, seed: 1,geometries: true});
// var ptsgt20190609 = cgt20190609.sample({region: roigt, scale: 50, factor: 0.040, seed: 2,geometries: true});

// // save the points //
// // Define the asset export parameters, training and validation
// var exptr01 = {collection: ptsol20160208, description: 'ptsol20160208', assetId: 'train/eraSno/ptsol20160208', overwrite: true};
// var exptr02 = {collection: ptsol20160329, description: 'ptsol20160329', assetId: 'train/eraSno/ptsol20160329', overwrite: true};
// var exptr03 = {collection: ptstb20140323, description: 'ptstb20140323', assetId: 'train/eraSno/ptstb20140323', overwrite: true};
// var exptr04 = {collection: ptstb20140428, description: 'ptstb20140428', assetId: 'train/eraSno/ptstb20140428', overwrite: true};
// var exptr05 = {collection: ptstb20140527, description: 'ptstb20140527', assetId: 'train/eraSno/ptstb20140527', overwrite: true};
// var exptr06 = {collection: ptstb20150217, description: 'ptstb20150217', assetId: 'train/eraSno/ptstb20150217', overwrite: true};
// var exptr07 = {collection: ptstb20150305, description: 'ptstb20150305', assetId: 'train/eraSno/ptstb20150305', overwrite: true};
// var exptr08 = {collection: ptstb20150501, description: 'ptstb20150501', assetId: 'train/eraSno/ptstb20150501', overwrite: true};
// var exptr09 = {collection: ptstb20160326, description: 'ptstb20160326', assetId: 'train/eraSno/ptstb20160326', overwrite: true};
// var exptr10 = {collection: ptstb20160426, description: 'ptstb20160426', assetId: 'train/eraSno/ptstb20160426', overwrite: true};
// var exptr11 = {collection: ptstb20160527, description: 'ptstb20160527', assetId: 'train/eraSno/ptstb20160527', overwrite: true};
// var exptr12 = {collection: ptstb20190417, description: 'ptstb20190417', assetId: 'train/eraSno/ptstb20190417', overwrite: true};
// var exptr13 = {collection: ptstb20190503, description: 'ptstb20190503', assetId: 'train/eraSno/ptstb20190503', overwrite: true};
// var exptr14 = {collection: ptskc20150403, description: 'ptskc20150403', assetId: 'train/eraSno/ptskc20150403', overwrite: true};
// var exptr15 = {collection: ptskc20180426, description: 'ptskc20180426', assetId: 'train/eraSno/ptskc20180426', overwrite: true};
// var exptr16 = {collection: ptskc20190316, description: 'ptskc20190316', assetId: 'train/eraSno/ptskc20190316', overwrite: true};
// var exptr17 = {collection: ptskc20190427, description: 'ptskc20190427', assetId: 'train/eraSno/ptskc20190427', overwrite: true};
// var exptr18 = {collection: ptsrg20150407, description: 'ptsrg20150407', assetId: 'train/eraSno/ptsrg20150407', overwrite: true};
// var exptr19 = {collection: ptsrg20150602, description: 'ptsrg20150602', assetId: 'train/eraSno/ptsrg20150602', overwrite: true};
// var exptr20 = {collection: ptsrg20160403, description: 'ptsrg20160403', assetId: 'train/eraSno/ptsrg20160403', overwrite: true};
// var exptr21 = {collection: ptsgt20180330, description: 'ptsgt20180330', assetId: 'train/eraSno/ptsgt20180330', overwrite: true};
// var exptr22 = {collection: ptsgt20190408, description: 'ptsgt20190408', assetId: 'train/eraSno/ptsgt20190408', overwrite: true};
// var exptr23 = {collection: ptsgt20190609, description: 'ptsgt20190609', assetId: 'train/eraSno/ptsgt20190609', overwrite: true};


// // Export the FeatureCollections to Earth Engine asset
// Export.table.toAsset(exptr01);
// Export.table.toAsset(exptr02);
// Export.table.toAsset(exptr03);
// Export.table.toAsset(exptr04);
// Export.table.toAsset(exptr05);
// Export.table.toAsset(exptr06);
// Export.table.toAsset(exptr07);
// Export.table.toAsset(exptr08);
// Export.table.toAsset(exptr09);
// Export.table.toAsset(exptr10);
// Export.table.toAsset(exptr11);
// Export.table.toAsset(exptr12);
// Export.table.toAsset(exptr13);
// Export.table.toAsset(exptr14);
// Export.table.toAsset(exptr15);
// Export.table.toAsset(exptr16);
// Export.table.toAsset(exptr17);
// Export.table.toAsset(exptr18);
// Export.table.toAsset(exptr19);
// Export.table.toAsset(exptr20);
// Export.table.toAsset(exptr21);
// Export.table.toAsset(exptr22);
// Export.table.toAsset(exptr23);


// // /////////////////////
// //// RF training ////
// /////////////////////
// // load training points, add random value column
// var pt_ol20160208 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsol20160208").randomColumn();
// var pt_ol20160329 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsol20160329").randomColumn();
// var pt_tb20140323 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20140323").randomColumn();
// var pt_tb20140428 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20140428").randomColumn();
// var pt_tb20140527 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20140527").randomColumn();
// var pt_tb20150217 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20150217").randomColumn();
// var pt_tb20150305 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20150305").randomColumn();
// var pt_tb20150501 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20150501").randomColumn();
// var pt_tb20160326 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20160326").randomColumn();
// var pt_tb20160426 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20160426").randomColumn();
// var pt_tb20160527 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20160527").randomColumn();
// var pt_tb20190417 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20190417").randomColumn();
// var pt_tb20190503 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptstb20190503").randomColumn();
// var pt_kc20150403 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptskc20150403").randomColumn();
// var pt_kc20180426 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptskc20180426").randomColumn();
// var pt_kc20190316 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptskc20190316").randomColumn();
// var pt_kc20190427 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptskc20190427").randomColumn();
// var pt_rg20150407 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsrg20150407").randomColumn();
// var pt_rg20150602 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsrg20150602").randomColumn();
// var pt_rg20160403 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsrg20160403").randomColumn();
// var pt_gt20180330 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsgt20180330").randomColumn();
// var pt_gt20190408 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsgt20190408").randomColumn();
// var pt_gt20190609 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/eraSno/ptsgt20190609").randomColumn();

// // // combine all scenes, subset to CO and CA for regional analysis
// // var tpts = ee.FeatureCollection([pt_ol20160208,pt_tb20150305,pt_tb20190503,pt_rg20150602,
// //                                   pt_ol20160329,pt_tb20150501,pt_kc20150403,pt_rg20160403,
// //                                   pt_tb20140323,pt_tb20160326,pt_kc20180426,pt_gt20180330,
// //                                   pt_tb20140428,pt_tb20160426,pt_kc20190316,pt_gt20190408,
// //                                   pt_tb20140527,pt_tb20160527,pt_kc20190427,pt_gt20190609,
// //                                   pt_tb20150217,pt_tb20190417,pt_rg20150407]).flatten()
// var tpts = ee.FeatureCollection([pt_tb20150305,pt_tb20190503,
//                                 pt_tb20150501,pt_kc20150403,
//                                 pt_tb20140323,pt_tb20160326,pt_kc20180426,
//                                 pt_tb20140428,pt_tb20160426,pt_kc20190316,
//                                 pt_tb20140527,pt_tb20160527,pt_kc20190427,
//                                 pt_tb20150217,pt_tb20190417]).flatten() // sierra
// // var tpts = ee.FeatureCollection([pt_gt20190609]).flatten() // single basin                                 
// // var tpts = ee.FeatureCollection([pt_rg20150602,
// //                                   pt_rg20160403,
// //                                   pt_gt20180330,
// //                                   pt_gt20190408,
// //                                   pt_gt20190609,
// //                                   pt_rg20150407]).flatten()               // rockies                   
//       // .filter(ee.Filter.lt('elsd', 12)) // filter out super extreme values for balanced training (ruins multiplicative voting scheme i think)
//       .filter(ee.Filter.notNull(['A02', 'A06', 'A11', 'A43', 'A59', 'nt', 'et', 'erelev', 'srelev', 'tpi', 'tc', 'scf', 'era', 'cdm'])); // this line prob not necessary as filtered during .sample()

// // print(ui.Chart.feature.histogram(tpts, 'cdm'));
// // print(ui.Chart.feature.histogram(tpts, 'elsd'));

// //// stratified sample by relative sd with user bins to try to make less biased and filter out large values, hope to bias slightly high ///
// var bins = [
//   {min: 0.01, max: 0.50},
//   {min: 0.50, max: 1.00},
//   {min: 1.00, max: 1.50},
//   {min: 1.50, max: 12.0}, 
// ];

// var pt_samp = [];  // to store sampled featureCollections
// for (var i = 0; i < bins.length; i++) {
//   var range = bins[i];
//   var binSample = tpts
//     .filter(ee.Filter.gte('elsd', range.min))
//     .filter(ee.Filter.lt('elsd', range.max))
//     .sort('random', true)
//     .limit(30000);
//   pt_samp.push(binSample);
// }

// var tpts_strat = ee.FeatureCollection(pt_samp).flatten();
// print(ui.Chart.feature.histogram(tpts_strat, 'elsd'));
// // print(ui.Chart.feature.histogram(tpts_strat, 'slsd'));
// // print(ee.Number(tpts_strat.reduceColumns({reducer: ee.Reducer.mean(),selectors: ['elsd']}))); // mean relative sd going in
// // print(ui.Chart.feature.histogram(tpts_strat, 'A02'));
// // print(ui.Chart.feature.histogram(tpts_strat, 'relev'));
// // print(ui.Chart.feature.histogram(tpts_strat, 'tpi'));
// // print(ui.Chart.feature.histogram(tpts_strat, 'A59'));

// print("strat samp size", tpts_strat.size()); 
// // // print("samples with 0 snow depth r", tpts_strat_r.filter(ee.Filter.eq('lsd', 0)).size())

// //// RFR training ////
// var rf = ee.Classifier.smileRandomForest({
//   numberOfTrees: 100,
//   variablesPerSplit: 3,
//   minLeafPopulation: 10,
//   // maxNodes: 100,
//   bagFraction: 0.632,
//   seed: 0
//   })
  
//   .setOutputMode('REGRESSION')
//   .train({
//     features: tpts_strat,
//     classProperty: 'elsd',
//     inputProperties: ['A02', 'A06', 'A11', 'A43', 'A59', 'scf', 'era', 'cdm']});
// // 'scf', 'era', 'cdm'
// // 'A02', 'A06', 'A11', 'A43', 'A59', 
// // 'nt', 'et', 'erelev', 'tpi', 'tc',
// var info_rf = rf.explain();
// var oobError = info_rf.get('outOfBagErrorEstimate');
// var importance = ee.Dictionary(info_rf.get('importance'));
// // print('RF regressor info:', info_rf);

// // // save rf since exceeds memory limit
// // var rf_save = Export.classifier.toAsset(rf, "ERA_RF_ALL", "RF/snoAll_0414");


///////////////////////////
///// apply regression ////
///////////////////////////
// load rf file
var rf = ee.Classifier.load('projects/ee-baird-a-quinn/assets/RF/ERA_4_14_finalMaybe');

var psj20170129 = csj20170129.classify(rf).multiply(csj20170129.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20170129).addBands(csj20170129.select('era')).addBands(csj20170129.select('sno')); // csj20170129.classify(rf).multiply 
var psj20170719 = csj20170719.classify(rf).multiply(csj20170719.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20170719).addBands(csj20170719.select('era')).addBands(csj20170719.select('sno')); // csj20170719.classify(rf).multiply 
var psj20180304 = csj20180304.classify(rf).multiply(csj20180304.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20180304).addBands(csj20180304.select('era')).addBands(csj20180304.select('sno')); // csj20180304.classify(rf).multiply 
var psj20180422 = csj20180422.classify(rf).multiply(csj20180422.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20180422).addBands(csj20180422.select('era')).addBands(csj20180422.select('sno')); // csj20180422.classify(rf).multiply 
var psj20180601 = csj20180601.classify(rf).multiply(csj20180601.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20180601).addBands(csj20180601.select('era')).addBands(csj20180601.select('sno')); // csj20180601.classify(rf).multiply 
var psj20190325 = csj20190325.classify(rf).multiply(csj20190325.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20190325).addBands(csj20190325.select('era')).addBands(csj20190325.select('sno')); // csj20190325.classify(rf).multiply 
var psj20190614 = csj20190614.classify(rf).multiply(csj20190614.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20190614).addBands(csj20190614.select('era')).addBands(csj20190614.select('sno')); // csj20190614.classify(rf).multiply 
var psj20190713 = csj20190713.classify(rf).multiply(csj20190713.select('era')).updateMask(lkca).rename('rfsd').clip(roisj).addBands(sj20190713).addBands(csj20190713.select('era')).addBands(csj20190713.select('sno')); // csj20190713.classify(rf).multiply 
var per20180331 = cer20180331.classify(rf).multiply(cer20180331.select('era')).updateMask(lkco).rename('rfsd').clip(roier).addBands(er20180331).addBands(cer20180331.select('era')).addBands(cer20180331.select('sno')); // cer20180331.classify(rf).multiply 
var per20180524 = cer20180524.classify(rf).multiply(cer20180524.select('era')).updateMask(lkco).rename('rfsd').clip(roier).addBands(er20180524).addBands(cer20180524.select('era')).addBands(cer20180524.select('sno')); // cer20180524.classify(rf).multiply 
var per20190407 = cer20190407.classify(rf).multiply(cer20190407.select('era')).updateMask(lkco).rename('rfsd').clip(roier).addBands(er20190407).addBands(cer20190407.select('era')).addBands(cer20190407.select('sno')); // cer20190407.classify(rf).multiply 
var per20190610 = cer20190610.classify(rf).multiply(cer20190610.select('era')).updateMask(lkco).rename('rfsd').clip(roier).addBands(er20190610).addBands(cer20190610.select('era')).addBands(cer20190610.select('sno')); // cer20190610.classify(rf).multiply 
var pbr20190624 = cbr20190624.classify(rf).multiply(cbr20190624.select('era')).updateMask(lkco).rename('rfsd').clip(roibr).addBands(br20190624).addBands(cbr20190624.select('era')).addBands(cbr20190624.select('sno')); // cbr20190624.classify(rf).multiply 
var pbr20190419 = cbr20190419.classify(rf).multiply(cbr20190419.select('era')).updateMask(lkco).rename('rfsd').clip(roibr).addBands(br20190419).addBands(cbr20190419.select('era')).addBands(cbr20190419.select('sno')); // cbr20190419.classify(rf).multiply 
var pfr20200211 = cfr20200211.classify(rf).multiply(cfr20200211.select('era')).updateMask(lkco).rename('rfsd').clip(roifr).addBands(fr20200211).addBands(cfr20200211.select('era')).addBands(cfr20200211.select('sno')); // cfr20200211.classify(rf).multiply 
var pfr20210319 = cfr20210319.classify(rf).multiply(cfr20210319.select('era')).updateMask(lkco).rename('rfsd').clip(roifr).addBands(fr20210319).addBands(cfr20210319.select('era')).addBands(cfr20210319.select('sno')); // cfr20210319.classify(rf).multiply 
var pbs20200218 = cbs20200218.classify(rf).multiply(cbs20200218.select('era')).updateMask(lkid).rename('rfsd').clip(roibs).addBands(bs20200218).addBands(cbs20200218.select('era')).addBands(cbs20200218.select('sno')); // cbs20200218.classify(rf).multiply 
var pbs20210315 = cbs20210315.classify(rf).multiply(cbs20210315.select('era')).updateMask(lkid).rename('rfsd').clip(roibs).addBands(bs20210315).addBands(cbs20210315.select('era')).addBands(cbs20210315.select('sno')); // cbs20210315.classify(rf).multiply 
var plc20210318 = clc20210318.classify(rf).multiply(clc20210318.select('era')).updateMask(lkut).rename('rfsd').clip(roilc).addBands(lc20210318).addBands(clc20210318.select('era')).addBands(clc20210318.select('sno')); // clc20210318.classify(rf).multiply 
var pgm20170208 = cgm20170208.classify(rf).multiply(cgm20170208.select('era')).updateMask(lkco).rename('rfsd').clip(roigm).addBands(gm20170208).addBands(cgm20170208.select('era')).addBands(cgm20170208.select('sno')); // clc20210318.classify(rf).multiply 
var psb20170208 = csb20170208.classify(rf).multiply(csb20170208.select('era')).updateMask(lkco).rename('rfsd').clip(roisb).addBands(sb20170208).addBands(csb20170208.select('era')).addBands(csb20170208.select('sno')); // clc20210318.classify(rf).multiply 
// var pfa20030408 = cfa20030408.classify(rf).multiply(cfa20030408.select('era')).updateMask(lkco).rename('rfsd').clip(roifa).addBands(fa20030408).addBands(cfa20030408.select('era')).addBands(cfa20030408.select('sno')); // clc20210318.classify(rf).multiply 
// var pff20030408 = cff20030408.classify(rf).multiply(cff20030408.select('era')).updateMask(lkco).rename('rfsd').clip(roiff).addBands(ff20030408).addBands(cff20030408.select('era')).addBands(cff20030408.select('sno')); // clc20210318.classify(rf).multiply 
// var pfs20030408 = cfs20030408.classify(rf).multiply(cfs20030408.select('era')).updateMask(lkco).rename('rfsd').clip(roifs).addBands(fs20030408).addBands(cfs20030408.select('era')).addBands(cfs20030408.select('sno')); // clc20210318.classify(rf).multiply 
var pmc20250501 = cmc20250501.classify(rf).multiply(cmc20250501.select('era')).rename('rfsd').clip(roimc).addBands(mc20250501).addBands(cmc20250501.select('era')); // clc20210318.classify(rf).multiply 

// // display lidar
// Map.addLayer(psj20170129.select('lsd'), svis, 'lsd_sj20170129', false);
// Map.addLayer(psj20170719.select('lsd'), svis, 'lsd_sj20170719', false);
// Map.addLayer(psj20180304.select('lsd'), svis, 'lsd_sj20180304', false);
// Map.addLayer(psj20180422.select('lsd'), svis, 'lsd_sj20180422', false);
// Map.addLayer(psj20180601.select('lsd'), svis, 'lsd_sj20180601', false);
// Map.addLayer(psj20190325.select('lsd'), svis, 'lsd_sj20190325', false);
// Map.addLayer(psj20190614.select('lsd'), svis, 'lsd_sj20190614', false);
// Map.addLayer(psj20190713.select('lsd'), svis, 'lsd_sj20190713', false);
// Map.addLayer(per20180331.select('lsd'), svis, 'lsd_er20180331', false);
// Map.addLayer(per20180524.select('lsd'), svis, 'lsd_er20180524', false);
// Map.addLayer(per20190407.select('lsd'), svis, 'lsd_er20190407', false);
// Map.addLayer(per20190610.select('lsd'), svis, 'lsd_er20190610', false);
// Map.addLayer(pbr20190624.select('lsd'), svis, 'lsd_br20190624', false);
// Map.addLayer(pbr20190419.select('lsd'), svis, 'lsd_br20190419', false);
// Map.addLayer(pfr20200211.select('lsd'), svis, 'lsd_fr20200211', false);
// Map.addLayer(pfr20210319.select('lsd'), svis, 'lsd_fr20210319', false);
// Map.addLayer(pbs20200218.select('lsd'), svis, 'lsd_bs20200218', false);
// Map.addLayer(pbs20210315.select('lsd'), svis, 'lsd_bs20210315', false);
// Map.addLayer(plc20210318.select('lsd'), svis, 'lsd_lc20210318', false);
// Map.addLayer(pgm20170208.select('lsd'), svis, 'lsd_gm20170208', false);
// Map.addLayer(psb20170208.select('lsd'), svis, 'lsd_sb20170208', false);
// Map.addLayer(pfa20030408.select('lsd'), svis, 'lsd_fa20030408', false);
// Map.addLayer(pff20030408.select('lsd'), svis, 'lsd_ff20030408', false);
// Map.addLayer(pfs20030408.select('lsd'), svis, 'lsd_fs20030408', false);
// Map.addLayer(pmc20250501.select('lsd'), svis, 'lsd_mc20250501', false);
// Map.addLayer(pmc20250501.select('rfsd'), svis, 'uncorrected_mc', false);

/////////////////////////////////////////////////////
//// functions for subsampling and error metrics ////
/////////////////////////////////////////////////////

var era = ee.ImageCollection('ECMWF/ERA5_LAND/HOURLY').select('snow_depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first();
var era_proj = era.projection();
var era_scale = era_proj.nominalScale();
var era_elev_500 = dem_30.reduceResolution({
    reducer: ee.Reducer.mean(),
    bestEffort: false, // if too computationally costly and this evidently turns out to be not too influential, then use true
    maxPixels: 1024
  }).reproject({crs: era_proj,scale: 500});
var era_elev = era_elev_500.reduceResolution({
    reducer: ee.Reducer.mean(),
    bestEffort: false, // if too computationally costly and this evidently turns out to be not too influential, then use true
    maxPixels: 1024
  }).reproject({crs: era_proj,scale: era_scale});
var era_elev_interp = era_elev.resample('bicubic').reproject({crs: 'EPSG:5070', scale: 50});
var era_relev = dem.subtract(era_elev_interp).rename('erelev');

// multiplicative mean bias correction, WATERSHED SCALE (rfsd, era, and roi) //
function biasCorrect(prediction, reference, region) {

  var meanRF = ee.Number(
    prediction.addBands(reference)
      .sample({
        region: region,
        scale: 50,
        numPixels: 5000,
        seed: 0
      })
      .reduceColumns({
        reducer: ee.Reducer.mean(),
        selectors: ['rfsd']
      })
      .get('mean')
  );
  
  var meanERA = ee.Number(
    prediction.addBands(reference)
      .sample({
        region: region,
        scale: 50,
        numPixels: 5000,
        seed: 0
      })
      .reduceColumns({
        reducer: ee.Reducer.mean(),
        selectors: ['era']
      })
      .get('mean')
  );

  var factor = ee.Algorithms.If(meanERA.gt(0), ee.Image(meanERA.divide(meanRF)), ee.Image(1)); // ensures no divide by null problems... interested to see how works with very low sd

  return prediction.multiply(factor);
}

// //// mult bias correction, ERA SCALE with buffer. something wrong with interpolation scaling, pixels are shaded... need to adjust roi above if want this to work, quite labor-intensive but maybe worth it?
// function biasCorrect(prediction, reference, roi) {

//   // ERA projection information
//   var eraProj = reference.projection();
//   var eraScale = eraProj.nominalScale();

//   // Expand ROI by 20 km for smoother interpolation near edges
//   var expandedROI = roi.geometry().buffer(20000);

//   // Work over expanded region
//   var predExpanded = prediction.clip(expandedROI);
//   var refExpanded = reference.clip(expandedROI);

//   // Aggregate RF prediction to ERA grid
//   var rfCoarse = predExpanded
//     .reduceResolution({
//       reducer: ee.Reducer.mean(),
//       maxPixels: 65535
//     })
//   .reproject({
//     crs: eraProj,
//     scale: eraScale
//     });

//   // Coarse-scale correction ratio
//   var ratioCoarse = refExpanded.divide(
//     rfCoarse.max(0.01)
//   );

//   // Optional: limit extreme corrections - might want actually
//   // ratioCoarse = ratioCoarse.clamp(0.25, 4);

//   // Apply correction.
//   // Bicubic interpolation happens during reprojection
//   // to the prediction grid.
//   var corrected = predExpanded.multiply(ratioCoarse
//   );

//   // Return only the original ROI
//   return corrected
//     .rename('rfsd')
//     .clip(roi);
// }

// calculate bias from lidar as well as RMSE not attributable to bias //
function unbiasedRMSE(prediction, reference, region) {
  
  var diff = prediction.subtract(reference).rename('diff');
  
  var bias = diff.sample({
      region: region,
      scale: 50,
      numPixels: 5000,
      seed: 0,
      geometries: false
    })
    .reduceColumns({
      reducer: ee.Reducer.mean(),
      selectors: ['diff']
    })
    .get('mean');
  
  bias = ee.Number(bias);
  
  var corrected = prediction.subtract(bias);
  
  // Sample again for RMSE (efficient)
  var squaredError = corrected.subtract(reference)
    .pow(2)
    .rename('sqerr');
  
  var mse = squaredError.sample({
      region: region,
      scale: 50,
      numPixels: 5000,
      seed: 0,
      geometries: false
    })
    .reduceColumns({
      reducer: ee.Reducer.mean(),
      selectors: ['sqerr']
    })
    .get('mean');
  
  var rmse = ee.Number(mse).sqrt();
  
  return ee.Dictionary({
    bias: bias,
    rmse: rmse
  });
}

//////
// mae, nse, spearman's rho, and r^2 function /// 
//// commented nse and spearmans as dont add much tbh
function metrics(imgA, imgB, region, scale) {

  // Combine bands
  var combined = imgA.rename('A')   // predicted
    .addBands(imgB.rename('B'));    // observed

  // Sample pixels
  var samples = combined.sample({
    region: region,
    scale: scale,
    numPixels: 5000,
    seed: 0,
    geometries: false
  }).filter(ee.Filter.notNull(['A', 'B']));

  // =========================
  // 1. Pearson's r²
  // =========================
  var pearson = samples.reduceColumns({
    reducer: ee.Reducer.pearsonsCorrelation(),
    selectors: ['A', 'B']
  }).get('correlation');

  var pearsonR2 = ee.Number(pearson).pow(2);

  // =========================
  // 2. Coefficient of Determination
  //    R² = 1 - SSres/SStot
  // =========================

  // Mean observed value
  var meanObs = ee.Number(
    samples.aggregate_mean('B')
  );

  var withErrors = samples.map(function(f) {

    var pred = ee.Number(f.get('A'));
    var obs  = ee.Number(f.get('B'));

    return f.set({
      ss_res: obs.subtract(pred).pow(2),
      ss_tot: obs.subtract(meanObs).pow(2)
    });
  });

  var ssRes = ee.Number(
    withErrors.aggregate_sum('ss_res')
  );

  var ssTot = ee.Number(
    withErrors.aggregate_sum('ss_tot')
  );

  var codR2 = ee.Number(1).subtract(
    ssRes.divide(ssTot)
  );

  // =========================
  // Return both metrics
  // =========================
  return ee.Dictionary({
    'Pearson_r2': pearsonR2,
    'Coefficient_of_Determination': codR2,
    'Pearson_r': pearson
  });
}

////////////////////////////////
///////  bias correction ///////
////////////////////////////////

var unbiased_sj20170129 = biasCorrect(psj20170129.select('rfsd'), psj20170129.select('era'), roisj);
var unbiased_sj20170719 = biasCorrect(psj20170719.select('rfsd'), psj20170719.select('era'), roisj);
var unbiased_sj20180304 = biasCorrect(psj20180304.select('rfsd'), psj20180304.select('era'), roisj);
var unbiased_sj20180422 = biasCorrect(psj20180422.select('rfsd'), psj20180422.select('era'), roisj);
var unbiased_sj20180601 = biasCorrect(psj20180601.select('rfsd'), psj20180601.select('era'), roisj);
var unbiased_sj20190325 = biasCorrect(psj20190325.select('rfsd'), psj20190325.select('era'), roisj);
var unbiased_sj20190614 = biasCorrect(psj20190614.select('rfsd'), psj20190614.select('era'), roisj);
var unbiased_sj20190713 = biasCorrect(psj20190713.select('rfsd'), psj20190713.select('era'), roisj);
var unbiased_er20180331 = biasCorrect(per20180331.select('rfsd'), per20180331.select('era'), roier);
var unbiased_er20180524 = biasCorrect(per20180524.select('rfsd'), per20180524.select('era'), roier);
var unbiased_er20190407 = biasCorrect(per20190407.select('rfsd'), per20190407.select('era'), roier);
var unbiased_er20190610 = biasCorrect(per20190610.select('rfsd'), per20190610.select('era'), roier);
var unbiased_br20190624 = biasCorrect(pbr20190624.select('rfsd'), pbr20190624.select('era'), roibr);
var unbiased_br20190419 = biasCorrect(pbr20190419.select('rfsd'), pbr20190419.select('era'), roibr);
var unbiased_fr20200211 = biasCorrect(pfr20200211.select('rfsd'), pfr20200211.select('era'), roifr);
var unbiased_fr20210319 = biasCorrect(pfr20210319.select('rfsd'), pfr20210319.select('era'), roifr);
var unbiased_bs20200218 = biasCorrect(pbs20200218.select('rfsd'), pbs20200218.select('era'), roibs);
var unbiased_bs20210315 = biasCorrect(pbs20210315.select('rfsd'), pbs20210315.select('era'), roibs);
var unbiased_lc20210318 = biasCorrect(plc20210318.select('rfsd'), plc20210318.select('era'), roilc);
var unbiased_gm20170208 = biasCorrect(pgm20170208.select('rfsd'), pgm20170208.select('era'), roigm);
var unbiased_sb20170208 = biasCorrect(psb20170208.select('rfsd'), psb20170208.select('era'), roisb);
// var unbiased_fa20030408 = biasCorrect(pfa20030408.select('rfsd'), pfa20030408.select('era'), roifa);
// var unbiased_ff20030408 = biasCorrect(pff20030408.select('rfsd'), pff20030408.select('era'), roiff);
// var unbiased_fs20030408 = biasCorrect(pfs20030408.select('rfsd'), pfs20030408.select('era'), roifs);
var unbiased_mc20250501 = biasCorrect(pmc20250501.select('rfsd'), pmc20250501.select('era'), roimc);

// display RF-Predicted
// Map.addLayer(unbiased_sj20170129, svis, 'corr_rfsd_sj20170129', false);
// Map.addLayer(unbiased_sj20170719, svis, 'corr_rfsd_sj20170719', false);
// Map.addLayer(unbiased_sj20180304, svis, 'corr_rfsd_sj20180304', false);
// Map.addLayer(unbiased_sj20180422, svis, 'corr_rfsd_sj20180422', false);
// Map.addLayer(unbiased_sj20180601, svis, 'corr_rfsd_sj20180601', false);
// Map.addLayer(unbiased_sj20190325, svis, 'corr_rfsd_sj20190325', false);
// Map.addLayer(unbiased_sj20190614, svis, 'corr_rfsd_sj20190614', false);
// Map.addLayer(unbiased_sj20190713, svis, 'corr_rfsd_sj20190713', false);
// Map.addLayer(unbiased_er20180331, svis, 'corr_rfsd_er20180331', false);
// Map.addLayer(unbiased_er20180524, svis, 'corr_rfsd_er20180524', false);
// Map.addLayer(unbiased_er20190407, svis, 'corr_rfsd_er20190407', false);
// Map.addLayer(unbiased_er20190610, svis, 'corr_rfsd_er20190610', false);
// Map.addLayer(unbiased_br20190624, svis, 'corr_rfsd_br20190624', false);
// Map.addLayer(unbiased_br20190419, svis, 'corr_rfsd_br20190419', false);
// Map.addLayer(unbiased_fr20200211, svis, 'corr_rfsd_fr20200211', false);
// Map.addLayer(unbiased_fr20210319, svis, 'corr_rfsd_fr20210319', false);
// Map.addLayer(unbiased_bs20200218, svis, 'corr_rfsd_bs20200218', false);
// Map.addLayer(unbiased_bs20210315, svis, 'corr_rfsd_bs20210315', false);
// Map.addLayer(unbiased_lc20210318, svis, 'corr_rfsd_lc20210318', false);
// Map.addLayer(unbiased_gm20170208, svis, 'corr_rfsd_gm20170208', false);
// Map.addLayer(unbiased_sb20170208, svis, 'corr_rfsd_sb20170208', false);
// Map.addLayer(unbiased_fa20030408, svis, 'corr_rfsd_fa20030408', false);
// Map.addLayer(unbiased_ff20030408, svis, 'corr_rfsd_ff20030408', false);
// Map.addLayer(unbiased_fs20030408, svis, 'corr_rfsd_fs20030408', false);
// Map.addLayer(unbiased_mc20250501, svis, 'unbiased_mc20250501', false);

// display interpolated input snow model
// Map.addLayer(psj20170129.select('era'), svis, 'era_sj20170129', false);
// Map.addLayer(psj20170719.select('era'), svis, 'era_sj20170719', false);
// Map.addLayer(psj20180304.select('era'), svis, 'era_sj20180304', false);
// Map.addLayer(psj20180422.select('era'), svis, 'era_sj20180422', false);
// Map.addLayer(psj20180601.select('era'), svis, 'era_sj20180601', false);
// Map.addLayer(psj20190325.select('era'), svis, 'era_sj20190325', false);
// Map.addLayer(psj20190614.select('era'), svis, 'era_sj20190614', false);
// Map.addLayer(psj20190713.select('era'), svis, 'era_sj20190713', false);
// Map.addLayer(per20180331.select('era'), svis, 'era_er20180331', false);
// Map.addLayer(per20180524.select('era'), svis, 'era_er20180524', false);
// Map.addLayer(per20190407.select('era'), svis, 'era_er20190407', false);
// Map.addLayer(per20190610.select('era'), svis, 'era_er20190610', false);
// Map.addLayer(pbr20190624.select('era'), svis, 'era_br20190624', false);
// Map.addLayer(pbr20190419.select('era'), svis, 'era_br20190419', false);
// Map.addLayer(pfr20200211.select('era'), svis, 'era_fr20200211', false);
// Map.addLayer(pfr20210319.select('era'), svis, 'era_fr20210319', false);
// Map.addLayer(pbs20200218.select('era'), svis, 'era_bs20200218', false);
// Map.addLayer(pbs20210315.select('era'), svis, 'era_bs20210315', false);
// Map.addLayer(plc20210318.select('era'), svis, 'era_lc20210318', false);
// Map.addLayer(pgm20170208.select('era'), svis, 'era_gm20170208', false);
// Map.addLayer(psb20170208.select('era'), svis, 'era_sb20170208', false);
// Map.addLayer(pfa20030408.select('era'), svis, 'era_fa20030408', false);
// Map.addLayer(pff20030408.select('era'), svis, 'era_ff20030408', false);
// Map.addLayer(pfs20030408.select('era'), svis, 'era_fs20030408', false);

////////////////////////////////
///////  stats /////////////////
////////////////////////////////
// bias and unbiased rmse, unbiasedRMSE(prediction, reference, region), scale always at 50m, max pixels 20000
var bRMSEsj20170129 = unbiasedRMSE(unbiased_sj20170129, psj20170129.select('lsd'), roisj);
var bRMSEsj20170719 = unbiasedRMSE(unbiased_sj20170719, psj20170719.select('lsd'), roisj);
var bRMSEsj20180304 = unbiasedRMSE(unbiased_sj20180304, psj20180304.select('lsd'), roisj);
var bRMSEsj20180422 = unbiasedRMSE(unbiased_sj20180422, psj20180422.select('lsd'), roisj);
var bRMSEsj20180601 = unbiasedRMSE(unbiased_sj20180601, psj20180601.select('lsd'), roisj);
var bRMSEsj20190325 = unbiasedRMSE(unbiased_sj20190325, psj20190325.select('lsd'), roisj);
var bRMSEsj20190614 = unbiasedRMSE(unbiased_sj20190614, psj20190614.select('lsd'), roisj);
var bRMSEsj20190713 = unbiasedRMSE(unbiased_sj20190713, psj20190713.select('lsd'), roisj);
var bRMSEer20180331 = unbiasedRMSE(unbiased_er20180331, per20180331.select('lsd'), roier);
var bRMSEer20180524 = unbiasedRMSE(unbiased_er20180524, per20180524.select('lsd'), roier);
var bRMSEer20190407 = unbiasedRMSE(unbiased_er20190407, per20190407.select('lsd'), roier);
var bRMSEer20190610 = unbiasedRMSE(unbiased_er20190610, per20190610.select('lsd'), roier);
var bRMSEbr20190624 = unbiasedRMSE(unbiased_br20190624, pbr20190624.select('lsd'), roibr);
var bRMSEbr20190419 = unbiasedRMSE(unbiased_br20190419, pbr20190419.select('lsd'), roibr);
var bRMSEfr20200211 = unbiasedRMSE(unbiased_fr20200211, pfr20200211.select('lsd'), roifr);
var bRMSEfr20210319 = unbiasedRMSE(unbiased_fr20210319, pfr20210319.select('lsd'), roifr);
var bRMSEbs20200218 = unbiasedRMSE(unbiased_bs20200218, pbs20200218.select('lsd'), roibs);
var bRMSEbs20210315 = unbiasedRMSE(unbiased_bs20210315, pbs20210315.select('lsd'), roibs);
var bRMSElc20210318 = unbiasedRMSE(unbiased_lc20210318, plc20210318.select('lsd'), roilc);
var bRMSEgm20170208 = unbiasedRMSE(unbiased_gm20170208, pgm20170208.select('lsd'), roigm);
var bRMSEsb20170208 = unbiasedRMSE(unbiased_sb20170208, psb20170208.select('lsd'), roisb);
// var bRMSEfa20030408 = unbiasedRMSE(unbiased_fa20030408, pfa20030408.select('lsd'), roifa);
// var bRMSEff20030408 = unbiasedRMSE(unbiased_ff20030408, pff20030408.select('lsd'), roiff);
// var bRMSEfs20030408 = unbiasedRMSE(unbiased_fs20030408, pfs20030408.select('lsd'), roifs);
var bRMSEmc20250501 = unbiasedRMSE(unbiased_mc20250501, pmc20250501.select('lsd'), roimc);

var era_bRMSEsj20170129 = unbiasedRMSE(psj20170129.select('sno'), psj20170129.select('lsd'), roisj);
var era_bRMSEsj20170719 = unbiasedRMSE(psj20170719.select('sno'), psj20170719.select('lsd'), roisj);
var era_bRMSEsj20180304 = unbiasedRMSE(psj20180304.select('sno'), psj20180304.select('lsd'), roisj);
var era_bRMSEsj20180422 = unbiasedRMSE(psj20180422.select('sno'), psj20180422.select('lsd'), roisj);
var era_bRMSEsj20180601 = unbiasedRMSE(psj20180601.select('sno'), psj20180601.select('lsd'), roisj);
var era_bRMSEsj20190325 = unbiasedRMSE(psj20190325.select('sno'), psj20190325.select('lsd'), roisj);
var era_bRMSEsj20190614 = unbiasedRMSE(psj20190614.select('sno'), psj20190614.select('lsd'), roisj);
var era_bRMSEsj20190713 = unbiasedRMSE(psj20190713.select('sno'), psj20190713.select('lsd'), roisj);
var era_bRMSEer20180331 = unbiasedRMSE(per20180331.select('sno'), per20180331.select('lsd'), roier);
var era_bRMSEer20180524 = unbiasedRMSE(per20180524.select('sno'), per20180524.select('lsd'), roier);
var era_bRMSEer20190407 = unbiasedRMSE(per20190407.select('sno'), per20190407.select('lsd'), roier);
var era_bRMSEer20190610 = unbiasedRMSE(per20190610.select('sno'), per20190610.select('lsd'), roier);
var era_bRMSEbr20190624 = unbiasedRMSE(pbr20190624.select('sno'), pbr20190624.select('lsd'), roibr);
var era_bRMSEbr20190419 = unbiasedRMSE(pbr20190419.select('sno'), pbr20190419.select('lsd'), roibr);
var era_bRMSEfr20200211 = unbiasedRMSE(pfr20200211.select('sno'), pfr20200211.select('lsd'), roifr);
var era_bRMSEfr20210319 = unbiasedRMSE(pfr20210319.select('sno'), pfr20210319.select('lsd'), roifr);
var era_bRMSEbs20200218 = unbiasedRMSE(pbs20200218.select('sno'), pbs20200218.select('lsd'), roibs);
var era_bRMSEbs20210315 = unbiasedRMSE(pbs20210315.select('sno'), pbs20210315.select('lsd'), roibs);
var era_bRMSElc20210318 = unbiasedRMSE(plc20210318.select('sno'), plc20210318.select('lsd'), roilc);
var era_bRMSEgm20170208 = unbiasedRMSE(pgm20170208.select('sno'), pgm20170208.select('lsd'), roigm);
var era_bRMSEsb20170208 = unbiasedRMSE(psb20170208.select('sno'), psb20170208.select('lsd'), roisb);
// var era_bRMSEfa20030408 = unbiasedRMSE(pfa20030408.select('sno'), pfa20030408.select('lsd'), roifa);
// var era_bRMSEff20030408 = unbiasedRMSE(pff20030408.select('sno'), pff20030408.select('lsd'), roiff);
// var era_bRMSEfs20030408 = unbiasedRMSE(pfs20030408.select('sno'), pfs20030408.select('lsd'), roifs);
// var era_bRMSEfs20030408 = unbiasedRMSE(pfs20030408.select('sno'), pfs20030408.select('lsd'), roifs);

// r^2. subsample pixels so faster computation
var r2psj20170129 = metrics(unbiased_sj20170129, psj20170129.select('lsd'), roisj, 50);
var r2psj20170719 = metrics(unbiased_sj20170719, psj20170719.select('lsd'), roisj, 50);
var r2psj20180304 = metrics(unbiased_sj20180304, psj20180304.select('lsd'), roisj, 50);
var r2psj20180422 = metrics(unbiased_sj20180422, psj20180422.select('lsd'), roisj, 50);
var r2psj20180601 = metrics(unbiased_sj20180601, psj20180601.select('lsd'), roisj, 50);
var r2psj20190325 = metrics(unbiased_sj20190325, psj20190325.select('lsd'), roisj, 50);
var r2psj20190614 = metrics(unbiased_sj20190614, psj20190614.select('lsd'), roisj, 50);
var r2psj20190713 = metrics(unbiased_sj20190713, psj20190713.select('lsd'), roisj, 50);
var r2per20180331 = metrics(unbiased_er20180331, per20180331.select('lsd'), roier, 50);
var r2per20180524 = metrics(unbiased_er20180524, per20180524.select('lsd'), roier, 50);
var r2per20190407 = metrics(unbiased_er20190407, per20190407.select('lsd'), roier, 50);
var r2per20190610 = metrics(unbiased_er20190610, per20190610.select('lsd'), roier, 50);
var r2pbr20190624 = metrics(unbiased_br20190624, pbr20190624.select('lsd'), roibr, 50);
var r2pbr20190419 = metrics(unbiased_br20190419, pbr20190419.select('lsd'), roibr, 50);
var r2pfr20200211 = metrics(unbiased_fr20200211, pfr20200211.select('lsd'), roifr, 50);
var r2pfr20210319 = metrics(unbiased_fr20210319, pfr20210319.select('lsd'), roifr, 50);
var r2pbs20200218 = metrics(unbiased_bs20200218, pbs20200218.select('lsd'), roibs, 50);
var r2pbs20210315 = metrics(unbiased_bs20210315, pbs20210315.select('lsd'), roibs, 50);
var r2plc20210318 = metrics(unbiased_lc20210318, plc20210318.select('lsd'), roilc, 50);
var r2pgm20170208 = metrics(unbiased_gm20170208, pgm20170208.select('lsd'), roigm, 50);
var r2psb20170208 = metrics(unbiased_sb20170208, psb20170208.select('lsd'), roisb, 50);
// var r2pfa20030408 = metrics(unbiased_fa20030408, pfa20030408.select('lsd'), roifa, 50);
// var r2pff20030408 = metrics(unbiased_ff20030408, pff20030408.select('lsd'), roiff, 50);
// var r2pfs20030408 = metrics(unbiased_fs20030408, pfs20030408.select('lsd'), roifs, 50);
var r2pmc20250501 = metrics(unbiased_mc20250501, pmc20250501.select('lsd'), roimc, 50);

// ERA r^2
var era_r2psj20170129 = metrics(psj20170129.select('sno'), psj20170129.select('lsd'), roisj, 50);
var era_r2psj20170719 = metrics(psj20170719.select('sno'), psj20170719.select('lsd'), roisj, 50);
var era_r2psj20180304 = metrics(psj20180304.select('sno'), psj20180304.select('lsd'), roisj, 50);
var era_r2psj20180422 = metrics(psj20180422.select('sno'), psj20180422.select('lsd'), roisj, 50);
var era_r2psj20180601 = metrics(psj20180601.select('sno'), psj20180601.select('lsd'), roisj, 50);
var era_r2psj20190325 = metrics(psj20190325.select('sno'), psj20190325.select('lsd'), roisj, 50);
var era_r2psj20190614 = metrics(psj20190614.select('sno'), psj20190614.select('lsd'), roisj, 50);
var era_r2psj20190713 = metrics(psj20190713.select('sno'), psj20190713.select('lsd'), roisj, 50);
var era_r2per20180331 = metrics(per20180331.select('sno'), per20180331.select('lsd'), roier, 50);
var era_r2per20180524 = metrics(per20180524.select('sno'), per20180524.select('lsd'), roier, 50);
var era_r2per20190407 = metrics(per20190407.select('sno'), per20190407.select('lsd'), roier, 50);
var era_r2per20190610 = metrics(per20190610.select('sno'), per20190610.select('lsd'), roier, 50);
var era_r2pbr20190624 = metrics(pbr20190624.select('sno'), pbr20190624.select('lsd'), roibr, 50);
var era_r2pbr20190419 = metrics(pbr20190419.select('sno'), pbr20190419.select('lsd'), roibr, 50);
var era_r2pfr20200211 = metrics(pfr20200211.select('sno'), pfr20200211.select('lsd'), roifr, 50);
var era_r2pfr20210319 = metrics(pfr20210319.select('sno'), pfr20210319.select('lsd'), roifr, 50);
var era_r2pbs20200218 = metrics(pbs20200218.select('sno'), pbs20200218.select('lsd'), roibs, 50);
var era_r2pbs20210315 = metrics(pbs20210315.select('sno'), pbs20210315.select('lsd'), roibs, 50);
var era_r2plc20210318 = metrics(plc20210318.select('sno'), plc20210318.select('lsd'), roilc, 50);
var era_r2pgm20170208 = metrics(pgm20170208.select('sno'), pgm20170208.select('lsd'), roigm, 50);
var era_r2psb20170208 = metrics(psb20170208.select('sno'), psb20170208.select('lsd'), roisb, 50);
// var era_r2pfa20030408 = metrics(pfa20030408.select('sno'), pfa20030408.select('lsd'), roifa, 50);
// var era_r2pff20030408 = metrics(pff20030408.select('sno'), pff20030408.select('lsd'), roiff, 50);
// var era_r2pfs20030408 = metrics(pfs20030408.select('sno'), pfs20030408.select('lsd'), roifs, 50);


////////////////////////////////
///////  compare to snowmodel /////////////////
////////////////////////////////
var snm_er20180331 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/100M_ER_NLDAS20180331').reproject({crs: 'EPSG:5070', scale: 100}).clip(roier); //.updateMask(lkco);
var snm_er20180524 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/100M_ER_NLDAS20180524').reproject({crs: 'EPSG:5070', scale: 100}).clip(roier); //.updateMask(lkco);
var snm_er20190407 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/100M_ER_NLDAS20190407').reproject({crs: 'EPSG:5070', scale: 100}).clip(roier); //.updateMask(lkco);
var snm_er20190610 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/100M_ER_NLDAS20190610').reproject({crs: 'EPSG:5070', scale: 100}).clip(roier); //.updateMask(lkco);
var snm_gm20170208 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/SM_50M_GM20170208').reproject({crs: 'EPSG:5070', scale: 50}).clip(roigm).updateMask(lkco);
var snm_sb20170208 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/50M_SB_NLDAS20170208').reproject({crs: 'EPSG:5070', scale: 50}).clip(roisb).updateMask(lkco);
var snm_fr20030408 = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/50M_FR_NLDAS20030408').reproject({crs: 'EPSG:5070', scale: 50}).updateMask(lkco);
var snm_fr20030408_wrf = ee.Image('projects/ee-baird-a-quinn/assets/SnowModel/50M_FR_WRF20030408').reproject({crs: 'EPSG:5070', scale: 50}).updateMask(lkco);

// Map.addLayer(snm_er20180331.select('b1'), svis, 'snm_er20180331', false);
// Map.addLayer(snm_er20180524.select('b1'), svis, 'snm_er20180524', false);
// Map.addLayer(snm_er20190407.select('b1'), svis, 'snm_er20190407', false);
// Map.addLayer(snm_er20190610.select('b1'), svis, 'snm_er20190610', false);
// Map.addLayer(snm_gm20170208.select('b1'), svis, 'snm_gm20170208', false);
// Map.addLayer(snm_sb20170208.select('b1'), svis, 'snm_sb20170208', false);
// Map.addLayer(snm_fr20030408.select('b1'), svis, 'snm_fr20030408', false);
// Map.addLayer(snm_fr20030408_wrf.select('b1'), svis, 'snm_fr20030408_wrf', false);

var snm_bRMSEer20180331 = unbiasedRMSE(snm_er20180331, per20180331.select('lsd'), roier);
var snm_bRMSEer20180524 = unbiasedRMSE(snm_er20180524, per20180524.select('lsd'), roier);
var snm_bRMSEer20190407 = unbiasedRMSE(snm_er20190407, per20190407.select('lsd'), roier);
var snm_bRMSEer20190610 = unbiasedRMSE(snm_er20190610, per20190610.select('lsd'), roier);
var snm_bRMSEgm20170208 = unbiasedRMSE(snm_gm20170208, pgm20170208.select('lsd'), roigm);
var snm_bRMSEsb20170208 = unbiasedRMSE(snm_sb20170208, psb20170208.select('lsd'), roisb);
// var snm_bRMSEfa20030408 = unbiasedRMSE(snm_fr20030408, pfa20030408.select('lsd'), roifa);
// var snm_bRMSEff20030408 = unbiasedRMSE(snm_fr20030408, pff20030408.select('lsd'), roiff);
// var snm_bRMSEfs20030408 = unbiasedRMSE(snm_fr20030408, pfs20030408.select('lsd'), roifs);
// var snm_bRMSEfa20030408_wrf = unbiasedRMSE(snm_fr20030408_wrf, pfa20030408.select('lsd'), roifa);
// var snm_bRMSEff20030408_wrf = unbiasedRMSE(snm_fr20030408_wrf, pff20030408.select('lsd'), roiff);
// var snm_bRMSEfs20030408_wrf = unbiasedRMSE(snm_fr20030408_wrf, pfs20030408.select('lsd'), roifs);

var snm_r2per20180331 = metrics(snm_er20180331, per20180331.select('lsd'), roier, 50);
var snm_r2per20180524 = metrics(snm_er20180524, per20180524.select('lsd'), roier, 50);
var snm_r2per20190407 = metrics(snm_er20190407, per20190407.select('lsd'), roier, 50);
var snm_r2per20190610 = metrics(snm_er20190610, per20190610.select('lsd'), roier, 50);
var snm_r2pgm20170208 = metrics(snm_gm20170208, pgm20170208.select('lsd'), roigm, 50);
var snm_r2psb20170208 = metrics(snm_sb20170208, psb20170208.select('lsd'), roisb, 50);
// var snm_r2pfa20030408 = metrics(snm_fr20030408, pfa20030408.select('lsd'), roifa, 50);
// var snm_r2pff20030408 = metrics(snm_fr20030408, pff20030408.select('lsd'), roiff, 50);
// var snm_r2pfs20030408 = metrics(snm_fr20030408, pfs20030408.select('lsd'), roifs, 50);
// var snm_r2pfa20030408_wrf = metrics(snm_fr20030408_wrf, pfa20030408.select('lsd'), roifa, 50);
// var snm_r2pff20030408_wrf = metrics(snm_fr20030408_wrf, pff20030408.select('lsd'), roiff, 50);
// var snm_r2pfs20030408_wrf = metrics(snm_fr20030408_wrf, pfs20030408.select('lsd'), roifs, 50);

// // regression r^2 -- don't know enough stats to understand why or why not to use this
// var rr2ptb20140605 = ee.Number(1).subtract(ee.Array(r2ptb20140605.aggregate_array('lsd')).subtract(ee.Array(r2ptb20140605.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20140605.aggregate_array('lsd')).subtract(ee.Array(r2ptb20140605.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));

// display calc values

// print('bRMSEsj20170129', bRMSEsj20170129);
// print('bRMSEsj20170719', bRMSEsj20170719);
// print('bRMSEsj20180304', bRMSEsj20180304);
// print('bRMSEsj20180422', bRMSEsj20180422);
// print('bRMSEsj20180601', bRMSEsj20180601);
// print('bRMSEsj20190325', bRMSEsj20190325);
// print('bRMSEsj20190614', bRMSEsj20190614);
// print('bRMSEsj20190713', bRMSEsj20190713);
// print('bRMSEer20180331', bRMSEer20180331);
// print('bRMSEer20180524', bRMSEer20180524);
// print('bRMSEer20190407', bRMSEer20190407);
// print('bRMSEer20190610', bRMSEer20190610);
// print('bRMSEbr20190624', bRMSEbr20190624);
// print('bRMSEbr20190419', bRMSEbr20190419);
// print('bRMSEfr20200211', bRMSEfr20200211);
// print('bRMSEfr20210319', bRMSEfr20210319);
// print('bRMSEbs20200218', bRMSEbs20200218);
// print('bRMSEbs20210315', bRMSEbs20210315);
// print('bRMSElc20210318', bRMSElc20210318);
// print('bRMSEgm20170208', bRMSEgm20170208);
// print('bRMSEsb20170208', bRMSEsb20170208);
// print('bRMSEfa20030408', bRMSEfa20030408);
// print('bRMSEff20030408', bRMSEff20030408);
// print('bRMSEfs20030408', bRMSEfs20030408);

// print('era_bRMSEsj20170129', era_bRMSEsj20170129);
// print('era_bRMSEsj20170719', era_bRMSEsj20170719);
// print('era_bRMSEsj20180304', era_bRMSEsj20180304);
// print('era_bRMSEsj20180422', era_bRMSEsj20180422);
// print('era_bRMSEsj20180601', era_bRMSEsj20180601);
// print('era_bRMSEsj20190325', era_bRMSEsj20190325);
// print('era_bRMSEsj20190614', era_bRMSEsj20190614);
// print('era_bRMSEsj20190713', era_bRMSEsj20190713);
// print('era_bRMSEer20180331', era_bRMSEer20180331);
// print('era_bRMSEer20180524', era_bRMSEer20180524);
// print('era_bRMSEer20190407', era_bRMSEer20190407);
// print('era_bRMSEer20190610', era_bRMSEer20190610);
// print('era_bRMSEbr20190624', era_bRMSEbr20190624);
// print('era_bRMSEbr20190419', era_bRMSEbr20190419);
// print('era_bRMSEfr20200211', era_bRMSEfr20200211);
// print('era_bRMSEfr20210319', era_bRMSEfr20210319);
// print('era_bRMSEbs20200218', era_bRMSEbs20200218);
// print('era_bRMSEbs20210315', era_bRMSEbs20210315);
// print('era_bRMSElc20210318', era_bRMSElc20210318);
// print('era_bRMSEgm20170208', era_bRMSEgm20170208);


// print('era_r2psj20180422', era_r2psj20180422);
// print('era_r2psj20190614', era_r2psj20190614);
// print('era_r2per20190610', era_r2per20190610);
// print('era_r2pbr20190419', era_r2pbr20190419);
// print('era_r2pfr20210319', era_r2pfr20210319);
// print('era_r2pbs20200218', era_r2pbs20200218);

// print('r2psj20170129', r2psj20170129);
// print('r2psj20170719', r2psj20170719);
// print('r2psj20180304', r2psj20180304);
// print('r2psj20180422', r2psj20180422);
// print('r2psj20180601', r2psj20180601);
// print('r2psj20190325', r2psj20190325);
// print('r2psj20190614', r2psj20190614);
// print('r2psj20190713', r2psj20190713);
// print('r2per20180331', r2per20180331);
// print('r2per20180524', r2per20180524);
// print('r2per20190407', r2per20190407);
// print('r2per20190610', r2per20190610);
// print('r2pbr20190624', r2pbr20190624);
// print('r2pbr20190419', r2pbr20190419);
// print('r2pfr20200211', r2pfr20200211);
// print('r2pfr20210319', r2pfr20210319);
// print('r2pbs20200218', r2pbs20200218);
// print('r2pbs20210315', r2pbs20210315);
// print('r2plc20210318', r2plc20210318);
// print('r2pgm20170208', r2pgm20170208);

// print('era_r2psj20170129', era_r2psj20170129);
// print('era_r2psj20170719', era_r2psj20170719);
// print('era_r2psj20180304', era_r2psj20180304);
// print('era_r2psj20180422', era_r2psj20180422);
// print('era_r2psj20180601', era_r2psj20180601);
// print('era_r2psj20190325', era_r2psj20190325);
// print('era_r2psj20190614', era_r2psj20190614);
// print('era_r2psj20190713', era_r2psj20190713);
// print('era_r2per20180331', era_r2per20180331);
// print('era_r2per20180524', era_r2per20180524);
// print('era_r2per20190407', era_r2per20190407);
// print('era_r2per20190610', era_r2per20190610);
// print('era_r2pbr20190624', era_r2pbr20190624);
// print('era_r2pbr20190419', era_r2pbr20190419);
// print('era_r2pfr20200211', era_r2pfr20200211);
// print('era_r2pfr20210319', era_r2pfr20210319);
// print('era_r2pbs20200218', era_r2pbs20200218);
// print('era_r2pbs20210315', era_r2pbs20210315);
// print('era_r2plc20210318', era_r2plc20210318);
// print('era_r2pgm20170208', era_r2pgm20170208);

// print('era_bRMSEer20180331', era_bRMSEer20180331);
// print('era_bRMSEer20180524', era_bRMSEer20180524);
// print('era_bRMSEer20190407', era_bRMSEer20190407);
// print('era_bRMSEer20190610', era_bRMSEer20190610);
// print('era_bRMSEgm20170208', era_bRMSEgm20170208);
// print('era_bRMSEsb20170208', era_bRMSEsb20170208);
// print('era_bRMSEfa20030408', era_bRMSEfa20030408);
// print('era_bRMSEff20030408', era_bRMSEff20030408);
// print('era_bRMSEfs20030408', era_bRMSEfs20030408);

// print('era_r2per20180331', era_r2per20180331);
// print('era_r2per20180524', era_r2per20180524);
// print('era_r2per20190407', era_r2per20190407);
// print('era_r2per20190610', era_r2per20190610);
// print('era_r2pgm20170208', era_r2pgm20170208);
// print('era_r2psb20170208', era_r2psb20170208);
// print('era_r2pfa20030408', era_r2pfa20030408);
// print('era_r2pff20030408', era_r2pff20030408);
// print('era_r2pfs20030408', era_r2pfs20030408);

// print('bRMSEer20180331', bRMSEer20180331);
// print('bRMSEer20180524', bRMSEer20180524);
// print('bRMSEer20190407', bRMSEer20190407);
// print('bRMSEer20190610', bRMSEer20190610);
// print('bRMSEgm20170208', bRMSEgm20170208);
// print('bRMSEsb20170208', bRMSEsb20170208);
// print('bRMSEfa20030408', bRMSEfa20030408);
// print('bRMSEff20030408', bRMSEff20030408);
// print('bRMSEfs20030408', bRMSEfs20030408);
// print('bRMSEmc20250501', bRMSEmc20250501);

// print('r2per20180331', r2per20180331);
// print('r2per20180524', r2per20180524);
// print('r2per20190407', r2per20190407);
// print('r2per20190610', r2per20190610);
// print('r2pgm20170208', r2pgm20170208);
// print('r2psb20170208', r2psb20170208);
// print('r2pfa20030408', r2pfa20030408);
// print('r2pff20030408', r2pff20030408);
// print('r2pfs20030408', r2pfs20030408);
// print('r2pmc20250501', r2pmc20250501);


// print('snm_bRMSEer20180331', snm_bRMSEer20180331);
// print('snm_bRMSEer20180524', snm_bRMSEer20180524);
// print('snm_bRMSEer20190407', snm_bRMSEer20190407);
// print('snm_bRMSEer20190610', snm_bRMSEer20190610);
// print('snm_bRMSEgm20170208', snm_bRMSEgm20170208);
// print('snm_bRMSEsb20170208', snm_bRMSEsb20170208);
// print('snm_bRMSEfa20030408', snm_bRMSEfa20030408);
// print('snm_bRMSEff20030408', snm_bRMSEff20030408);
// print('snm_bRMSEfs20030408', snm_bRMSEfs20030408);
// print('snm_bRMSEfa20030408_wrf', snm_bRMSEfa20030408_wrf);
// print('snm_bRMSEff20030408_wrf', snm_bRMSEff20030408_wrf);
// print('snm_bRMSEfs20030408_wrf', snm_bRMSEfs20030408_wrf);

// print('snm_r2per20180331', snm_r2per20180331);
// print('snm_r2per20180524', snm_r2per20180524);
// print('snm_r2per20190407', snm_r2per20190407);
// print('snm_r2per20190610', snm_r2per20190610);
// print('snm_r2pgm20170208', snm_r2pgm20170208);
// print('snm_r2psb20170208', snm_r2psb20170208);
// print('snm_r2pfa20030408', snm_r2pfa20030408);
// print('snm_r2pff20030408', snm_r2pff20030408);
// print('snm_r2pfs20030408', snm_r2pfs20030408);
// print('snm_r2pfa20030408_wrf', snm_r2pfa20030408_wrf);
// print('snm_r2pff20030408_wrf', snm_r2pff20030408_wrf);
// print('snm_r2pfs20030408_wrf', snm_r2pfs20030408_wrf);



// // // export for third party check! - error metrics are the same
// Export.image.toDrive({
//   image: psj20170129.select('rfsd'),
//   description: 'sj20170129',
//   folder: 'GEE',
//   fileNamePrefix: 'ca_sj20170129',
//   region: roisj,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: psj20180422.select('rfsd'),
//   description: 'sj20180422',
//   folder: 'GEE',
//   fileNamePrefix: 'ca_sj20180422',
//   region: roisj,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: psj20190325.select('rfsd'),
//   description: 'sj20190325',
//   folder: 'GEE',
//   fileNamePrefix: 'ca_sj20190325',
//   region: roisj,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: psj20190614.select('rfsd'),
//   description: 'sj20190614',
//   folder: 'GEE',
//   fileNamePrefix: 'ca_sj20190614',
//   region: roisj,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// 'scf', 'era', 'cdm'
// 'A02', 'A06', 'A11', 'A43', 'A59', 
// 'nt', 'et', 'erelev', 'tpi', 'tc',

// // export phys, etc
// Export.image.toDrive({
//   image: cer20180331.select('tc'),
//   description: 'tc',
//   folder: 'GEE',
//   fileNamePrefix: 'tc',
//   region: roier,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: ctb20160326.select('lsd'),
//   description: 'lsd',
//   folder: 'GEE',
//   fileNamePrefix: 'lsd_tb20160326',
//   region: roitb,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

Export.image.toDrive({
  image: ctb20160326.select('scf'),
  description: 'scf',
  folder: 'GEE',
  fileNamePrefix: 'scf_tb20160326',
  region: roitb,
  scale: 50,
  crs: 'EPSG:5070',
  maxPixels: 1e13
});

// Export.image.toDrive({
//   image: ctb20160326.select('era'),
//   description: 'esd',
//   folder: 'GEE',
//   fileNamePrefix: 'era_tb20160326',
//   region: roitb,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: tb20160326,
//   description: 'lsd',
//   folder: 'GEE',
//   fileNamePrefix: 'lsd_tb20160326',
//   region: roitb,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: ctb20160326.select('erelev'),
//   description: 'relev',
//   folder: 'GEE',
//   fileNamePrefix: 'relev_tb20160326',
//   region: roitb,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: cer20180331.select('tpi'),
//   description: 'tpi',
//   folder: 'GEE',
//   fileNamePrefix: 'tpi',
//   region: roier,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: cer20180331.select('A59'),
//   description: 'A59',
//   folder: 'GEE',
//   fileNamePrefix: 'A59',
//   region: roier,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// Export.image.toDrive({
//   image: dem,
//   description: 'elev',
//   folder: 'GEE',
//   fileNamePrefix: 'elev',
//   region: roier,
//   scale: 50,
//   crs: 'EPSG:5070',
//   maxPixels: 1e13
// });

// check if scenes have greater bias or rmse of bias - testing indicates that bias correction per scene is much better...
// print(dpbr20190624.reduceRegion({
//   reducer: ee.Reducer.mean()
//           .combine(ee.Reducer.stdDev(), null, true)
// }))

