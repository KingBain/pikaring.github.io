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

## Terrain tiles for Old Port and Mount Royal

Use the pinned environment above, including NumPy 2.2.4. The terrain command uses the two full MNT sheets and GRHQ archive from the same cache. The earlier Old Port clips stop east of Mount Royal.

```sh
python tools/geo/terrain.py --work "$work"
terrain=$(python tools/geo/terrain.py --work "$work" --offline)
gdallocationinfo -wgs84 -valonly "$terrain/profiles.tif" -73.587 45.504
```

Expect about 195.391 m at this Mount Royal point. The two runs should print or capture the same directory. Keep it outside the Pages site. See [source credits](../../CREDITS.md).

The 6 km square starts at easting 296000.5 and northing 5044000.5 in EPSG:2950. Rows increase southward and columns eastward. See `terrain.json` for SHA-256 digests, grid coordinates, versions, sources and control heights. The manifest includes the following outputs.

- `profiles.tif` retains float32 bare-earth metres in CGVD28 for road profiles. The 1 m mosaic includes 12 extra samples on each side. GDAL honours both source NoData values and prefers valid 31H12SE data at overlaps. Interpolate voids within 10 m and fail on unresolved gaps. The initial build needed no interpolation.
- `water.tif` is the aligned 1 m GRHQ mask. Each near vertex takes its centre water bit and averages only pixels of the same class in its 25 × 25 m window. This limits shoreline blending. A narrow channel may miss the coarse vertices. Use the finer mask for detailed banks.
- `<spacing>-<row>-<column>.bin` spans 1 km. Tile indices run from 0 through 5. Each tile contains 41 × 41 vertices at 25 m or 11 × 11 at 100 m, including all four edges. For N vertices, read N signed little-endian 16-bit centimetre heights in row-major order, then ceil(N / 8) water bytes. Vertex i uses bit i modulo 8 of byte floor(i / 8), least significant bit first, with no row padding. Divide heights by 100 for metres.

The 100 m grid uses every fourth near vertex. Every decoded tile is checked against its shared grid, including duplicated edges. When drawing mixed detail, stitch intermediate fine vertices to the coarse edge to avoid cracks. The renderer is tracked in #25.

The build checks the four pinned 1 m controls within 1 cm. Nearest vertices can differ after averaging and horizontal displacement. The pilot rejects differences above 2 m at 25 m spacing and 5 m at 100 m spacing at these points. These thresholds are regression checks for this area.

## Publish the terrain preview

From the repository root, run the following with the pinned environment. Use the same external cache as above. Omit `--offline` on the first build if the source files are missing.

```sh
terrain=$(python tools/geo/terrain.py --work "$work" --offline)
python tools/geo/package_preview.py "$terrain"
node --test tests/montreal-preview.test.mjs
python -m http.server 8000 --bind 127.0.0.1 --directory ride-on-quest
```

Visit [the preview PIN page](http://127.0.0.1:8000/#montreal). The normal PIN route still opens the current game. See the [overview screenshot](../../docs/montreal-preview.jpg) and [published attribution](../../ride-on-quest/play/THIRD_PARTY_NOTICES.md).

Three geographic files ship in `play/montreal/`. The binary starts with ASCII `MTL1` and concatenates the 36 row-major tiles at 25 m followed by the 36 at 100 m. Each level shares its samples with the near grid. The decoder verifies shared heights and water flags. The renderer varies triangle spacing with screen scale and distance from the focus point. Coarse cells use a triangle fan at fine edges. The 2001 × 2001 monochrome PNG samples the 1 m water mask every 3 m, including both edges. Its northwest sample maps to (0, 0) in the local east/south frame. The shader colours the continuous terrain surface using that mask. Very narrow water features may disappear between samples.

Check all three views, mixed-detail edges, zoom, pan, rotation and missing-asset handling. The preview reads no ride state. Relief exaggeration is visual only. Colour bands suggest land cover and do not represent a vegetation survey.

## Automated map checks and full rebuilds

Every pull request runs **Montréal map** with Node 24. The check validates the synthetic runtime map, exercises invalid schemas and checks the actual preview assets against `data/montreal-assets.json`. It also checks the published notices for the three GIS sources. No GIS download or deployment occurs on pull requests.

After the workflow lands on the default branch, choose **Actions → Montréal map → Run workflow**. The full job uses Debian 13 and checks the installed GIS versions against `environment.yml`. It caches only the raw downloads keyed by the source manifest. The importer verifies every cached input before use. If the verified cache is damaged, delete the corresponding Actions cache and rerun. Review upstream changes before replacing a source pin.

The job rebuilds the terrain pilot, shoreline, tiles and static assets twice. The second pass is offline. Both runs regenerate the outputs even when a previous build exists. A mismatch fails the job. The downloadable `montreal-MTL1-<version>` artifact contains `terrain.bin`, `shore.png`, `roads.json`, `THIRD_PARTY_NOTICES.md` and `build.json`. The version is the SHA-256 of the build manifest. The manifest records source and stage hashes along with file checksums. The Pages workflow continues to publish the checked-in site independently.

To repeat the checks from the repository root in the pinned environment, use an external work directory as above.

```sh
node tools/validate-map.cjs tests/fixtures/montreal-mini.json
node tools/check-map.mjs
node --test tests/map-contract.test.cjs tests/montreal-preview.test.mjs tests/map-build.test.mjs
python -B -m unittest discover -s tests -v
output=$(python -B -m tools.geo.build_map --work "$work")
node tools/check-map.mjs "$output"
```

Add `--offline` to the build command to disallow downloads on both passes. For an intentional asset update, inspect the new preview and credits, copy the reviewed assets into `ride-on-quest/play/montreal/`, and update their SHA-256 values in `data/montreal-assets.json` from the reviewed `build.json`. Commit them together. The workflow never updates those pins automatically.

## Pilot road overlay

The [selection](../../data/montreal-corridors.json) requests whole segments within the 6 km square. Both municipal bulk downloads (Géobase and Réseau cyclable) returned HTTP 403 on 20 December 2026. The pilot uses the [source manifest](../../data/montreal-sources.json) fallback AQréseau+ for local roads, collectors and Route verte. Preserve the [attribution and warning](../../ride-on-quest/play/THIRD_PARTY_NOTICES.md).

```sh
python -B -m tools.geo.roads --work "$work"
python -B -m tools.geo.roads --work "$work" --offline
cmp "$work/roads.json" ride-on-quest/play/montreal/roads.json
node --test tests/montreal-preview.test.mjs
```

The queries filter by geographic envelope and curated source IDs. Reject out-of-grid points instead of trimming route ends. The graph uses fractional [row, column] positions on the 25 m grid. Node IDs encode east and south decimetres. Edge IDs combine layer and object ID for the pinned editions. Recheck IDs when updating the source. Reversed copies of identical geometry share one edge. Only common endpoints at decimetre precision join the graph. Interior crossings stay separate for review, including overpasses.

Both proposed game courses start at Rue Berri and Rue de la Commune Est. The 5.21 km loop follows Route verte and the canal before returning through Old Montréal via McGill, Notre-Dame and Saint-Paul. The 9.10 km point-to-point climb uses Route verte, Avenue du Mont-Royal, Voie Camillien-Houde and Chemin Olmsted. The two Berri links belong to both courses. See the [overlay](../../docs/montreal-corridors.jpg) or use the distance buttons in the terrain preview.

The graph has 144 edges and 144 nodes in one component, no unused segments and no detected interior crossings or overlaps. Each course lists +1 for forward and −1 for reverse traversal relative to edge geometry. Bidirectional travel applies to the game only. Real cycling access, permitted direction and seasonal restrictions remain unknown.

## Road heights

The standalone roads command also builds the terrain from the pinned MNT and GRHQ inputs. The combined build reuses that pass. Keep raw inputs and the native mosaic outside Pages. Run `node --test tests/gradients.test.mjs` for the shipped course checks.

Sample the 1 m mosaic bilinearly along the projected polyline. Before smoothing, interpolate reviewed spans between the two approach heights. In `gradeSeparations`, list contiguous edge IDs in source direction and measure both offsets from the first edge's start in metres. The Berri alignment uses 180–225 m across two edges to remove an apparent crossing spike near 45.518° N, 73.567° W. This assumes the lower cycling alignment and needs field confirmation. No surveyed deck heights are available.

Apply a median over each sample and its immediate neighbours, then a Gaussian weighted by shortest distance along connected roads (12 m standard deviation, 36 m radius). Retain terminal heights. Nearby disconnected roads cannot influence each other through this filter. Check the [profile contract and grade limits](../../docs/montreal-map.md#montréal-ride-profiles) before changing the filter or the pilot extent.
