# Old Montréal building survey

20 December 2026 · [#32](https://github.com/KingBain/ride-on-quest/issues/32)

Use the [Québec building register](https://www.donneesquebec.ca/recherche/dataset/referentiel_bati) for pilot footprints in #33. Keep a source ID per polygon. Use original façades in #34. The municipal catalogue identifies the available files, but the tile boundaries and contents are still unverified.

![North-up plan and illustrative massing at Saint-Paul Est and Saint-Laurent](montreal-block.svg)

## Ville-Marie inventory

| Ville de Montréal edition | CityGML resources listed by Données Québec | Access check |
| --- | --- | --- |
| [2009](https://www.donneesquebec.ca/recherche/dataset/vmtl-maquette-numerique-batiments-citygml-lod2-avec-textures) | VM01_2009 through VM18_2009, individual ZIPs | DGN, DWG, [DXF index](https://donnees.montreal.ca/fr/dataset/68f256ec-6dac-4921-98f9-9826db1a15fa/resource/a86a296f-21c9-425e-a9b3-4b43ee61b24e/download/indexbatiments3d.dxf) and test archive VM08 returned 403 |
| [2013 archive](https://www.donneesquebec.ca/recherche/dataset/vmtl-maquette-numerique-plateau-mont-royal-batiments-lod2-avec-textures) | VM01_2013 through VM18_2013 | DXF index returned 403 |
| [2016](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiment-3d-2016-maquette-citygml-lod2-avec-textures2) | VM_2016_GML_01_09 and VM_2016_GML_10_18 | DWG index returned 403 |
| [2020](https://www.donneesquebec.ca/recherche/dataset/vmtl-batiments-3d-2020-maquette-lod2-avec-textures) | VM_2020_GML_01_06, VM_2020_GML_07_12 and VM_2020_GML_13_18 | All three archives returned 403 |

All four editions list 18 tile numbers. The [federal catalogue](https://open.canada.ca/data/en/dataset/68f256ec-6dac-4921-98f9-9826db1a15fa) points to the same municipal DXF. VM08 was an access probe. No spatial assignment can be made from the numbering alone. Once the index is accessible, check its CRS, intersect its labelled polygons with the ride and sample block, and compare the matching 2009 and 2020 building envelopes. Check the Sud-Ouest boundary separately on the canal approach. CityGML parsing, texture extraction and repair costs remain unmeasured.

The catalogues list [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Preserve the creator, dataset, source, licence and modifications. The archives could not be checked for separate image credits, third-party rights or notices. No municipal photography, logos or textures were imported.

## Gaps and currency

The initial 458-feature screen stopped at 45.497° N. Clipping the Old Port path in EPSG:2950 against that window left 1,205 m outside, including Rue Wellington, Rue Smith and the Lachine Canal path. Extending the southern edge to 45.490° N retained every ID and added 221 features. Use the extended query for this circuit only. The mountain and island need separate coverage checks.

The extended WFS response returned all 679 matches for BATI20260601. Source dates were 2015 (2), 2016 (644), 2018 (4) and 2022 (29). Producers were Ville de Montréal (641), Gouvernement du Québec (34) and Ressources naturelles Canada en partenariat avec le gouvernement du Québec (4). Retain those credits when expanding the sample.

- **Saint-Paul Est at Saint-Laurent** — all seven selected shapes use 2016 aerial photography. Review changes since 2016 before modelling individual façades.
- **Eastern waterfront** — IDs 8238021, 8238022 and 8238023 use April 2022 imagery, newer than the latest listed municipal model. Compare these footprints before using older solids. A newer image alone does not prove a building changed.
- **Canal approach** — expansion resolves the query boundary gap. Feature counts alone cannot establish building completeness. Keep open spaces clear until their use is verified.

## Scale and conversion cost

The [survey](../tools/geo/block_survey.py) selects seven IDs, projects longitude and latitude into EPSG:2950, and uses the same east/south origin as the ride. It checks projected area against the register within 1%, simplifies at 0.25 m and checks area again. The plan shows route centrelines in orange. All seven footprints clear the lines, with the closest at 4.63 m. This measures horizontal registration only. Check the actual road width and pavement before placement.

The [mesh probe](../tools/geo/block-review.cjs) uses bundled Three.js to extrude each polygon on a flat base. Two courtyards remain open. Every roof area agrees with the simplified polygon within 1 m². The oblique diagram illustrates the outlines at a uniform 12 m test height. The register altitude fields do not provide verified roof heights.

The seven shapes produced 468 triangles and 16,848 bytes of unindexed float32 positions before normals, materials or compression. One local run took about 0.4 s for the initial screen and 0.2 s for mesh generation including process startup. These figures do not predict mobile frame time. The buffer uses XYZ metres with east, up and south axes relative to pilot (4560, 3260). Keep it outside Pages. #33 still needs terrain alignment, a height policy and runtime packaging.

## Reproduce

Use the [pinned GIS environment](../tools/geo/README.md) and Node 24. The survey checks a digest of sorted geometry and properties, excluding volatile service IDs and request times. A changed edition requires review.

```sh
set -eu
work=$(mktemp -d)
url=$(node -p "require('./data/montreal-sources.json').sources.find(s=>s.id==='footprints').surveyUrl")
curl -fsSL "$url" -o "$work/footprints.json"
python -B -m tools.geo.block_survey "$work/footprints.json" > "$work/block.json"
node tools/geo/block-review.cjs "$work"
cmp "$work/block.svg" docs/montreal-block.svg
sha256sum "$work/sample.f32"
```

Two independent downloads yielded the same mesh SHA-256, `13cfc7f74dce0ffb5f055ccd078b8fe798e0d9231de4803ecfe3931026962823`.

Derived from Gouvernement du Québec, MRNF, Référentiel québécois sur les bâtiments (Ville de Montréal), and [AQréseau+](https://www.donneesquebec.ca/recherche/dataset/adresses-quebec), accessed 20 December 2026 under CC BY 4.0. Selected, projected, simplified, extruded and illustrated for review. See [credits](../CREDITS.md).

## Tiled building exporter (#33)

`tools/geo/buildings.cjs` consumes the survey's `block.json` independently of WFS
conversion. It writes glTF 2.0 binary tiles and `buildings.json` **outside the
checkout**. It never edits the Pages artifact. Municipal CityGML and textures
are not dependencies. Node 24 and the bundled Three.js are sufficient; no npm
installation is needed.

The source adapter must deliver unique integer source IDs, closed polygon rings,
positive projected area, and local east/south metres. The existing adapter
rejects invalid MRNF polygons and simplifies topology at 0.25 m. The exporter
also rejects open, self-intersecting, touching or overlapping courtyard rings,
invalid heights, duplicate IDs, missing terrain, and triangulation area mismatch.
It fails the build rather than silently filling holes or repairing solids.
Multipart source features currently need a reviewed stable part-ID adapter; the
seven-building survey produces one polygon per ID.

No verified roof heights are available in this sample. Register altitude fields
are deliberately unused. Missing heights use 2–4 storeys: take the first 32 bits
of SHA-256 of the decimal source ID, modulo 3, add 2, multiply by 3.2 m and add
0.6 m. These are illustrative massing estimates, not surveyed dimensions or
inferred actual floor counts. A future source adapter can supply a verified,
finite `heightMetres` in (0, 300]. Every building records `heightEstimated` and
`rooflineEstimated`; the current roofline is always an estimated flat roof.
Measured roof geometry will require a new adapter and meshing implementation,
while GLB remains the runtime format.

Sample the packaged terrain bilinearly at each wall vertex. Wall bottoms extend
0.25 m below that surface to hide small seams; a horizontal roof sits at the
highest footprint vertex plus the selected height. Courtyard walls and open
courtyard roofs remain present. This is alignment to the shipped 25 m terrain,
not surveyed foundation height, pavement, or alignment to the full 1 m mosaic.

Tiles use 250 m east/south cells selected by the outer ring's mean vertex
position. Whole buildings stay in one tile. Positions are local to the tile;
the glTF node translates them into the pilot's east/up/south frame in metres,
with absolute CGVD28 Y. Each tile batches one material and one indexed primitive.
Position/normal pairs share vertices; hard edges retain separate normals. No
textures or external buffers are required. Metadata records source IDs, index
ranges, heights and estimation flags, ground range, roof area, bounds, byte size,
vertex/triangle counts, and SHA-256 for every tile. Input and terrain digests
identify the exact build inputs. `buildings.json` carries source attribution;
keep it alongside exported GLBs when distributing derived samples.

From the repository root, after downloading and verifying the MRNF response as
above, use the pinned Python executable (`/usr/bin/python3` in the Cloud setup):

```sh
/usr/bin/python3 -B -m tools.geo.block_survey "$work/footprints.json" > "$work/block.json"
node tools/geo/buildings.cjs "$work/block.json" ride-on-quest/play/montreal/terrain.bin "$work/mesh-a"
node tools/geo/buildings.cjs "$work/block.json" ride-on-quest/play/montreal/terrain.bin "$work/mesh-b"
diff -r "$work/mesh-a" "$work/mesh-b"
node --test tests/buildings.test.cjs
```

Review `buildings.json`: seven buildings, two courtyards, matching output hashes,
finite ground ranges, and reported mesh sizes are the real-sample acceptance
checks. Open the GLBs in an independent glTF viewer before runtime integration.
Synthetic automated tests additionally inspect GLB headers, buffers and indices,
roof triangle winding and uncovered courtyards, normals, metre orientation,
sloping ground contact, batching, and rejection of invalid inputs. They do not
substitute for the seven-building MRNF rebuild or mobile rendering measurements.

Verified #33 sample (20 December 2026): the live MRNF response passed the
survey's pinned sorted-geometry/property digest. Two independent CLI builds
produced identical GLBs and manifests. Seven buildings retain both courtyards
across three tiles: 468 triangles, 1,066 indexed position/normal vertices,
36,300 total GLB bytes. Each tile uses one material and one primitive.

| Tile | Triangles | Vertices | GLB bytes | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| 4250-3250 | 36 | 86 | 3,804 | `136279b9382693127ac9cec9e2e0381f40cbcb67fdd925494dce2257d72762e0` |
| 4500-3000 | 120 | 268 | 9,464 | `b05e553cc805598f205d5230c3d5af09b0a0a29bb3bc87032d5988c56a2b2162` |
| 4500-3250 | 312 | 712 | 23,032 | `fa772ec9a85614b6ef5d3f4c7db13de2d68c4817be82ca2779fe9c01595481bc` |

Khronos `gltf-validator` reported zero errors and warnings for every real tile.
An independent OGR union of roof triangles matched each simplified footprint
(including both holes in building 8559592), with outside and missing areas each
below 0.001 m² per building from float32 rounding. The regression limit is
0.01 m². Ground samples range from 16.4204 to 24.6304 m CGVD28 across the block.
Every exported vertex retains its source east/south position within 0.1 mm;
every bottom vertex matches packaged terrain minus 0.25 m and every roof vertex
matches its declared roof height within 0.1 mm. Roof winding faces upward.

The attributed [seven-building fixture](../tests/fixtures/montreal-buildings.json)
retains the projected/simplified MRNF inputs for offline regression tests.
`tests/buildings.test.cjs` checks the real mesh counts, repeatability, orientation,
metadata and ground contact. `tests/test_buildings.py` independently compares
roof polygon unions using OGR and runs the CLI twice. The full checks passed:
65 JavaScript tests, 19 Python tests, and map schema/asset/attribution checks.
No generated building assets are shipped in Pages. Visual viewer review,
mobile performance, façade detail and measured rooflines remain follow-up work.
