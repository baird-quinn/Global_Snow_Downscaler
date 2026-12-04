// comparing embedding to physiography 1:1
// baird, 10/12/2025

//// inputs
// roi, hand-drawn minimum common extent of lidar scenes in basin
var roitb = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/tb_perim');
var roisj = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/sj_perim');
var roikc = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/kc_perim');
var roiol = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/ol_perim');
var roirg = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/rg_perim');
var roier = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/er_multi');
var roibr = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/br_perim');
var roifr = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/fr_perim');
var roibs = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/bs_perim');
var roigt = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/geom/gt_multi');

// // Sample the longitude and latitude of each elevation pixel in the ROI - repeat for each roi and comment out
// var lonLatImage = ee.Image.pixelLonLat().reproject('EPSG:4326');


// var sampledPoints = lonLatImage.sample({
//   region: roisj,
//   scale: 50,
//   projection: 'EPSG:4326',
//   geometries: true // Include the geometry of each point
// });

// // Create a FeatureCollection from the sampled points
// var pts = ee.FeatureCollection(sampledPoints);
// Map.addLayer(pts, {color: 'red'}, 'Pixel Centers');

// // exporting to asset cuz it take forever to run
// var exportParameters = {
//   collection: pts, // FeatureCollection to export
//   description: 'rg_pts', // Name of the exported asset
//   assetId: 'train/pts/sj_pts', // Asset ID where the file will be saved
// };

// // Export the FeatureCollection to Earth Engine asset
// Export.table.toAsset(exportParameters);


// lake mask per landsat tile/region
var lkwa = ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h003v001').reproject({crs: 'EPSG:4326', scale: 50}); // olympics
var lkca= ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h003v010'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h004v010'),
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h003v009')])
                              .mosaic().reproject({crs: 'EPSG:4326', scale: 50}); // kings, tuolumne, san juan
var lkid = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h006v005'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h007v005')])
                              .mosaic().reproject({crs: 'EPSG:4326', scale: 50}); // banner summit
var lkut = ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h008v008').reproject({crs: 'EPSG:4326', scale: 50}); // Wasatch 
var lkco = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h010v009'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h010v010'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h011v009'), 
                              ee.Image('projects/ee-baird-a-quinn/assets/geom/water/lk_mask_h011v010')])
                              .mosaic().reproject({crs: 'EPSG:4326', scale: 50}); // colorado
                                
// snow cover frequency: (# scenes w/ FSCA > 10%) / (total clear scenes, apr-aug) 
var scfwa = ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v001_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug').rename('scf');
var scfca = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h004v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'),
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h003v009_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')])
                              .mosaic().rename('scf'); // kings
var scfid = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h006v005_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h007v005_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')])
                              .mosaic().rename('scf'); // banner summit
var scfut = ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h008v008_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug').rename('scf');
var scfco = ee.ImageCollection([ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h010v009_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h010v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h011v009_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug'), 
                                ee.Image('projects/ee-baird-a-quinn/assets/SCF/Landsat_h011v010_full_tile_all_WY1984-WY2024_thresh10_excL7_SPI_AprAug')])
                                .mosaic().rename('scf'); // colorado
Map.addLayer(scfco, {'min': 0.0, 'max': 0.7, 'palette': ['000000', 'FF69B4'],}, "scf", false);

// PRISM 1991-2020 Mean Monthly Temp - using Sturm's cooling degree month (CDM)
var tempCol = ee.ImageCollection('OREGONSTATE/PRISM/Norm91m').select('tmean').filterDate('2020-01-01', '2021-12-01');
var tempProj = tempCol.first().projection();

// Function to compute (10 - Tmean) where Tmean < 10, else 0
var deficitImages = tempCol.map(function(img) {
  var tmean = img;
  var deficit = ee.Image(10).subtract(tmean).max(0); // (10 - Tmean) but clamp to ≥ 0
  return deficit.copyProperties(img, img.propertyNames());
});

// Sum all months, interpolate and reproject to 50m
var cdmRaw = deficitImages.sum().reproject({crs: tempProj,scale: tempProj.nominalScale()});
var cdm = cdmRaw.rename('cdm').resample('bicubic').reproject({crs: 'EPSG:4326', scale: 50});
Map.addLayer(cdm, {min: 50, max: 200, palette: ['#E6F8FF', '#B8ECFF', '#8AE0FF' , '#5CD3FF', '#2EC7FF', '#00BBFF', '#0099D1', '#0082B0', '#005675', '#003447', '#00131A']}, 'Sum of (10 - Tmean) for months <10°C 50m', false);


//// physiography ////
// dem and relative elevation compared to snodas
var dem = (ee.Image('NASA/NASADEM_HGT/001').select('elevation'));
var dem_50 = dem.reproject({crs: 'EPSG:4326', scale: 50});
var sno = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first().rename('sno');
var sno_proj = sno.projection();
var sno_scale = sno_proj.nominalScale();
var sno_elev = dem.reduceResolution({
    reducer: ee.Reducer.mean(),
    bestEffort: false, // if too computationally costly and this evidently turns out to be not too influential, then use true
    maxPixels: 1024
  }).reproject({crs: sno_proj,scale: sno_scale});
var sno_elev_interp = sno_elev.resample('bicubic');
var relev = dem_50.subtract(sno_elev_interp).rename('relev').reproject({crs: 'EPSG:4326', scale: 50});
Map.addLayer(relev, {min: -250, max: 250, palette: ['0D2DFF', '2BA6FF', 'ffffff', 'FF4F4F', 'C40000']}, 'relev', false);

// northness
var pi = Math.PI;
var nt = ee.Terrain.slope(dem).multiply((ee.Terrain.aspect(dem).multiply(pi/180)).cos()).rename('nt').reproject({crs: 'EPSG:4326', scale: 50});
Map.addLayer(nt, {min: -50, max: 50, palette: ['000000', 'ffffff']}, 'nt', false);

// eastness
var et = ee.Terrain.slope(dem).multiply((ee.Terrain.aspect(dem).multiply(pi/180)).sin()).rename('et').reproject({crs: 'EPSG:4326', scale: 50});
Map.addLayer(et, {min: -50, max: 50, palette: ['000000', 'ffffff']}, 'et', false);

// tpi - 300m radius (from center of pixel = 2.5 pixels out from edge-ish)
var tpi = dem_50.subtract(
  dem_50.focal_mean({
    radius: 3,
  }).reproject({crs: 'EPSG:4326', scale: 50})
).rename('tpi');
Map.addLayer(tpi, {min: -20, max: 20, palette: ['0D2DFF', '2BA6FF', 'ffffff', 'FF4F4F', 'C40000']}, 'tpi', false);

// forest cover, select based on year and reduce resolution from 30 to 50m
var tc = ee.ImageCollection("USGS/NLCD_RELEASES/2023_REL/TCC/v2023-5")
          .select('NLCD_Percent_Tree_Canopy_Cover')
          .filter(ee.Filter.calendarRange(2003, 2023, 'year'))  
          .filter(ee.Filter.eq('study_area', 'CONUS'));
          
var tc2003 = tc.filter(ee.Filter.eq('year', 2003)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2004 = tc.filter(ee.Filter.eq('year', 2004)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2005 = tc.filter(ee.Filter.eq('year', 2005)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2006 = tc.filter(ee.Filter.eq('year', 2006)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2007 = tc.filter(ee.Filter.eq('year', 2007)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2008 = tc.filter(ee.Filter.eq('year', 2008)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2009 = tc.filter(ee.Filter.eq('year', 2009)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2010 = tc.filter(ee.Filter.eq('year', 2010)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2011 = tc.filter(ee.Filter.eq('year', 2011)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2012 = tc.filter(ee.Filter.eq('year', 2012)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2013 = tc.filter(ee.Filter.eq('year', 2013)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2014 = tc.filter(ee.Filter.eq('year', 2014)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2015 = tc.filter(ee.Filter.eq('year', 2015)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2016 = tc.filter(ee.Filter.eq('year', 2016)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2017 = tc.filter(ee.Filter.eq('year', 2017)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2018 = tc.filter(ee.Filter.eq('year', 2018)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2019 = tc.filter(ee.Filter.eq('year', 2019)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2020 = tc.filter(ee.Filter.eq('year', 2020)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2021 = tc.filter(ee.Filter.eq('year', 2021)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2022 = tc.filter(ee.Filter.eq('year', 2022)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
var tc2023 = tc.filter(ee.Filter.eq('year', 2023)).first().rename('tc').reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: 'EPSG:4326', scale: 50});
Map.addLayer(tc2023, {min: 0, max: 80, palette: ['ffffff', '#94CC8E', '#57B04F', '#387133', '#091208']}, 'tc', false);


//// GEE's embeddings, average over all available years (2017-2024). Selected 10 highest predictor importance-ish...
var embed = ee.ImageCollection("GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL").select(['A02', 'A06', 'A07', 'A11', 'A19', 'A43', 'A46', 'A53', 'A59', 'A60']).mean().reproject({crs: 'EPSG:4326', scale: 50});

// lidar
var ol20160208 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/WA/ASO_50M_SD_USWAOL_20160208").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roiol).updateMask(lkwa);
var ol20160329 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/WA/ASO_50M_SD_USWAOL_20160329").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roiol).updateMask(lkwa);
var tb20140323 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140323").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20140428 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140428").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20140527 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140527").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20140605 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20140605").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150305 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150305").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150409 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150409").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150501 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150501").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20150528 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20150528").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160326 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160326").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160426 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160426").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160527 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160527").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20160708 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATB_20160708").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190324 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190324").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190417 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190417").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190503 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190503").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var tb20190613 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCATE_20190613").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roitb).updateMask(lkca);
var sj20170129 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20170129").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20170719 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20170719").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20180304 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20180304").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20180422 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20180422").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20180601 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20180601").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20190325 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20190325").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20190614 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20190614").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var sj20190713 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCASJ_20190713").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roisj).updateMask(lkca);
var kc20150403 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20150403").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var kc20150426 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20150426").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var kc20150531 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20150531").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var kc20180426 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20180426").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var kc20190316 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20190316").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var kc20190427 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20190427").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var kc20190608 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/CA/ASO_50M_SD_USCAKC_20190608").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roikc).updateMask(lkca);
var rg20150407 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCORG_20150407").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roirg).updateMask(lkco);
var rg20150602 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCORG_20150602").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roirg).updateMask(lkco);
var rg20160403 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCORG_20160403").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roirg).updateMask(lkco);
var er20180331 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20180331").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roier).updateMask(lkco);
var er20180524 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20180524").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roier).updateMask(lkco);
var er20190407 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20190407").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roier).updateMask(lkco);
var er20190610 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOER_20190610").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roier).updateMask(lkco);
var br20190624 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOBR_20190624").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roibr).updateMask(lkco);
var br20190419 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOBR_20190419").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roibr).updateMask(lkco);
var gt20180330 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGT_20180330").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roigt).updateMask(lkco);
var gt20190408 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGT_20190408").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roigt).updateMask(lkco);
var gt20190609 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/ASO_50M_SD_USCOGT_20190609").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roigt).updateMask(lkco);
var fr20200211 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USCOFR_20200211_20200211").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roifr).updateMask(lkco);
var fr20210319 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USCOFR_20210319_20210320").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roifr).updateMask(lkco);
var bs20200218 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USIDBS_20200218_20200219").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roibs).updateMask(lkid);
var bs20210315 = ee.Image("projects/ee-baird-a-quinn/assets/lidar/snx/SNEX20_QSI_SD_3M_USIDBS_20210315_20210315").rename('lsd').reproject({crs: 'EPSG:4326', scale: 50}).clip(roibs).updateMask(lkid);

// SNODAS, bicubic interpolation and clamping negative values to 0
var sno20160208 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-02-08', '2016-02-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20160329 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-03-29', '2016-03-30')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20140323 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-03-23', '2014-03-24')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20140428 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-04-28', '2014-04-29')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20140527 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-05-27', '2014-05-28')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20140605 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2014-06-05', '2014-06-06')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150305 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-03-05', '2015-03-06')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150409 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-09', '2015-04-10')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150501 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-05-01', '2015-05-02')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150528 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-05-28', '2015-05-29')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20160326 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-03-26', '2016-03-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20160426 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-04-26', '2016-04-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20160527 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-05-27', '2016-05-28')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20160708 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-07-08', '2016-07-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190324 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-03-24', '2019-03-25')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190417 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-17', '2019-04-18')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190503 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-05-03', '2019-05-04')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190613 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-13', '2019-06-14')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20170129 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2017-01-29', '2017-01-30')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20170719 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2017-07-19', '2017-07-20')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180304 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-03-04', '2018-03-05')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180422 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-04-22', '2018-04-23')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180601 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-06-01', '2018-06-02')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190325 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-03-25', '2019-03-26')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190614 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-14', '2019-06-15')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190713 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-07-13', '2019-07-14')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150403 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-03', '2015-04-04')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150426 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-26', '2015-04-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150531 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-05-31', '2015-06-01')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180426 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-04-26', '2018-04-27')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190316 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-03-16', '2019-03-17')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190427 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-27', '2019-04-28')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190608 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-08', '2019-06-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150407 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-04-07', '2015-04-08')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20150602 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2015-06-02', '2015-06-03')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20160403 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2016-04-03', '2016-04-04')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180331 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-03-31', '2018-04-01')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180524 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-05-24', '2018-05-25')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190407 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-07', '2019-04-08')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190610 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-10', '2019-06-11')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190624 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-24', '2019-06-25')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190419 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-19', '2019-04-20')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20180330 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2018-03-30', '2018-03-31')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190408 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-04-08', '2019-04-09')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20190609 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2019-06-09', '2019-06-10')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20200211 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2020-02-11', '2020-02-12')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20210319 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2021-03-19', '2021-03-20')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20200218 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2020-02-18', '2020-02-19')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});
var sno20210315 = ee.ImageCollection('projects/earthengine-legacy/assets/projects/climate-engine/snodas/daily').select('Snow_Depth').filter(ee.Filter.date('2021-03-15', '2021-03-16')).first().rename('sno').resample('bicubic').max(0).reproject({crs: 'EPSG:4326', scale: 50});

// turn into img collection
var col20160208 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(ol20160208.divide(sno20160208)).addBands(scfwa).addBands(sno20160208).clip(roiol);
var col20160329 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(ol20160329.divide(sno20160329)).addBands(scfwa).addBands(sno20160329).clip(roiol);
var ctb20140323 = embed.addBands(tc2014).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20140323.divide(sno20140323)).addBands(scfca).addBands(sno20140323).clip(roitb);
var ctb20140428 = embed.addBands(tc2014).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20140428.divide(sno20140428)).addBands(scfca).addBands(sno20140428).clip(roitb);
var ctb20140527 = embed.addBands(tc2014).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20140527.divide(sno20140527)).addBands(scfca).addBands(sno20140527).clip(roitb);
var ctb20140605 = embed.addBands(tc2014).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20140605.divide(sno20140605)).addBands(scfca).addBands(sno20140605).clip(roitb);
var ctb20150305 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20150305.divide(sno20150305)).addBands(scfca).addBands(sno20150305).clip(roitb);
var ctb20150409 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20150409.divide(sno20150409)).addBands(scfca).addBands(sno20150409).clip(roitb);
var ctb20150501 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20150501.divide(sno20150501)).addBands(scfca).addBands(sno20150501).clip(roitb);
var ctb20150528 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20150528.divide(sno20150528)).addBands(scfca).addBands(sno20150528).clip(roitb);
var ctb20160326 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20160326.divide(sno20160326)).addBands(scfca).addBands(sno20160326).clip(roitb);
var ctb20160426 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20160426.divide(sno20160426)).addBands(scfca).addBands(sno20160426).clip(roitb);
var ctb20160527 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20160527.divide(sno20160527)).addBands(scfca).addBands(sno20160527).clip(roitb);
var ctb20160708 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20160708.divide(sno20160708)).addBands(scfca).addBands(sno20160708).clip(roitb);
var ctb20190324 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20190324.divide(sno20190324)).addBands(scfca).addBands(sno20190324).clip(roitb);
var ctb20190417 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20190417.divide(sno20190417)).addBands(scfca).addBands(sno20190417).clip(roitb);
var ctb20190503 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20190503.divide(sno20190503)).addBands(scfca).addBands(sno20190503).clip(roitb);
var ctb20190613 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(tb20190613.divide(sno20190613)).addBands(scfca).addBands(sno20190613).clip(roitb);
var csj20170129 = embed.addBands(tc2017).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20170129.divide(sno20170129)).addBands(scfca).addBands(sno20170129).clip(roisj);
var csj20170719 = embed.addBands(tc2017).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20170719.divide(sno20170719)).addBands(scfca).addBands(sno20170719).clip(roisj);
var csj20180304 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20180304.divide(sno20180304)).addBands(scfca).addBands(sno20180304).clip(roisj);
var csj20180422 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20180422.divide(sno20180422)).addBands(scfca).addBands(sno20180422).clip(roisj);
var csj20180601 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20180601.divide(sno20180601)).addBands(scfca).addBands(sno20180601).clip(roisj);
var csj20190325 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20190325.divide(sno20190325)).addBands(scfca).addBands(sno20190325).clip(roisj);
var csj20190614 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20190614.divide(sno20190614)).addBands(scfca).addBands(sno20190614).clip(roisj);
var csj20190713 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(sj20190713.divide(sno20190713)).addBands(scfca).addBands(sno20190713).clip(roisj);
var ckc20150403 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20150403.divide(sno20150403)).addBands(scfca).addBands(sno20150403).clip(roikc);
var ckc20150426 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20150426.divide(sno20150426)).addBands(scfca).addBands(sno20150426).clip(roikc);
var ckc20150531 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20150531.divide(sno20150531)).addBands(scfca).addBands(sno20150531).clip(roikc);
var ckc20180426 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20180426.divide(sno20180426)).addBands(scfca).addBands(sno20180426).clip(roikc);
var ckc20190316 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20190316.divide(sno20190316)).addBands(scfca).addBands(sno20190316).clip(roikc);
var ckc20190427 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20190427.divide(sno20190427)).addBands(scfca).addBands(sno20190427).clip(roikc);
var ckc20190608 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(kc20190608.divide(sno20190608)).addBands(scfca).addBands(sno20190608).clip(roikc);
var crg20150407 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(rg20150407.divide(sno20150407)).addBands(scfco).addBands(sno20150407).clip(roirg);
var crg20150602 = embed.addBands(tc2015).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(rg20150602.divide(sno20150602)).addBands(scfco).addBands(sno20150602).clip(roirg);
var crg20160403 = embed.addBands(tc2016).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(rg20160403.divide(sno20160403)).addBands(scfco).addBands(sno20160403).clip(roirg);
var cer20180331 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(er20180331.divide(sno20180331)).addBands(scfco).addBands(sno20180331).clip(roier);
var cer20180524 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(er20180524.divide(sno20180524)).addBands(scfco).addBands(sno20180524).clip(roier);
var cer20190407 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(er20190407.divide(sno20190407)).addBands(scfco).addBands(sno20190407).clip(roier);
var cer20190610 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(er20190610.divide(sno20190610)).addBands(scfco).addBands(sno20190610).clip(roier);
var cbr20190624 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(br20190624.divide(sno20190624)).addBands(scfco).addBands(sno20190624).clip(roibr);
var cbr20190419 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(br20190419.divide(sno20190419)).addBands(scfco).addBands(sno20190419).clip(roibr);
var cgt20180330 = embed.addBands(tc2018).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(gt20180330.divide(sno20180330)).addBands(scfco).addBands(sno20180330).clip(roigt);
var cgt20190408 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(gt20190408.divide(sno20190408)).addBands(scfco).addBands(sno20190408).clip(roigt);
var cgt20190609 = embed.addBands(tc2019).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(gt20190609.divide(sno20190609)).addBands(scfco).addBands(sno20190609).clip(roigt);
var cfr20200211 = embed.addBands(tc2020).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(fr20200211.divide(sno20200211)).addBands(scfco).addBands(sno20200211).clip(roifr);
var cfr20210319 = embed.addBands(tc2021).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(fr20210319.divide(sno20210319)).addBands(scfco).addBands(sno20210319).clip(roifr);
var cbs20200218 = embed.addBands(tc2020).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(bs20200218.divide(sno20200218)).addBands(scfid).addBands(sno20200218).clip(roibs);
var cbs20210315 = embed.addBands(tc2021).addBands(tpi).addBands(et).addBands(nt).addBands(relev).addBands(cdm).addBands(bs20210315.divide(sno20210315)).addBands(scfid).addBands(sno20210315).clip(roibs);


// //// training points - saved as asset and commented. 10% randomly selected, 30-500,000-ish points ////
// var tbpts = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/train/pts/tb50').randomColumn().filter(ee.Filter.lt('random', 0.05));
// var sjpts = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/train/pts/sj_pts').randomColumn().filter(ee.Filter.lt('random', 0.05));
// var kcpts = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/train/pts/kc_pts').randomColumn().filter(ee.Filter.lt('random', 0.05));
// var olpts = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/train/pts/ol_pts').randomColumn().filter(ee.Filter.lt('random', 0.05)); // keep an eye out for this one; big
// var rgpts = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/train/pts/rg_pts').randomColumn().filter(ee.Filter.lt('random', 0.05));
// var erpts = ee.FeatureCollection('projects/ee-baird-a-quinn/assets/train/pts/er50').randomColumn().filter(ee.Filter.lt('random', 0.05));

// // append image values onto points
// // saving tb20140605, tb20150528, tb20190417, sj20180601, sj20180422, tb20160708, sj20170719, tb20190324, er20190610, kc20150531
// // kc20150426, tb20150409, tb20190613, sj20190713, sj20190614, kc20190608, fr20200211, fr20210319, bs20200218, bs20210315,  for validation
// var ptsol20160208 = col20160208.reduceRegions({collection: olpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptsol20160329 = col20160329.reduceRegions({collection: olpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20140323 = ctb20140323.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20140428 = ctb20140428.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20140527 = ctb20140527.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20150305 = ctb20150305.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20150501 = ctb20150501.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20160326 = ctb20160326.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20160426 = ctb20160426.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20160527 = ctb20160527.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptstb20190503 = ctb20190503.reduceRegions({collection: tbpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptssj20170129 = csj20170129.reduceRegions({collection: sjpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptssj20180304 = csj20180304.reduceRegions({collection: sjpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptssj20190325 = csj20190325.reduceRegions({collection: sjpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptskc20150403 = ckc20150403.reduceRegions({collection: kcpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptskc20180426 = ckc20180426.reduceRegions({collection: kcpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptskc20190316 = ckc20190316.reduceRegions({collection: kcpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptskc20190427 = ckc20190427.reduceRegions({collection: kcpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptsrg20150407 = crg20150407.reduceRegions({collection: rgpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptsrg20150602 = crg20150602.reduceRegions({collection: rgpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptsrg20160403 = crg20160403.reduceRegions({collection: rgpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptser20180331 = cer20180331.reduceRegions({collection: erpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptser20180524 = cer20180524.reduceRegions({collection: erpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptser20190407 = cer20190407.reduceRegions({collection: erpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));
// var ptser20190610 = cer20190610.reduceRegions({collection: erpts, reducer: ee.Reducer.mean(), scale: 50}).filter(ee.Filter.notNull(['lsd']));

// // save the points //
// // Define the asset export parameters, training and validation
// var exptr01 = {collection: ptsol20160208, description: 'ptsol20160208', assetId: 'train/embedvphys/ptsol20160208'};
// var exptr02 = {collection: ptsol20160329, description: 'ptsol20160329', assetId: 'train/embedvphys/ptsol20160329'};
// var exptr03 = {collection: ptstb20140323, description: 'ptstb20140323', assetId: 'train/embedvphys/ptstb20140323'};
// var exptr04 = {collection: ptstb20140428, description: 'ptstb20140428', assetId: 'train/embedvphys/ptstb20140428'};
// var exptr05 = {collection: ptstb20140527, description: 'ptstb20140527', assetId: 'train/embedvphys/ptstb20140527'};
// var exptr06 = {collection: ptstb20150305, description: 'ptstb20150305', assetId: 'train/embedvphys/ptstb20150305'};
// var exptr07 = {collection: ptstb20150501, description: 'ptstb20150501', assetId: 'train/embedvphys/ptstb20150501'};
// var exptr08 = {collection: ptstb20160326, description: 'ptstb20160326', assetId: 'train/embedvphys/ptstb20160326'};
// var exptr09 = {collection: ptstb20160426, description: 'ptstb20160426', assetId: 'train/embedvphys/ptstb20160426'};
// var exptr10 = {collection: ptstb20160527, description: 'ptstb20160527', assetId: 'train/embedvphys/ptstb20160527'};
// var exptr11 = {collection: ptstb20190503, description: 'ptstb20190503', assetId: 'train/embedvphys/ptstb20190503'};
// var exptr12 = {collection: ptssj20170129, description: 'ptssj20170129', assetId: 'train/embedvphys/ptssj20170129'};
// var exptr13 = {collection: ptssj20180304, description: 'ptssj20180304', assetId: 'train/embedvphys/ptssj20180304'};
// var exptr14 = {collection: ptssj20190325, description: 'ptssj20190325', assetId: 'train/embedvphys/ptssj20190325'};
// var exptr15 = {collection: ptskc20150403, description: 'ptskc20150403', assetId: 'train/embedvphys/ptskc20150403'};
// var exptr16 = {collection: ptskc20180426, description: 'ptskc20180426', assetId: 'train/embedvphys/ptskc20180426'};
// var exptr17 = {collection: ptskc20190316, description: 'ptskc20190316', assetId: 'train/embedvphys/ptskc20190316'};
// var exptr18 = {collection: ptskc20190427, description: 'ptskc20190427', assetId: 'train/embedvphys/ptskc20190427'};
// var exptr19 = {collection: ptsrg20150407, description: 'ptsrg20150407', assetId: 'train/embedvphys/ptsrg20150407'};
// var exptr20 = {collection: ptsrg20150602, description: 'ptsrg20150602', assetId: 'train/embedvphys/ptsrg20150602'};
// var exptr21 = {collection: ptsrg20160403, description: 'ptsrg20160403', assetId: 'train/embedvphys/ptsrg20160403'};
// var exptr22 = {collection: ptser20180331, description: 'ptser20180331', assetId: 'train/embedvphys/ptser20180331'};
// var exptr23 = {collection: ptser20180524, description: 'ptser20180524', assetId: 'train/embedvphys/ptser20180524'};
// var exptr24 = {collection: ptser20190407, description: 'ptser20190407', assetId: 'train/embedvphys/ptser20190407'};
// var exptr25 = {collection: ptser20190610, description: 'ptser20190610', assetId: 'train/embedvphys/ptser20190610'};


// // // Export the FeatureCollections to Earth Engine asset *only saves lat and lon to one decimal, so need to rerun with more saved precision if want to exclude in testing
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
// Export.table.toAsset(exptr24);
// Export.table.toAsset(exptr25);


//// RF training ////
// load training points
var pt_ol20160208 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptsol20160208");
var pt_ol20160329 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptsol20160329"); // too large, waiting for embed pare down
var pt_tb20140323 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20140323");
var pt_tb20140428 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20140428");
var pt_tb20140527 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20140527");
var pt_tb20150305 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20150305");
var pt_tb20150501 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20150501");
var pt_tb20160326 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20160326");
var pt_tb20160426 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20160426");
var pt_tb20160527 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20160527");
var pt_tb20190503 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptstb20190503");
var pt_sj20170129 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptssj20170129");
var pt_sj20180304 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptssj20180304");
var pt_sj20190325 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptssj20190325");
var pt_kc20150403 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptskc20150403");
var pt_kc20180426 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptskc20180426");
var pt_kc20190316 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptskc20190316");
var pt_kc20190427 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptskc20190427");
var pt_rg20150407 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptsrg20150407");
var pt_rg20150602 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptsrg20150602");
var pt_rg20160403 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptsrg20160403");
var pt_er20180331 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptser20180331");
var pt_er20180524 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptser20180524");
var pt_er20190407 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptser20190407");
var pt_er20190610 = ee.FeatureCollection("projects/ee-baird-a-quinn/assets/train/embedvphys/ptser20190610");

// combine all scenes
var tpts_r = ((pt_tb20140323).merge(pt_tb20140428).merge(pt_tb20140527).merge(pt_tb20150305)
      .merge(pt_tb20150501).merge(pt_tb20160326).merge(pt_tb20160426).merge(pt_tb20160527)
      .merge(pt_tb20190503).merge(pt_sj20170129).merge(pt_sj20180304).merge(pt_sj20190325)
      .merge(pt_kc20150403).merge(pt_kc20180426).merge(pt_kc20190316).merge(pt_kc20190427)
      .merge(pt_rg20150407).merge(pt_rg20150602).merge(pt_rg20160403).merge(pt_er20180331)
      .merge(pt_er20180524).merge(pt_er20190407).merge(pt_er20190610)).filter(ee.Filter.lt('lsd', 10))
      .filter(ee.Filter.notNull(['A02', 'A06', 'A07', 'A11', 'A19', 'A43', 'A46', 'A53', 'A59', 'A60', 'nt', 'et', 'relev', 'tpi', 'tc', 'scf', 'sno', 'cdm']));

// print(ui.Chart.feature.histogram(tpts_r, 'cdm'));

// // stratified sample of cumulative degree months (sum # degrees in month averages below 10)... 
// // for reference, East river-ish is (Jan: -12, -4) ( with normal distribution 
// var bins_r = [
//   {min: 24, max: 61},
//   {min: 61, max: 90},
//   {min: 90, max: 100},
//   {min: 100, max: 110},
//   {min: 110, max: 120},
//   {min: 120, max: 150},
// ];


// stratified sample by relative sd to try to make less biased, also only tring in east river for more testing data.
var bins_r = [
  {min: 0.01, max: 0.25},
  {min: 0.25, max: 0.50},
  {min: 0.50, max: 0.75},
  {min: 0.75, max: 1.00},
  {min: 1.00, max: 1.25},
  {min: 1.25, max: 1.50},
  {min: 1.50, max: 1.75},
  {min: 1.75, max: 2.00},
  {min: 2.00, max: 2.25},
  {min: 2.25, max: 2.50},
  {min: 2.50, max: 2.75},
  {min: 2.75, max: 3.00},
  {min: 3.00, max: 3.25},  
  {min: 3.25, max: 3.50},
  {min: 3.50, max: 3.75},
  {min: 3.75, max: 4.00}, 
  {min: 4.00, max: 5.00},  
  {min: 5.00, max: 8.00}, // filter out large numbers
];

var pt_samp_r = [];  // to store sampled featureCollections
for (var i = 0; i < bins_r.length; i++) {
  var range = bins_r[i];
  var binSample = tpts_r
    .filter(ee.Filter.gte('lsd', range.min))
    .filter(ee.Filter.lt('lsd', range.max))
    .sort('random', true)
    .limit(8000);
  pt_samp_r.push(binSample);
}

var tpts_strat_r = ee.FeatureCollection(pt_samp_r).flatten();
// print(ui.Chart.feature.histogram(tpts_strat_r, 'lsd'));
// print(ui.Chart.feature.histogram(tpts_strat_r, 'cdm'));
// print(ui.Chart.feature.histogram(tpts_strat_r, 'A02'));
// print(ui.Chart.feature.histogram(tpts_strat_r, 'relev'));
// print(ui.Chart.feature.histogram(tpts_strat_r, 'tpi'));
// print(ui.Chart.feature.histogram(tpts_strat_r, 'A59'));

print("strat samp size r", tpts_strat_r.size()); 
// print("samples with 0 snow depth r", tpts_strat_r.filter(ee.Filter.eq('lsd', 0)).size());

// // input band names - if using all 64 embeddings, turn on
// var bands = ee.List.sequence(0, 63)
//   .map(function(i) {
//     return ee.String('A').cat(ee.Number(i).format('%02d'));
//   }).cat(ee.List([]));
  
// print(bands, "bands"); // for all the bands

// // random forest regression - maybe changing training data to only points with snow presence at some point...
// var rf_r_info = ee.Classifier.smileRandomForest({
//   numberOfTrees: 20,
//   variablesPerSplit: 3,
//   minLeafPopulation: 10,
//   bagFraction: 0.632,
//   seed: 0
//   })
  
//   .setOutputMode('REGRESSION')
//   .train({
//     features: tpts_strat_r,
//     classProperty: 'lsd',
//     inputProperties: ['A02', 'A06', 'A07', 'A11', 'A19', 'A43', 'A46', 'A53', 'A59', 'A60', 'scf', 'sno', 'cdm']});

// // ['A02', 'A06', 'A07', 'A11', 'A19', 'A43', 'A46', 'A53', 'A59', 'A60', 'scf', 'sno', 'cdm']

// var info_rfr = rf_r_info.explain();
// var oobError_r = info_rfr.get('outOfBagErrorEstimate');
// var importance_r = ee.Dictionary(info_rfr.get('importance'));
// print('RF regressor info:', info_rfr);

// // random forest regression per tree
// var ntree = 50;

// // per tree
// var tree = function(seed) {
//   seed = ee.Number(seed); // ensure it's an ee.Number
//   var rf = ee.Classifier.smileRandomForest({
//     numberOfTrees: 1,
//     variablesPerSplit: 3,
//     minLeafPopulation: 50,
//     bagFraction: 0.632,
//     seed: seed
//   })
//   .setOutputMode('REGRESSION')
//   .train({
//     features: tpts_strat_r,
//     classProperty: 'lsd',
//     inputProperties: ['A02', 'A06', 'A11', 'A43', 'A59', 'scf', 'sno', 'cdm']});
// // 'A02', 'A06', 'A11', 'A43', 'A59', 
// // 'A02', 'A06', 'A11', 'A43', 'A59', 
// // 'nt', 'et', 'relev', 'tpi', 'tc', 
// // ['A02', 'A06', 'A07', 'A11', 'A19', 'A43', 'A46', 'A53', 'A59', 'A60', 'scf', 'sno', 'cdm']
// // ['A02', 'A06', 'A11', 'A19', 'A43', 'A59', 'scf', 'sno', 'cdm']
// // ['nt', 'et', 'relev', 'tpi', 'tc', 'scf', 'sno', 'cdm']
//   // Predict and rename
//   var pred = ee.Image.cat([
//     // col20160208.classify(rf).rename(ee.String('rf_ol20160208_').cat(seed.format('%d'))),
//     // col20160329.classify(rf).rename(ee.String('rf_ol20160329_').cat(seed.format('%d'))),
//     ctb20140605.classify(rf).rename(ee.String('rf_tb20140605_').cat(seed.format('%d'))),
//     ctb20150528.classify(rf).rename(ee.String('rf_tb20150528_').cat(seed.format('%d'))),
//     ctb20190417.classify(rf).rename(ee.String('rf_tb20190417_').cat(seed.format('%d'))),
//     csj20180601.classify(rf).rename(ee.String('rf_sj20180601_').cat(seed.format('%d'))),
//     csj20180422.classify(rf).rename(ee.String('rf_sj20180422_').cat(seed.format('%d'))),
//     ctb20160708.classify(rf).rename(ee.String('rf_tb20160708_').cat(seed.format('%d'))),
//     csj20170719.classify(rf).rename(ee.String('rf_sj20170719_').cat(seed.format('%d'))),
//     ctb20190324.classify(rf).rename(ee.String('rf_tb20190324_').cat(seed.format('%d'))),
//     cer20190610.classify(rf).rename(ee.String('rf_er20190610_').cat(seed.format('%d'))),
//     ckc20150531.classify(rf).rename(ee.String('rf_kc20150531_').cat(seed.format('%d'))),
//     ckc20150426.classify(rf).rename(ee.String('rf_kc20150426_').cat(seed.format('%d'))),
//     ctb20150409.classify(rf).rename(ee.String('rf_tb20150409_').cat(seed.format('%d'))),
//     ctb20190613.classify(rf).rename(ee.String('rf_tb20190613_').cat(seed.format('%d'))),
//     csj20190713.classify(rf).rename(ee.String('rf_sj20190713_').cat(seed.format('%d'))),
//     csj20190614.classify(rf).rename(ee.String('rf_sj20190614_').cat(seed.format('%d'))),
//     ckc20190608.classify(rf).rename(ee.String('rf_kc20190608_').cat(seed.format('%d'))),
//     cbr20190624.classify(rf).rename(ee.String('rf_br20190624_').cat(seed.format('%d'))),
//     cbr20190419.classify(rf).rename(ee.String('rf_br20190419_').cat(seed.format('%d'))),
//     cgt20180330.classify(rf).rename(ee.String('rf_gt20180330_').cat(seed.format('%d'))),
//     cgt20190408.classify(rf).rename(ee.String('rf_gt20190408_').cat(seed.format('%d'))),
//     cgt20190609.classify(rf).rename(ee.String('rf_gt20190609_').cat(seed.format('%d'))),
//     cfr20200211.classify(rf).rename(ee.String('rf_fr20200211_').cat(seed.format('%d'))),
//     cfr20210319.classify(rf).rename(ee.String('rf_fr20210319_').cat(seed.format('%d'))),
//     cbs20200218.classify(rf).rename(ee.String('rf_bs20200218_').cat(seed.format('%d'))),
//     cbs20210315.classify(rf).rename(ee.String('rf_bs20210315_').cat(seed.format('%d'))),

//                       ]);
//   return pred.reproject({crs: 'EPSG:4326', scale: 50});
// };

// // list of seeds
// var Seeds = ee.List.sequence(1, ntree);

// // map over seeds to create image bands
// var treePred = ee.ImageCollection(Seeds.map(tree)).toBands();

// multi-tree RFR
var rf = ee.Classifier.smileRandomForest({
  numberOfTrees: 50,
  variablesPerSplit: 1,
  minLeafPopulation: 5,
  // maxNodes: 200,
  bagFraction: 0.632,
  seed: 0
  })
  
  .setOutputMode('REGRESSION')
  .train({
    features: tpts_strat_r,
    classProperty: 'lsd',
    inputProperties: ['sno', 'cdm', 'scf']});
//'scf', 'sno', 'cdm'
// 'A02', 'A06', 'A11', 'A43', 'A59', 
// 'A02', 'A06', 'A11', 'A43', 'A59', 
// 'nt', 'et', 'relev', 'tpi', 'tc',
var info_rf = rf.explain();
var oobError = info_rf.get('outOfBagErrorEstimate');
var importance = ee.Dictionary(info_rf.get('importance'));
print('RF regressor info:', info_rf);

// reduce across predictions, get mean and stdev, add lidar to image collection
// var pol20160208 = treePred.select('.*rf_ol20160208_.*').multiply(col20160208.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkwa).rename('mean').addBands(treePred.select('.*rf_ol20160208_.*').multiply(col20160208.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkwa)).addBands(ol20160208);
// var pol20160329 = treePred.select('.*rf_ol20160329_.*').multiply(col20160329.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkwa).rename('mean').addBands(treePred.select('.*rf_ol20160329_.*').multiply(col20160329.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkwa)).addBands(ol20160329);
var ptb20140605 = ctb20140605.classify(rf).multiply(ctb20140605.select('sno')).updateMask(lkca).rename('mean').addBands(tb20140605);
var ptb20150528 = ctb20150528.classify(rf).multiply(ctb20150528.select('sno')).updateMask(lkca).rename('mean').addBands(tb20150528);
var ptb20190417 = ctb20190417.classify(rf).multiply(ctb20190417.select('sno')).updateMask(lkca).rename('mean').addBands(tb20190417);
var psj20180601 = csj20180601.classify(rf).multiply(csj20180601.select('sno')).updateMask(lkca).rename('mean').addBands(sj20180601);
var psj20180422 = csj20180422.classify(rf).multiply(csj20180422.select('sno')).updateMask(lkca).rename('mean').addBands(sj20180422);
var ptb20160708 = ctb20160708.classify(rf).multiply(ctb20160708.select('sno')).updateMask(lkca).rename('mean').addBands(tb20160708);
var psj20170719 = csj20170719.classify(rf).multiply(csj20170719.select('sno')).updateMask(lkca).rename('mean').addBands(sj20170719);
var ptb20190324 = ctb20190324.classify(rf).multiply(ctb20190324.select('sno')).updateMask(lkca).rename('mean').addBands(tb20190324);
var per20190610 = cer20190610.classify(rf).multiply(cer20190610.select('sno')).updateMask(lkco).rename('mean').addBands(er20190610);
var pkc20150531 = ckc20150531.classify(rf).multiply(ckc20150531.select('sno')).updateMask(lkca).rename('mean').addBands(kc20150531);
var pkc20150426 = ckc20150426.classify(rf).multiply(ckc20150426.select('sno')).updateMask(lkca).rename('mean').addBands(kc20150426);
var ptb20150409 = ctb20150409.classify(rf).multiply(ctb20150409.select('sno')).updateMask(lkca).rename('mean').addBands(tb20150409);
var ptb20190613 = ctb20190613.classify(rf).multiply(ctb20190613.select('sno')).updateMask(lkca).rename('mean').addBands(tb20190613);
var psj20190713 = csj20190713.classify(rf).multiply(csj20190713.select('sno')).updateMask(lkca).rename('mean').addBands(sj20190713);
var psj20190614 = csj20190614.classify(rf).multiply(csj20190614.select('sno')).updateMask(lkca).rename('mean').addBands(sj20190614);
var pkc20190608 = ckc20190608.classify(rf).multiply(ckc20190608.select('sno')).updateMask(lkca).rename('mean').addBands(kc20190608);
var pbr20190624 = cbr20190624.classify(rf).multiply(cbr20190624.select('sno')).updateMask(lkco).rename('mean').addBands(br20190624);
var pbr20190419 = cbr20190419.classify(rf).multiply(cbr20190419.select('sno')).updateMask(lkco).rename('mean').addBands(br20190419);
var pgt20180330 = cgt20180330.classify(rf).multiply(cgt20180330.select('sno')).updateMask(lkco).rename('mean').addBands(gt20180330);
var pgt20190408 = cgt20190408.classify(rf).multiply(cgt20190408.select('sno')).updateMask(lkco).rename('mean').addBands(gt20190408);
var pgt20190609 = cgt20190609.classify(rf).multiply(cgt20190609.select('sno')).updateMask(lkco).rename('mean').addBands(gt20190609);
var pfr20200211 = cfr20200211.classify(rf).multiply(cfr20200211.select('sno')).updateMask(lkco).rename('mean').addBands(fr20200211);
var pfr20210319 = cfr20210319.classify(rf).multiply(cfr20210319.select('sno')).updateMask(lkco).rename('mean').addBands(fr20210319);
var pbs20200218 = cbs20200218.classify(rf).multiply(cbs20200218.select('sno')).updateMask(lkid).rename('mean').addBands(bs20200218);
var pbs20210315 = cbs20210315.classify(rf).multiply(cbs20210315.select('sno')).updateMask(lkid).rename('mean').addBands(bs20210315);

// visualization palettes
var svis = {'min': 0, 'max': 2, palette: ['000000', '003366', 'ffffff']}; // snow depth visibility, purpley blue to white
var sdvis = {'min': 0.0, 'max': 1, 'palette': ['000000', 'EDCF00'],}; // standard deviation of trees (black to orang)
Map.setOptions('satellite');

// Add to map
Map.addLayer(ee.Image.constant(1), {min: 0, max: 1, palette: ['lightblue']}, 'Blue Blanket', false);// blanket of constant color for contrast with predicted

// display lidar
// Map.addLayer(pol20160208.select('lsd'), svis, 'ol20160208', false);
// Map.addLayer(pol20160329.select('lsd'), svis, 'ol20160329', false);
Map.addLayer(ptb20140605.select('lsd'), svis, 'tb20140605', false);
Map.addLayer(ptb20150528.select('lsd'), svis, 'tb20150528', false);
Map.addLayer(ptb20190417.select('lsd'), svis, 'tb20190417', false);
Map.addLayer(psj20180601.select('lsd'), svis, 'sj20180601', false);
Map.addLayer(psj20180422.select('lsd'), svis, 'sj20180422', false);
Map.addLayer(ptb20160708.select('lsd'), svis, 'tb20160708', false);
Map.addLayer(psj20170719.select('lsd'), svis, 'sj20170719', false);
Map.addLayer(ptb20190324.select('lsd'), svis, 'tb20190324', false);
Map.addLayer(per20190610.select('lsd'), svis, 'er20190610', false);
Map.addLayer(pkc20150531.select('lsd'), svis, 'kc20150531', false);
Map.addLayer(pkc20150426.select('lsd'), svis, 'kc20150426', false);
Map.addLayer(ptb20150409.select('lsd'), svis, 'tb20150409', false);
Map.addLayer(ptb20190613.select('lsd'), svis, 'tb20190613', false);
Map.addLayer(psj20190713.select('lsd'), svis, 'sj20190713', false);
Map.addLayer(psj20190614.select('lsd'), svis, 'sj20190614', false);
Map.addLayer(pkc20190608.select('lsd'), svis, 'kc20190608', false);
Map.addLayer(pbr20190624.select('lsd'), svis, 'br20190624', false);
Map.addLayer(pbr20190419.select('lsd'), svis, 'br20190419', false);
Map.addLayer(pgt20180330.select('lsd'), svis, 'gt20180330', false);
Map.addLayer(pgt20190408.select('lsd'), svis, 'gt20190408', false);
Map.addLayer(pgt20190609.select('lsd'), svis, 'gt20190609', false);
Map.addLayer(pfr20200211.select('lsd'), svis, 'fr20200211', false);
Map.addLayer(pfr20210319.select('lsd'), svis, 'fr20210319', false);
Map.addLayer(pbs20200218.select('lsd'), svis, 'bs20200218', false);
Map.addLayer(pbs20210315.select('lsd'), svis, 'bs20210315', false);

// display predicted
// Map.addLayer(pol20160208.select('mean'), svis, 'pol20160208', false);
// Map.addLayer(pol20160329.select('mean'), svis, 'pol20160329', false);
Map.addLayer(ptb20140605.select('mean'), svis, 'ptb20140605', false);
Map.addLayer(ptb20150528.select('mean'), svis, 'ptb20150528', false);
Map.addLayer(ptb20190417.select('mean'), svis, 'ptb20190417', false);
Map.addLayer(psj20180601.select('mean'), svis, 'psj20180601', false);
Map.addLayer(psj20180422.select('mean'), svis, 'psj20180422', false);
Map.addLayer(ptb20160708.select('mean'), svis, 'ptb20160708', false);
Map.addLayer(psj20170719.select('mean'), svis, 'psj20170719', false);
Map.addLayer(ptb20190324.select('mean'), svis, 'ptb20190324', false);
Map.addLayer(per20190610.select('mean'), svis, 'per20190610', false);
Map.addLayer(pkc20150531.select('mean'), svis, 'pkc20150531', false);
Map.addLayer(pkc20150426.select('mean'), svis, 'pkc20150426', false);
Map.addLayer(ptb20150409.select('mean'), svis, 'ptb20150409', false);
Map.addLayer(ptb20190613.select('mean'), svis, 'ptb20190613', false);
Map.addLayer(psj20190713.select('mean'), svis, 'psj20190713', false);
Map.addLayer(psj20190614.select('mean'), svis, 'psj20190614', false);
Map.addLayer(pkc20190608.select('mean'), svis, 'pkc20190608', false);
Map.addLayer(pbr20190624.select('mean'), svis, 'pbr20190624', false);
Map.addLayer(pbr20190419.select('mean'), svis, 'pbr20190419', false);
Map.addLayer(pgt20180330.select('mean'), svis, 'pgt20180330', false);
Map.addLayer(pgt20190408.select('mean'), svis, 'pgt20190408', false);
Map.addLayer(pgt20190609.select('mean'), svis, 'pgt20190609', false);
Map.addLayer(pfr20200211.select('mean'), svis, 'pfr20200211', false);
Map.addLayer(pfr20210319.select('mean'), svis, 'pfr20210319', false);
Map.addLayer(pbs20200218.select('mean'), svis, 'pbs20200218', false);
Map.addLayer(pbs20210315.select('mean'), svis, 'pbs20210315', false);

// display predicted stdev
// Map.addLayer(pol20160208.select('stdev'), sdvis, 'sdol20160208', false);
// Map.addLayer(pol20160329.select('stdev'), sdvis, 'sdol20160329', false);
// Map.addLayer(ptb20140605.select('stdev'), sdvis, 'sdtb20140605', false);
// Map.addLayer(ptb20150528.select('stdev'), sdvis, 'sdtb20150528', false);
// Map.addLayer(ptb20190417.select('stdev'), sdvis, 'sdtb20190417', false);
// Map.addLayer(psj20180601.select('stdev'), sdvis, 'sdsj20180601', false);
// Map.addLayer(psj20180422.select('stdev'), sdvis, 'sdsj20180422', false);
// // Map.addLayer(ptb20160708.select('stdev'), sdvis, 'sdtb20160708', false);
// // Map.addLayer(psj20170719.select('stdev'), sdvis, 'sdsj20170719', false);
// Map.addLayer(ptb20190324.select('stdev'), sdvis, 'sdtb20190324', false);
// // Map.addLayer(per20190610.select('stdev'), sdvis, 'sder20190610', false);
// // Map.addLayer(pkc20150531.select('stdev'), sdvis, 'sdkc20150531', false);
// // Map.addLayer(pkc20150426.select('stdev'), sdvis, 'sdkc20150426', false);
// // Map.addLayer(ptb20150409.select('stdev'), sdvis, 'sdtb20150409', false);
// // Map.addLayer(ptb20190613.select('stdev'), sdvis, 'sdtb20190613', false);
// // Map.addLayer(psj20190713.select('stdev'), sdvis, 'sdsj20190713', false);
// // Map.addLayer(psj20190614.select('stdev'), sdvis, 'sdsj20190614', false);
// // Map.addLayer(pkc20190608.select('stdev'), sdvis, 'sdkc20190608', false);
// // Map.addLayer(pbr20190624.select('stdev'), sdvis, 'sdbr20190624', false);
// // Map.addLayer(pbr20190419.select('stdev'), sdvis, 'sdbr20190419', false);
// // Map.addLayer(pgt20180330.select('stdev'), sdvis, 'sdgt20180330', false);
// Map.addLayer(pgt20190408.select('stdev'), sdvis, 'sdgt20190408', false);
// // Map.addLayer(pgt20190609.select('stdev'), sdvis, 'sdgt20190609', false);
// // Map.addLayer(pfr20200211.select('stdev'), sdvis, 'sdfr20200211', false);
// Map.addLayer(pfr20210319.select('stdev'), sdvis, 'sdfr20210319', false);
// // Map.addLayer(pbs20200218.select('stdev'), sdvis, 'sdbs20200218', false);
// Map.addLayer(pbs20210315.select('stdev'), sdvis, 'sdbs20210315', false);

// difference 
// var dpol20160208 = pol20160208.select('mean').subtract(pol20160208.select('lsd'));
// var dpol20160329 = pol20160329.select('mean').subtract(pol20160329.select('lsd'));
var dptb20140605 = ptb20140605.select('mean').subtract(ptb20140605.select('lsd'));
var dptb20150528 = ptb20150528.select('mean').subtract(ptb20150528.select('lsd'));
var dptb20190417 = ptb20190417.select('mean').subtract(ptb20190417.select('lsd'));
var dpsj20180601 = psj20180601.select('mean').subtract(psj20180601.select('lsd'));
var dpsj20180422 = psj20180422.select('mean').subtract(psj20180422.select('lsd'));
var dptb20160708 = ptb20160708.select('mean').subtract(ptb20160708.select('lsd'));
var dpsj20170719 = psj20170719.select('mean').subtract(psj20170719.select('lsd'));
var dptb20190324 = ptb20190324.select('mean').subtract(ptb20190324.select('lsd'));
var dper20190610 = per20190610.select('mean').subtract(per20190610.select('lsd'));
var dpkc20150531 = pkc20150531.select('mean').subtract(pkc20150531.select('lsd'));
var dpkc20150426 = pkc20150426.select('mean').subtract(pkc20150426.select('lsd'));
var dptb20150409 = ptb20150409.select('mean').subtract(ptb20150409.select('lsd'));
var dptb20190613 = ptb20190613.select('mean').subtract(ptb20190613.select('lsd'));
var dpsj20190713 = psj20190713.select('mean').subtract(psj20190713.select('lsd'));
var dpsj20190614 = psj20190614.select('mean').subtract(psj20190614.select('lsd'));
var dpkc20190608 = pkc20190608.select('mean').subtract(pkc20190608.select('lsd'));
var dpbr20190624 = pbr20190624.select('mean').subtract(pbr20190624.select('lsd'));
var dpbr20190419 = pbr20190419.select('mean').subtract(pbr20190419.select('lsd'));
var dpgt20180330 = pgt20180330.select('mean').subtract(pgt20180330.select('lsd'));
var dpgt20190408 = pgt20190408.select('mean').subtract(pgt20190408.select('lsd'));
var dpgt20190609 = pgt20190609.select('mean').subtract(pgt20190609.select('lsd'));
var dpfr20200211 = pfr20200211.select('mean').subtract(pfr20200211.select('lsd'));
var dpfr20210319 = pfr20210319.select('mean').subtract(pfr20210319.select('lsd'));
var dpbs20200218 = pbs20200218.select('mean').subtract(pbs20200218.select('lsd'));
var dpbs20210315 = pbs20210315.select('mean').subtract(pbs20210315.select('lsd'));

// rmse (may want to try normalized...)
// var rmsepol20160208 = ee.Number(dpol20160208.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roiol, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsepol20160329 = ee.Number(dpol20160329.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roiol, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20140605 = ee.Number(dptb20140605.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20150528 = ee.Number(dptb20150528.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20190417 = ee.Number(dptb20190417.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepsj20180601 = ee.Number(dpsj20180601.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepsj20180422 = ee.Number(dpsj20180422.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20160708 = ee.Number(dptb20160708.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepsj20170719 = ee.Number(dpsj20170719.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20190324 = ee.Number(dptb20190324.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseper20190610 = ee.Number(dper20190610.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roier, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepkc20150531 = ee.Number(dpkc20150531.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roikc, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepkc20150426 = ee.Number(dpkc20150426.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roikc, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20150409 = ee.Number(dptb20150409.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmseptb20190613 = ee.Number(dptb20190613.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepsj20190713 = ee.Number(dpsj20190713.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepsj20190614 = ee.Number(dpsj20190614.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepkc20190608 = ee.Number(dpkc20190608.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roikc, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepbr20190624 = ee.Number(dpbr20190624.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepbr20190419 = ee.Number(dpbr20190419.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepgt20180330 = ee.Number(dpgt20180330.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepgt20190408 = ee.Number(dpgt20190408.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepgt20190609 = ee.Number(dpgt20190609.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepfr20200211 = ee.Number(dpfr20200211.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roifr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepfr20210319 = ee.Number(dpfr20210319.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roifr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepbs20200218 = ee.Number(dpbs20200218.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibs, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
var rmsepbs20210315 = ee.Number(dpbs20210315.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibs, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();

// bias
// var bpol20160208 = ee.Number(dpol20160208.reduceRegion({scale: 50, geometry: roiol, reducer: ee.Reducer.mean()}).values().get(0));
// var bpol20160329 = ee.Number(dpol20160329.reduceRegion({scale: 50, geometry: roiol, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20140605 = ee.Number(dptb20140605.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20150528 = ee.Number(dptb20150528.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20190417 = ee.Number(dptb20190417.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bpsj20180601 = ee.Number(dpsj20180601.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
var bpsj20180422 = ee.Number(dpsj20180422.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20160708 = ee.Number(dptb20160708.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bpsj20170719 = ee.Number(dpsj20170719.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20190324 = ee.Number(dptb20190324.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bper20190610 = ee.Number(dper20190610.reduceRegion({scale: 50, geometry: roier, reducer: ee.Reducer.mean()}).values().get(0));
var bpkc20150531 = ee.Number(dpkc20150531.reduceRegion({scale: 50, geometry: roikc, reducer: ee.Reducer.mean()}).values().get(0));
var bpkc20150426 = ee.Number(dpkc20150426.reduceRegion({scale: 50, geometry: roikc, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20150409 = ee.Number(dptb20150409.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bptb20190613 = ee.Number(dptb20190613.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
var bpsj20190713 = ee.Number(dpsj20190713.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
var bpsj20190614 = ee.Number(dpsj20190614.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
var bpkc20190608 = ee.Number(dpkc20190608.reduceRegion({scale: 50, geometry: roikc, reducer: ee.Reducer.mean()}).values().get(0));
var bpbr20190624 = ee.Number(dpbr20190624.reduceRegion({scale: 50, geometry: roibr, reducer: ee.Reducer.mean()}).values().get(0));
var bpbr20190419 = ee.Number(dpbr20190419.reduceRegion({scale: 50, geometry: roibr, reducer: ee.Reducer.mean()}).values().get(0));
var bpgt20180330 = ee.Number(dpgt20180330.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
var bpgt20190408 = ee.Number(dpgt20190408.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
var bpgt20190609 = ee.Number(dpgt20190609.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
var bpfr20200211 = ee.Number(dpfr20200211.reduceRegion({scale: 50, geometry: roifr, reducer: ee.Reducer.mean()}).values().get(0));
var bpfr20210319 = ee.Number(dpfr20210319.reduceRegion({scale: 50, geometry: roifr, reducer: ee.Reducer.mean()}).values().get(0));
var bpbs20200218 = ee.Number(dpbs20200218.reduceRegion({scale: 50, geometry: roibs, reducer: ee.Reducer.mean()}).values().get(0));
var bpbs20210315 = ee.Number(dpbs20210315.reduceRegion({scale: 50, geometry: roibs, reducer: ee.Reducer.mean()}).values().get(0));

// r^2. subsample pixels so faster computation
// var r2pol20160208 = ee.Number(pol20160208.sample({region: roiol, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pol20160329 = ee.Number(pol20160329.sample({region: roiol, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20140605 =  ee.Number(ptb20140605.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20150528 =  ee.Number(ptb20150528.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20190417 =  ee.Number(ptb20190417.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2psj20180601 =  ee.Number(psj20180601.sample({region: roisj, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2psj20180422 =  ee.Number(psj20180422.sample({region: roisj, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20160708 =  ee.Number(ptb20160708.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2psj20170719 =  ee.Number(psj20170719.sample({region: roisj, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20190324 =  ee.Number(ptb20190324.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2per20190610 =  ee.Number(per20190610.sample({region: roier, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pkc20150531 =  ee.Number(pkc20150531.sample({region: roikc, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pkc20150426 =  ee.Number(pkc20150426.sample({region: roikc, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20150409 =  ee.Number(ptb20150409.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2ptb20190613 =  ee.Number(ptb20190613.sample({region: roitb, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2psj20190713 =  ee.Number(psj20190713.sample({region: roisj, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2psj20190614 =  ee.Number(psj20190614.sample({region: roisj, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pkc20190608 =  ee.Number(pkc20190608.sample({region: roikc, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pbr20190624 =  ee.Number(pbr20190624.sample({region: roibr, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pbr20190419 =  ee.Number(pbr20190419.sample({region: roibr, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pgt20180330 =  ee.Number(pgt20180330.sample({region: roigt, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pgt20190408 =  ee.Number(pgt20190408.sample({region: roigt, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pgt20190609 =  ee.Number(pgt20190609.sample({region: roigt, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pfr20200211 =  ee.Number(pfr20200211.sample({region: roifr, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pfr20210319 =  ee.Number(pfr20210319.sample({region: roifr, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pbs20200218 =  ee.Number(pbs20200218.sample({region: roibs, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
var r2pbs20210315 =  ee.Number(pbs20210315.sample({region: roibs, scale: 50, numPixels: 4000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);

// regression r^2
// var rr2ptb20140605 = ee.Number(1).subtract(ee.Array(r2ptb20140605.aggregate_array('lsd')).subtract(ee.Array(r2ptb20140605.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20140605.aggregate_array('lsd')).subtract(ee.Array(r2ptb20140605.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2ptb20150528 = ee.Number(1).subtract(ee.Array(r2ptb20150528.aggregate_array('lsd')).subtract(ee.Array(r2ptb20150528.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20150528.aggregate_array('lsd')).subtract(ee.Array(r2ptb20150528.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2ptb20190417 = ee.Number(1).subtract(ee.Array(r2ptb20190417.aggregate_array('lsd')).subtract(ee.Array(r2ptb20190417.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20190417.aggregate_array('lsd')).subtract(ee.Array(r2ptb20190417.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2psj20180601 = ee.Number(1).subtract(ee.Array(r2psj20180601.aggregate_array('lsd')).subtract(ee.Array(r2psj20180601.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2psj20180601.aggregate_array('lsd')).subtract(ee.Array(r2psj20180601.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2psj20180422 = ee.Number(1).subtract(ee.Array(r2psj20180422.aggregate_array('lsd')).subtract(ee.Array(r2psj20180422.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2psj20180422.aggregate_array('lsd')).subtract(ee.Array(r2psj20180422.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2ptb20160708 = ee.Number(1).subtract(ee.Array(r2ptb20160708.aggregate_array('lsd')).subtract(ee.Array(r2ptb20160708.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20160708.aggregate_array('lsd')).subtract(ee.Array(r2ptb20160708.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2psj20170719 = ee.Number(1).subtract(ee.Array(r2psj20170719.aggregate_array('lsd')).subtract(ee.Array(r2psj20170719.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2psj20170719.aggregate_array('lsd')).subtract(ee.Array(r2psj20170719.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2ptb20190324 = ee.Number(1).subtract(ee.Array(r2ptb20190324.aggregate_array('lsd')).subtract(ee.Array(r2ptb20190324.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20190324.aggregate_array('lsd')).subtract(ee.Array(r2ptb20190324.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2per20190610 = ee.Number(1).subtract(ee.Array(r2per20190610.aggregate_array('lsd')).subtract(ee.Array(r2per20190610.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2per20190610.aggregate_array('lsd')).subtract(ee.Array(r2per20190610.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pkc20150531 = ee.Number(1).subtract(ee.Array(r2pkc20150531.aggregate_array('lsd')).subtract(ee.Array(r2pkc20150531.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pkc20150531.aggregate_array('lsd')).subtract(ee.Array(r2pkc20150531.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pkc20150426 = ee.Number(1).subtract(ee.Array(r2pkc20150426.aggregate_array('lsd')).subtract(ee.Array(r2pkc20150426.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pkc20150426.aggregate_array('lsd')).subtract(ee.Array(r2pkc20150426.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2ptb20150409 = ee.Number(1).subtract(ee.Array(r2ptb20150409.aggregate_array('lsd')).subtract(ee.Array(r2ptb20150409.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20150409.aggregate_array('lsd')).subtract(ee.Array(r2ptb20150409.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2ptb20190613 = ee.Number(1).subtract(ee.Array(r2ptb20190613.aggregate_array('lsd')).subtract(ee.Array(r2ptb20190613.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2ptb20190613.aggregate_array('lsd')).subtract(ee.Array(r2ptb20190613.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2psj20190713 = ee.Number(1).subtract(ee.Array(r2psj20190713.aggregate_array('lsd')).subtract(ee.Array(r2psj20190713.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2psj20190713.aggregate_array('lsd')).subtract(ee.Array(r2psj20190713.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2psj20190614 = ee.Number(1).subtract(ee.Array(r2psj20190614.aggregate_array('lsd')).subtract(ee.Array(r2psj20190614.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2psj20190614.aggregate_array('lsd')).subtract(ee.Array(r2psj20190614.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pkc20190608 = ee.Number(1).subtract(ee.Array(r2pkc20190608.aggregate_array('lsd')).subtract(ee.Array(r2pkc20190608.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pkc20190608.aggregate_array('lsd')).subtract(ee.Array(r2pkc20190608.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pbr20190624 = ee.Number(1).subtract(ee.Array(r2pbr20190624.aggregate_array('lsd')).subtract(ee.Array(r2pbr20190624.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pbr20190624.aggregate_array('lsd')).subtract(ee.Array(r2pbr20190624.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pbr20190419 = ee.Number(1).subtract(ee.Array(r2pbr20190419.aggregate_array('lsd')).subtract(ee.Array(r2pbr20190419.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pbr20190419.aggregate_array('lsd')).subtract(ee.Array(r2pbr20190419.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pgt20180330 = ee.Number(1).subtract(ee.Array(r2pgt20180330.aggregate_array('lsd')).subtract(ee.Array(r2pgt20180330.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pgt20180330.aggregate_array('lsd')).subtract(ee.Array(r2pgt20180330.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pgt20190408 = ee.Number(1).subtract(ee.Array(r2pgt20190408.aggregate_array('lsd')).subtract(ee.Array(r2pgt20190408.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pgt20190408.aggregate_array('lsd')).subtract(ee.Array(r2pgt20190408.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pgt20190609 = ee.Number(1).subtract(ee.Array(r2pgt20190609.aggregate_array('lsd')).subtract(ee.Array(r2pgt20190609.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pgt20190609.aggregate_array('lsd')).subtract(ee.Array(r2pgt20190609.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pfr20200211 = ee.Number(1).subtract(ee.Array(r2pfr20200211.aggregate_array('lsd')).subtract(ee.Array(r2pfr20200211.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pfr20200211.aggregate_array('lsd')).subtract(ee.Array(r2pfr20200211.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pfr20210319 = ee.Number(1).subtract(ee.Array(r2pfr20210319.aggregate_array('lsd')).subtract(ee.Array(r2pfr20210319.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pfr20210319.aggregate_array('lsd')).subtract(ee.Array(r2pfr20210319.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pbs20200218 = ee.Number(1).subtract(ee.Array(r2pbs20200218.aggregate_array('lsd')).subtract(ee.Array(r2pbs20200218.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pbs20200218.aggregate_array('lsd')).subtract(ee.Array(r2pbs20200218.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));
// var rr2pbs20210315 = ee.Number(1).subtract(ee.Array(r2pbs20210315.aggregate_array('lsd')).subtract(ee.Array(r2pbs20210315.aggregate_array('mean'))).pow(2).reduce('sum',[0]).divide(ee.Array(r2pbs20210315.aggregate_array('lsd')).subtract(ee.Array(r2pbs20210315.aggregate_array('lsd')).reduce('mean',[0])).pow(2).reduce('sum',[0])));

// // display calc values
// // print('rmsepol20160208', rmsepol20160208);
// // print('rmsepol20160329', rmsepol20160329);
// print('rmseptb20140605', rmseptb20140605);
// print('rmseptb20150528', rmseptb20150528);
// print('rmseptb20190417', rmseptb20190417);
// print('rmsepsj20180601', rmsepsj20180601);
// print('rmsepsj20180422', rmsepsj20180422);
// print('rmseptb20160708', rmseptb20160708);
// print('rmsepsj20170719', rmsepsj20170719);
// print('rmseptb20190324', rmseptb20190324);
// print('rmseper20190610', rmseper20190610);
// print('rmsepkc20150531', rmsepkc20150531);
// print('rmsepkc20150426', rmsepkc20150426);
// print('rmseptb20150409', rmseptb20150409);
// print('rmseptb20190613', rmseptb20190613);
// print('rmsepsj20190713', rmsepsj20190713);
// print('rmsepsj20190614', rmsepsj20190614);
// print('rmsepkc20190608', rmsepkc20190608);
// print('rmsepbr20190624', rmsepbr20190624);
// print('rmsepbr20190419', rmsepbr20190419);
// print('rmsepgt20180330', rmsepgt20180330);
// print('rmsepgt20190408', rmsepgt20190408);
// print('rmsepgt20190609', rmsepgt20190609);
// print('rmsepfr20200211', rmsepfr20200211);
// print('rmsepfr20210319', rmsepfr20210319);
// print('rmsepbs20200218', rmsepbs20200218);
// print('rmsepbs20210315', rmsepbs20210315);

// // print('bpol20160208', bpol20160208);
// // print('bpol20160329', bpol20160329);
// print('bptb20140605', bptb20140605);
// print('bptb20150528', bptb20150528);
// print('bptb20190417', bptb20190417);
// print('bpsj20180601', bpsj20180601);
// print('bpsj20180422', bpsj20180422);
// print('bptb20160708', bptb20160708);
// print('bpsj20170719', bpsj20170719);
// print('bptb20190324', bptb20190324);
// print('bper20190610', bper20190610);
// print('bpkc20150531', bpkc20150531);
// print('bpkc20150426', bpkc20150426);
// print('bptb20150409', bptb20150409);
// print('bptb20190613', bptb20190613);
// print('bpsj20190713', bpsj20190713);
// print('bpsj20190614', bpsj20190614);
// print('bpkc20190608', bpkc20190608);
// print('bpbr20190624', bpbr20190624);
// print('bpbr20190419', bpbr20190419);
// print('bpgt20180330', bpgt20180330);
// print('bpgt20190408', bpgt20190408);
// print('bpgt20190609', bpgt20190609);
// print('bpfr20200211', bpfr20200211);
// print('bpfr20210319', bpfr20210319);
// print('bpbs20200218', bpbs20200218);
// print('bpbs20210315', bpbs20210315);

// print('r2pol20160208', r2pol20160208);
// print('r2pol20160329', r2pol20160329);
print('r2ptb20140605', r2ptb20140605);
print('r2ptb20150528', r2ptb20150528);
print('r2ptb20190417', r2ptb20190417);
print('r2psj20180601', r2psj20180601);
print('r2psj20180422', r2psj20180422);
print('r2ptb20160708', r2ptb20160708);
print('r2psj20170719', r2psj20170719);
print('r2ptb20190324', r2ptb20190324);
print('r2per20190610', r2per20190610);
print('r2pkc20150531', r2pkc20150531);
print('r2pkc20150426', r2pkc20150426);
print('r2ptb20150409', r2ptb20150409);
print('r2ptb20190613', r2ptb20190613);
print('r2psj20190713', r2psj20190713);
print('r2psj20190614', r2psj20190614);
print('r2pkc20190608', r2pkc20190608);
print('r2pbr20190624', r2pbr20190624);
print('r2pbr20190419', r2pbr20190419);
print('r2pgt20180330', r2pgt20180330);
print('r2pgt20190408', r2pgt20190408);
print('r2pgt20190609', r2pgt20190609);
print('r2pfr20200211', r2pfr20200211);
print('r2pfr20210319', r2pfr20210319);
print('r2pbs20200218', r2pbs20200218);
print('r2pbs20210315', r2pbs20210315);


// //// embeddings /////
// // random forest regression per tree
// var ntreeE = 20;

// // per tree
// var treeE = function(seedE) {
//   seedE = ee.Number(seedE); // ensure it's an ee.Number
//   var rfE = ee.Classifier.smileRandomForest({
//     numberOfTrees: 1,
//     variablesPerSplit: 3,
//     minLeafPopulation: 10,
//     bagFraction: 0.632,
//     seed: seedE
//   })
//   .setOutputMode('REGRESSION')
//   .train({
//     features: tpts_strat_r,
//     classProperty: 'lsd',
//     inputProperties: ['scf', 'sno', 'cdm']});
// // 'A02', 'A06', 'A11', 'A43', 'A59', 
//   // Predict and rename
//   var predE = ee.Image.cat([
//     csj20180422.classify(rfE).rename(ee.String('rf_sj20180422_').cat(seedE.format('%d'))),
//     ctb20190324.classify(rfE).rename(ee.String('rf_tb20190324_').cat(seedE.format('%d'))),
//     cgt20190408.classify(rfE).rename(ee.String('rf_gt20190408_').cat(seedE.format('%d'))),
//     cfr20210319.classify(rfE).rename(ee.String('rf_fr20210319_').cat(seedE.format('%d'))),
//     cbs20210315.classify(rfE).rename(ee.String('rf_bs20210315_').cat(seedE.format('%d'))),
//                       ]);
//   return predE.reproject({crs: 'EPSG:4326', scale: 50});
// };

// // list of seeds
// var SeedsE = ee.List.sequence(1, ntreeE);

// // map over seeds to create image bands
// var treePredE = ee.ImageCollection(SeedsE.map(treeE)).toBands();

// // reduce across predictions, get mean and stdev, add lidar to image collection
// var psj20180422E = treePredE.select('.*rf_sj20180422_.*').multiply(csj20180422.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkca).rename('mean').addBands(treePredE.select('.*rf_sj20180422_.*').multiply(csj20180422.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkca)).addBands(sj20180422);
// var ptb20190324E = treePredE.select('.*rf_tb20190324_.*').multiply(ctb20190324.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkca).rename('mean').addBands(treePredE.select('.*rf_tb20190324_.*').multiply(ctb20190324.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkca)).addBands(tb20190324);
// var pgt20190408E = treePredE.select('.*rf_gt20190408_.*').multiply(cgt20190408.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkco).rename('mean').addBands(treePredE.select('.*rf_gt20190408_.*').multiply(cgt20190408.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkco)).addBands(gt20190408);
// var pfr20210319E = treePredE.select('.*rf_fr20210319_.*').multiply(cfr20210319.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkco).rename('mean').addBands(treePredE.select('.*rf_fr20210319_.*').multiply(cfr20210319.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkco)).addBands(fr20210319);
// var pbs20210315E = treePredE.select('.*rf_bs20210315_.*').multiply(cbs20210315.select('sno')).reduce(ee.Reducer.mean()).updateMask(lkid).rename('mean').addBands(treePredE.select('.*rf_bs20210315_.*').multiply(cbs20210315.select('sno')).reduce(ee.Reducer.stdDev()).rename('stdev').updateMask(lkid)).addBands(bs20210315);

// var dpsj20180422E = psj20180422E.select('mean').subtract(psj20180422.select('lsd'));
// var dptb20190324E = ptb20190324E.select('mean').subtract(ptb20190324.select('lsd'));
// var dpgt20190408E = pgt20190408E.select('mean').subtract(pgt20190408.select('lsd'));
// var dpfr20210319E = pfr20210319E.select('mean').subtract(pfr20210319.select('lsd'));
// var dpbs20210315E = pbs20210315E.select('mean').subtract(pbs20210315.select('lsd'));

// var rmsesj20180422E = ee.Number(dpsj20180422E.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20190324E = ee.Number(dptb20190324E.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsegt20190408E = ee.Number(dpgt20190408E.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsefr20210319E = ee.Number(dpfr20210319E.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roifr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsebs20210315E = ee.Number(dpbs20210315E.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibs, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();

// var bpsj20180422E = ee.Number(dpsj20180422E.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20190324E = ee.Number(dptb20190324E.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bpgt20190408E = ee.Number(dpgt20190408E.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
// var bpfr20210319E = ee.Number(dpfr20210319E.reduceRegion({scale: 50, geometry: roifr, reducer: ee.Reducer.mean()}).values().get(0));
// var bpbs20210315E = ee.Number(dpbs20210315E.reduceRegion({scale: 50, geometry: roibs, reducer: ee.Reducer.mean()}).values().get(0));

// var r2psj20180422E = ee.Number(psj20180422E.sample({region: roisj, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20190324E = ee.Number(ptb20190324E.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pgt20190408E = ee.Number(pgt20190408E.sample({region: roigt, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pfr20210319E = ee.Number(pfr20210319E.sample({region: roifr, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pbs20210315E = ee.Number(pbs20210315E.sample({region: roibs, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);

// Map.addLayer(psj20180422E.select('mean'), svis, 'psj20180422EE', false);
// Map.addLayer(ptb20190324E.select('mean'), svis, 'ptb20190324EE', false);
// Map.addLayer(pgt20190408E.select('mean'), svis, 'pgt20190408EE', false);
// Map.addLayer(pfr20210319E.select('mean'), svis, 'pfr20210319EE', false);
// Map.addLayer(pbs20210315E.select('mean'), svis, 'pbs20210315EE', false);

// print('rmsesj20180422E', rmsesj20180422E);
// print('rmsetb20190324E', rmsetb20190324E);
// print('rmsegt20190408E', rmsegt20190408E);
// print('rmsefr20210319E', rmsefr20210319E);
// print('rmsebs20210315E', rmsebs20210315E);

// print('bpsj20180422E', bpsj20180422E);
// print('bptb20190324E', bptb20190324E);
// print('bpgt20190408E', bpgt20190408E);
// print('bpfr20210319E', bpfr20210319E);
// print('bpbs20210315E', bpbs20210315E);

// print('r2psj20180422E', r2psj20180422E);
// print('r2ptb20190324E', r2ptb20190324E);
// print('r2pgt20190408E', r2pgt20190408E);
// print('r2pfr20210319E', r2pfr20210319E);
// print('r2pbs20210315E', r2pbs20210315E);


// //// snodas testing (interpolated) ////
// var SNOtb20140605 = ctb20140605.select('sno').rename('mean').addBands(tb20140605);
// var SNOtb20150528 = ctb20150528.select('sno').rename('mean').addBands(tb20150528);
// var SNOtb20190417 = ctb20190417.select('sno').rename('mean').addBands(tb20190417);
// var SNOsj20180601 = csj20180601.select('sno').rename('mean').addBands(sj20180601);
// var SNOsj20180422 = csj20180422.select('sno').rename('mean').addBands(sj20180422);
// var SNOtb20160708 = ctb20160708.select('sno').rename('mean').addBands(tb20160708);
// var SNOsj20170719 = csj20170719.select('sno').rename('mean').addBands(sj20170719);
// var SNOtb20190324 = ctb20190324.select('sno').rename('mean').addBands(tb20190324);
// var SNOer20190610 = cer20190610.select('sno').rename('mean').addBands(er20190610);
// var SNOkc20150531 = ckc20150531.select('sno').rename('mean').addBands(kc20150531);
// var SNOkc20150426 = ckc20150426.select('sno').rename('mean').addBands(kc20150426);
// var SNOtb20150409 = ctb20150409.select('sno').rename('mean').addBands(tb20150409);
// var SNOtb20190613 = ctb20190613.select('sno').rename('mean').addBands(tb20190613);
// var SNOsj20190713 = csj20190713.select('sno').rename('mean').addBands(sj20190713);
// var SNOsj20190614 = csj20190614.select('sno').rename('mean').addBands(sj20190614);
// var SNOkc20190608 = ckc20190608.select('sno').rename('mean').addBands(kc20190608);
// var SNObr20190624 = cbr20190624.select('sno').rename('mean').addBands(br20190624);
// var SNObr20190419 = cbr20190419.select('sno').rename('mean').addBands(br20190419);
// var SNOgt20180330 = cgt20180330.select('sno').rename('mean').addBands(gt20180330);
// var SNOgt20190408 = cgt20190408.select('sno').rename('mean').addBands(gt20190408);
// var SNOgt20190609 = cgt20190609.select('sno').rename('mean').addBands(gt20190609);
// var SNOfr20200211 = cfr20200211.select('sno').rename('mean').addBands(fr20200211);
// var SNOfr20210319 = cfr20210319.select('sno').rename('mean').addBands(fr20210319);
// var SNObs20200218 = cbs20200218.select('sno').rename('mean').addBands(bs20200218);
// var SNObs20210315 = cbs20210315.select('sno').rename('mean').addBands(bs20210315);

// var dptb20140605SNO = SNOtb20140605.select('mean').subtract(SNOtb20140605.select('lsd'));
// var dptb20150528SNO = SNOtb20150528.select('mean').subtract(SNOtb20150528.select('lsd'));
// var dptb20190417SNO = SNOtb20190417.select('mean').subtract(SNOtb20190417.select('lsd'));
// var dpsj20180601SNO = SNOsj20180601.select('mean').subtract(SNOsj20180601.select('lsd'));
// var dpsj20180422SNO = SNOsj20180422.select('mean').subtract(SNOsj20180422.select('lsd'));
// var dptb20160708SNO = SNOtb20160708.select('mean').subtract(SNOtb20160708.select('lsd'));
// var dpsj20170719SNO = SNOsj20170719.select('mean').subtract(SNOsj20170719.select('lsd'));
// var dptb20190324SNO = SNOtb20190324.select('mean').subtract(SNOtb20190324.select('lsd'));
// var dper20190610SNO = SNOer20190610.select('mean').subtract(SNOer20190610.select('lsd'));
// var dpkc20150531SNO = SNOkc20150531.select('mean').subtract(SNOkc20150531.select('lsd'));
// var dpkc20150426SNO = SNOkc20150426.select('mean').subtract(SNOkc20150426.select('lsd'));
// var dptb20150409SNO = SNOtb20150409.select('mean').subtract(SNOtb20150409.select('lsd'));
// var dptb20190613SNO = SNOtb20190613.select('mean').subtract(SNOtb20190613.select('lsd'));
// var dpsj20190713SNO = SNOsj20190713.select('mean').subtract(SNOsj20190713.select('lsd'));
// var dpsj20190614SNO = SNOsj20190614.select('mean').subtract(SNOsj20190614.select('lsd'));
// var dpkc20190608SNO = SNOkc20190608.select('mean').subtract(SNOkc20190608.select('lsd'));
// var dpbr20190624SNO = SNObr20190624.select('mean').subtract(SNObr20190624.select('lsd'));
// var dpbr20190419SNO = SNObr20190419.select('mean').subtract(SNObr20190419.select('lsd'));
// var dpgt20180330SNO = SNOgt20180330.select('mean').subtract(SNOgt20180330.select('lsd'));
// var dpgt20190408SNO = SNOgt20190408.select('mean').subtract(SNOgt20190408.select('lsd'));
// var dpgt20190609SNO = SNOgt20190609.select('mean').subtract(SNOgt20190609.select('lsd'));
// var dpfr20200211SNO = SNOfr20200211.select('mean').subtract(SNOfr20200211.select('lsd'));
// var dpfr20210319SNO = SNOfr20210319.select('mean').subtract(SNOfr20210319.select('lsd'));
// var dpbs20200218SNO = SNObs20200218.select('mean').subtract(SNObs20200218.select('lsd'));
// var dpbs20210315SNO = SNObs20210315.select('mean').subtract(SNObs20210315.select('lsd'));

// var rmsetb20140605SNO = ee.Number(dptb20140605SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20150528SNO = ee.Number(dptb20150528SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20190417SNO = ee.Number(dptb20190417SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsesj20180601SNO = ee.Number(dpsj20180601SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsesj20180422SNO = ee.Number(dpsj20180422SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20160708SNO = ee.Number(dptb20160708SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsesj20170719SNO = ee.Number(dpsj20170719SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20190324SNO = ee.Number(dptb20190324SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmseer20190610SNO = ee.Number(dper20190610SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roier, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsekc20150531SNO = ee.Number(dpkc20150531SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roikc, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsekc20150426SNO = ee.Number(dpkc20150426SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roikc, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20150409SNO = ee.Number(dptb20150409SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsetb20190613SNO = ee.Number(dptb20190613SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roitb, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsesj20190713SNO = ee.Number(dpsj20190713SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsesj20190614SNO = ee.Number(dpsj20190614SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roisj, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsekc20190608SNO = ee.Number(dpkc20190608SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roikc, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsebr20190624SNO = ee.Number(dpbr20190624SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsebr20190419SNO = ee.Number(dpbr20190419SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsegt20180330SNO = ee.Number(dpgt20180330SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsegt20190408SNO = ee.Number(dpgt20190408SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsegt20190609SNO = ee.Number(dpgt20190609SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roigt, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsefr20200211SNO = ee.Number(dpfr20200211SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roifr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsefr20210319SNO = ee.Number(dpfr20210319SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roifr, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsebs20200218SNO = ee.Number(dpbs20200218SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibs, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();
// var rmsebs20210315SNO = ee.Number(dpbs20210315SNO.pow(2).reduceRegion({reducer: ee.Reducer.mean(), geometry: roibs, scale: 50, maxPixels: 1e15}).values().get(0)).sqrt();

// var bptb20140605SNO = ee.Number(dptb20140605SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20150528SNO = ee.Number(dptb20150528SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20190417SNO = ee.Number(dptb20190417SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bpsj20180601SNO = ee.Number(dpsj20180601SNO.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
// var bpsj20180422SNO = ee.Number(dpsj20180422SNO.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20160708SNO = ee.Number(dptb20160708SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bpsj20170719SNO = ee.Number(dpsj20170719SNO.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20190324SNO = ee.Number(dptb20190324SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bper20190610SNO = ee.Number(dper20190610SNO.reduceRegion({scale: 50, geometry: roier, reducer: ee.Reducer.mean()}).values().get(0));
// var bpkc20150531SNO = ee.Number(dpkc20150531SNO.reduceRegion({scale: 50, geometry: roikc, reducer: ee.Reducer.mean()}).values().get(0));
// var bpkc20150426SNO = ee.Number(dpkc20150426SNO.reduceRegion({scale: 50, geometry: roikc, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20150409SNO = ee.Number(dptb20150409SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bptb20190613SNO = ee.Number(dptb20190613SNO.reduceRegion({scale: 50, geometry: roitb, reducer: ee.Reducer.mean()}).values().get(0));
// var bpsj20190713SNO = ee.Number(dpsj20190713SNO.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
// var bpsj20190614SNO = ee.Number(dpsj20190614SNO.reduceRegion({scale: 50, geometry: roisj, reducer: ee.Reducer.mean()}).values().get(0));
// var bpkc20190608SNO = ee.Number(dpkc20190608SNO.reduceRegion({scale: 50, geometry: roikc, reducer: ee.Reducer.mean()}).values().get(0));
// var bpbr20190624SNO = ee.Number(dpbr20190624SNO.reduceRegion({scale: 50, geometry: roibr, reducer: ee.Reducer.mean()}).values().get(0));
// var bpbr20190419SNO = ee.Number(dpbr20190419SNO.reduceRegion({scale: 50, geometry: roibr, reducer: ee.Reducer.mean()}).values().get(0));
// var bpgt20180330SNO = ee.Number(dpgt20180330SNO.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
// var bpgt20190408SNO = ee.Number(dpgt20190408SNO.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
// var bpgt20190609SNO = ee.Number(dpgt20190609SNO.reduceRegion({scale: 50, geometry: roigt, reducer: ee.Reducer.mean()}).values().get(0));
// var bpfr20200211SNO = ee.Number(dpfr20200211SNO.reduceRegion({scale: 50, geometry: roifr, reducer: ee.Reducer.mean()}).values().get(0));
// var bpfr20210319SNO = ee.Number(dpfr20210319SNO.reduceRegion({scale: 50, geometry: roifr, reducer: ee.Reducer.mean()}).values().get(0));
// var bpbs20200218SNO = ee.Number(dpbs20200218SNO.reduceRegion({scale: 50, geometry: roibs, reducer: ee.Reducer.mean()}).values().get(0));
// var bpbs20210315SNO = ee.Number(dpbs20210315SNO.reduceRegion({scale: 50, geometry: roibs, reducer: ee.Reducer.mean()}).values().get(0));

// var r2ptb20140605SNO = ee.Number(SNOtb20140605.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20150528SNO = ee.Number(SNOtb20150528.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20190417SNO = ee.Number(SNOtb20190417.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2psj20180601SNO = ee.Number(SNOsj20180601.sample({region: roisj, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2psj20180422SNO = ee.Number(SNOsj20180422.sample({region: roisj, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20160708SNO = ee.Number(SNOtb20160708.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2psj20170719SNO = ee.Number(SNOsj20170719.sample({region: roisj, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20190324SNO = ee.Number(SNOtb20190324.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2per20190610SNO = ee.Number(SNOer20190610.sample({region: roier, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pkc20150531SNO = ee.Number(SNOkc20150531.sample({region: roikc, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pkc20150426SNO = ee.Number(SNOkc20150426.sample({region: roikc, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20150409SNO = ee.Number(SNOtb20150409.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2ptb20190613SNO = ee.Number(SNOtb20190613.sample({region: roitb, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2psj20190713SNO = ee.Number(SNOsj20190713.sample({region: roisj, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2psj20190614SNO = ee.Number(SNOsj20190614.sample({region: roisj, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pkc20190608SNO = ee.Number(SNOkc20190608.sample({region: roikc, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pbr20190624SNO = ee.Number(SNObr20190624.sample({region: roibr, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pbr20190419SNO = ee.Number(SNObr20190419.sample({region: roibr, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pgt20180330SNO = ee.Number(SNOgt20180330.sample({region: roigt, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pgt20190408SNO = ee.Number(SNOgt20190408.sample({region: roigt, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pgt20190609SNO = ee.Number(SNOgt20190609.sample({region: roigt, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pfr20200211SNO = ee.Number(SNOfr20200211.sample({region: roifr, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pfr20210319SNO = ee.Number(SNOfr20210319.sample({region: roifr, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pbs20200218SNO = ee.Number(SNObs20200218.sample({region: roibs, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);
// var r2pbs20210315SNO = ee.Number(SNObs20210315.sample({region: roibs, scale: 50, numPixels: 5000, seed: 11}).reduceColumns({reducer: ee.Reducer.pearsonsCorrelation(), selectors: ['lsd', 'mean']}).get('correlation')).pow(2);

// Map.addLayer(SNOsj20180422.select('mean'), svis, 'SNOsj20180422', false);
// Map.addLayer(SNOtb20190324.select('mean'), svis, 'SNOtb20190324', false);
// Map.addLayer(SNOgt20190408.select('mean'), svis, 'SNOgt20190408', false);
// Map.addLayer(SNOfr20210319.select('mean'), svis, 'SNOfr20210319', false);
// Map.addLayer(SNObs20210315.select('mean'), svis, 'SNObs20210315', false);

// print('rmsetb20140605SNO', rmsetb20140605SNO);
// print('rmsetb20150528SNO', rmsetb20150528SNO);
// print('rmsetb20190417SNO', rmsetb20190417SNO);
// print('rmsesj20180601SNO', rmsesj20180601SNO);
// print('rmsesj20180422SNO', rmsesj20180422SNO);
// print('rmsetb20160708SNO', rmsetb20160708SNO);
// print('rmsesj20170719SNO', rmsesj20170719SNO);
// print('rmsetb20190324SNO', rmsetb20190324SNO);
// print('rmseer20190610SNO', rmseer20190610SNO);
// print('rmsekc20150531SNO', rmsekc20150531SNO);
// print('rmsekc20150426SNO', rmsekc20150426SNO);
// print('rmsetb20150409SNO', rmsetb20150409SNO);
// print('rmsetb20190613SNO', rmsetb20190613SNO);
// print('rmsesj20190713SNO', rmsesj20190713SNO);
// print('rmsesj20190614SNO', rmsesj20190614SNO);
// print('rmsekc20190608SNO', rmsekc20190608SNO);
// print('rmsebr20190624SNO', rmsebr20190624SNO);
// print('rmsebr20190419SNO', rmsebr20190419SNO);
// print('rmsegt20180330SNO', rmsegt20180330SNO);
// print('rmsegt20190408SNO', rmsegt20190408SNO);
// print('rmsegt20190609SNO', rmsegt20190609SNO);
// print('rmsefr20200211SNO', rmsefr20200211SNO);
// print('rmsefr20210319SNO', rmsefr20210319SNO);
// print('rmsebs20200218SNO', rmsebs20200218SNO);
// print('rmsebs20210315SNO', rmsebs20210315SNO);

// print('bptb20140605SNO', bptb20140605SNO);
// print('bptb20150528SNO', bptb20150528SNO);
// print('bptb20190417SNO', bptb20190417SNO);
// print('bpsj20180601SNO', bpsj20180601SNO);
// print('bpsj20180422SNO', bpsj20180422SNO);
// print('bptb20160708SNO', bptb20160708SNO);
// print('bpsj20170719SNO', bpsj20170719SNO);
// print('bptb20190324SNO', bptb20190324SNO);
// print('bper20190610SNO', bper20190610SNO);
// print('bpkc20150531SNO', bpkc20150531SNO);
// print('bpkc20150426SNO', bpkc20150426SNO);
// print('bptb20150409SNO', bptb20150409SNO);
// print('bptb20190613SNO', bptb20190613SNO);
// print('bpsj20190713SNO', bpsj20190713SNO);
// print('bpsj20190614SNO', bpsj20190614SNO);
// print('bpkc20190608SNO', bpkc20190608SNO);
// print('bpbr20190624SNO', bpbr20190624SNO);
// print('bpbr20190419SNO', bpbr20190419SNO);
// print('bpgt20180330SNO', bpgt20180330SNO);
// print('bpgt20190408SNO', bpgt20190408SNO);
// print('bpgt20190609SNO', bpgt20190609SNO);
// print('bpfr20200211SNO', bpfr20200211SNO);
// print('bpfr20210319SNO', bpfr20210319SNO);
// print('bpbs20200218SNO', bpbs20200218SNO);
// print('bpbs20210315SNO', bpbs20210315SNO);

// print('r2ptb20140605SNO', r2ptb20140605SNO);
// print('r2ptb20150528SNO', r2ptb20150528SNO);
// print('r2ptb20190417SNO', r2ptb20190417SNO);
// print('r2psj20180601SNO', r2psj20180601SNO);
// print('r2psj20180422SNO', r2psj20180422SNO);
// print('r2ptb20160708SNO', r2ptb20160708SNO);
// print('r2psj20170719SNO', r2psj20170719SNO);
// print('r2ptb20190324SNO', r2ptb20190324SNO);
// print('r2per20190610SNO', r2per20190610SNO);
// print('r2pkc20150531SNO', r2pkc20150531SNO);
// print('r2pkc20150426SNO', r2pkc20150426SNO);
// print('r2ptb20150409SNO', r2ptb20150409SNO);
// print('r2ptb20190613SNO', r2ptb20190613SNO);
// print('r2psj20190713SNO', r2psj20190713SNO);
// print('r2psj20190614SNO', r2psj20190614SNO);
// print('r2pkc20190608SNO', r2pkc20190608SNO);
// print('r2pbr20190624SNO', r2pbr20190624SNO);
// print('r2pbr20190419SNO', r2pbr20190419SNO);
// print('r2pgt20180330SNO', r2pgt20180330SNO);
// print('r2pgt20190408SNO', r2pgt20190408SNO);
// print('r2pgt20190609SNO', r2pgt20190609SNO);
// print('r2pfr20200211SNO', r2pfr20200211SNO);
// print('r2pfr20210319SNO', r2pfr20210319SNO);
// print('r2pbs20200218SNO', r2pbs20200218SNO);
// print('r2pbs20210315SNO', r2pbs20210315SNO);


// // plot distribution
// var plotsj20170129 = ui.Chart.feature.byFeature(psj20170129, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20170129', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20170719 = ui.Chart.feature.byFeature(psj20170719, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20170719', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20180304 = ui.Chart.feature.byFeature(psj20180304, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20180304', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20180422 = ui.Chart.feature.byFeature(psj20180422, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20180422', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20180601 = ui.Chart.feature.byFeature(psj20180601, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20180601', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20190325 = ui.Chart.feature.byFeature(psj20190325, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20190325', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20190614 = ui.Chart.feature.byFeature(psj20190614, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20190614', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
// var plotsj20190713 = ui.Chart.feature.byFeature(psj20190713, 'lsd', 'pred')
//   .setChartType('ScatterChart')
//   .setOptions({title: 'psj20190713', hAxis: {title: 'Lidar Observed SD (m)'},
//     vAxis: {title: 'Predicted Snow Depth (m)'}, pointSize: 3, aspectRatio: 1,
//     series: {0: {color: 'blue'}}
//   });
