# Montréal pilot importer

Run from the repository root. This prepares the sheet index and optional terrain clips for #23 and #24. The [source manifest](../../data/montreal-sources.json) controls the area, URLs and SHA-256 pins. The [runtime contract](../../docs/montreal-map.md) describes the later game export.

## Run

Use the pinned environment or an existing installation with the same Python, GDAL, GEOS and PROJ versions. The importer checks the four versions before downloading.

```sh
conda env create -f tools/geo/environment.yml
conda activate ride-geo
python -B -m unittest discover -s tests -v
work="$HOME/.cache/ride-on-quest/montreal"
python tools/geo/import_map.py --work "$work"
python tools/geo/import_map.py --work "$work" --terrain
python tools/geo/import_map.py --work "$work" --terrain --offline
```

The first run downloads only the provincial index (about 6 MB). The terrain option downloads about 1.04 GB more. Use a work directory outside the checkout with room for temporary files. The importer keeps raw files in `raw/` and prints the output directory. Its name is the SHA-256 of `import.json`, which includes the clip digests. The two terrain runs should print the same path. The offline run recomputes the clips, verifies the inputs and compares the newly built outputs with the existing files.

A failed download or checksum leaves the previous output untouched. For a damaged cache, move the reported file aside and retry online. If the publisher has changed the source, review the new catalogue entry, coverage and [credits](../../CREDITS.md) before changing a pin. The digests identify the reviewed bytes and are not publisher signatures. Repeatability is measured with the same toolchain. Different native compression builds can produce different GeoTIFF bytes.

## Coordinates and heights

- Input uses OGC:CRS84 longitude, latitude in degrees. The sheet polygons are intersected with the pilot window and densified before projection. The report's footprint coordinates are projected metres, so use the accompanying CRS when reading the geometry.
- Horizontal coordinates use NAD83(CSRS) / MTM zone 8 (EPSG:2950). The 1 m sample grid covers the projected extent rounded outward. Each output has the same dimensions and origin. Only the part inside the sheet and the pilot is populated.
- Québec's [MNT catalogue](https://www.donneesquebec.ca/recherche/dataset/produits-derives-de-base-du-lidar) specifies orthometric metres in CGVD28 (EPSG:5713, HTv2.0, epoch 1997). Preserve physical heights. The vertical reference is recorded in the report from the catalogue, separately from the rasters' horizontal CRS. No vertical conversion or game exaggeration is applied.
- For easting E and northing N, use the first pixel centre (E0, N0) in `originCentreMetres`. Column = (E − E0) / cell and row = (N0 − N) / cell. Local x = E − E0, z = N0 − N and y = physical elevation. The outer pixel corner is half a cell northwest of the centre.
- Use `Grid.to_grid` and `Grid.lonlat` for projection and inverse projection. Linear interpolation of the two geographic corners is approximate. At the three pilot controls in the tests it differed by up to 0.76 m. Recheck before expanding the extent.

## Output checks

Both sheets use nearest-neighbour clipping. GDAL reads each source's own NoData value and writes −9999 outside the cutline and at missing cells. When combining the sheets, ignore these missing values. Check the seam and remaining holes before generating game tiles. Never infer water from missing or low elevations.

Each sheet entry records the number of in-grid control points verified within 0.01 m. The Mount Royal control in the manifest lies outside the Old Port pilot. For a direct spot check set the output folder as follows.

```sh
output=$(python tools/geo/import_map.py --work "$work" --terrain --offline)
gdallocationinfo -wgs84 -valonly "$output/31H05NE.tif" -73.555 45.499
gdallocationinfo -wgs84 -valonly "$output/31H12SE.tif" -73.553 45.507
```

Expected heights are approximately 13.66 m and 17.063 m. See the manifest for attribution and the original sources. No data is published by this command.

## Shoreline and water masks

Use the same environment and external work directory. The first run downloads Québec's GRHQ regional archive 00 (about 33 MB) and verifies the SHA-256 in the [manifest](../../data/montreal-sources.json).

```sh
python tools/geo/water.py --work "$work"
water=$(python tools/geo/water.py --work "$work" --offline)
gdallocationinfo -wgs84 -valonly "$water/old-port.tif" -73.5521258 45.497475
```

The canal sample should read 1. Each GeoTIFF stores complementary masks in one bit per cell. Water is 1 and land is 0. Both use EPSG:2950 with north at the top.

| Review image | Raster | Spacing | Coverage |
| --- | --- | --- | --- |
| [Montréal](../../docs/montreal-water.png) | `montreal.tif` | 5 m | Island, surrounding channels and Lachine Canal |
| [Old Port](../../docs/old-port-water.png) | `old-port.tif` | 1 m | Same grid as the terrain pilot |

Use the GeoTIFFs for sampling. The PNGs show water in blue and land in cream, with partial coverage shaded to keep thin channels visible. See [credits](../../CREDITS.md) for attribution.

The importer reads surface polygons from unit 00AB, repairs invalid geometry, preserves island holes and checks clipped polygons before rasterization. GDAL may warn about organizing a polygon with over 100 parts. Keep full ring processing enabled. Every cell touched by water is marked, so narrow channels survive but banks can shift by up to one cell along each axis. Spacing describes the grid, not survey accuracy. Tributaries outside this unit and streams mapped only as lines may be absent. Do not use the overview for detailed land classification beyond Montréal.

`water.json` records the source, versions, grid dimensions, hashes, repair counts and checked points in name, longitude, latitude, class order. The build also checks that five land samples occupy distinct edge-connected regions. To refresh the review images after inspecting a new build, copy `montreal.png` and `old-port.png` to the linked paths. Keep the archive and full rasters outside the repository.
