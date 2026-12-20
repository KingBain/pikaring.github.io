# Montréal runtime map contract v1

The [synthetic loop](../tests/fixtures/montreal-mini.json) is a complete example for the [validator](../tools/validate-map.cjs). It represents a triangle with a reverse traversal of the final edge. Its heights and roads are invented and it is not a production route.

## Delivery boundary

The target is one UTF-8 JSON object packaged locally as `window.RQ.mapData` before the game initializes. The importer owns projection, terrain preparation and asset conversion. Validate its JSON before writing the static bundle. No runtime mapping service or world selector is needed.

The shipped game still uses the [original unversioned layout](island-dependency-audit.md). This document defines the target for #22 and #26. Do not feed the fixture to the existing renderer. The Montréal pilot resolves stable road IDs, supports urban turns and uses physical road heights. Keep this example in tests.

## Identity and compatibility

| Required field | Meaning |
| --- | --- |
| schemaVersion | Integer 1. Change for incompatible field or semantic changes. Reject unsupported versions. |
| worldId | Literal `montreal`. |
| revision | Stable ID for one map release. Change when topology, road direction, geometry, elevation or route semantics change. A label translation alone need not change it. |

IDs match `^[a-z][a-z0-9-]*$`. Each collection has its own namespace. Keys in JSON objects must be unique at generation time. Array entries with duplicate IDs fail validation. Keep IDs stable across sorting and localization. Keep translated display names outside identity fields. Never recycle a retired ID for an unrelated object.

For #20, persist worldId, revision, road ID, distance from endpoint a and travel direction. Resolve array indices only in memory. Treat missing or incompatible map identity as a migration case. Preserve earned progress and historical tracks, and offer a valid spawn before riding again. Never silently reinterpret a road number or replay an incompatible ghost.

## Terrain and coordinates

`island` is the grid envelope. The retained field name describes geography, not a choice of worlds.

- `lat0, lon0` and `lat1, lon1` are the northwest and southeast sample centres in WGS84 decimal degrees. West longitudes are negative. Latitude decreases southward and longitude increases eastward.
- `rows` and `cols` are integer sample counts of at least two. `cell` is the positive square sample spacing in metres. All grid positions use fractional `[row, column]` within inclusive bounds from `[0, 0]` to `[rows - 1, cols - 1]`.
- The local origin is the northwest sample. Three.js uses x east, z south and y up, in metres. Compute x as column × cell and z as row × cell. For geographic output, interpolate latitude by row / (rows − 1) and longitude by column / (cols − 1) between the respective bounds. Verify projection error at control points when importing real data (#22). This linear mapping is an approximation.
- `elev` and `water` are rows × cols matrices. Elevation is a finite physical height in metres relative to the named `verticalDatum`. Use the same datum throughout a release. Resolve missing heights before export. The boolean mask marks water explicitly, including water above sea level. Never infer it from an elevation threshold.
- Measure road distance along the horizontal polyline in metres. Grade is signed rise divided by horizontal run in travel direction (0.05 means 5%). Keep rendering exaggeration out of physics, ascent and FIT exports.

## Graph and route selection

| Field | Rules |
| --- | --- |
| roads.nodes | Dictionary from node ID to grid position. A shared node creates a junction. A geometric crossing alone does not. |
| roads.edges | Nonempty array. Each edge has a unique id, distinct node IDs a and b, and pts sorted from a to b. Include at least two points. First and last must equal the referenced nodes exactly. Adjacent points must differ. |
| courses | Nonempty array of id, start and end node IDs, boolean loop and an ordered nonempty roads array of edge IDs. From start, traverse each edge toward its other endpoint. The walk must end at end. Loop is true exactly when start equals end. Use a separate lap count for repeated loops. V1 permits each road only once per course. |
| roles | default, race and trial each reference a course ID. Race and FTP trial require closed loops. The pilot can use one loop for all three roles. |
| trialStarts | Nonempty array of node IDs on the trial loop. Resolve the outgoing edge in course order. |
| places | Dictionary from place ID to grid position. Places do not create junctions. |
| landmarks and features | Arrays of point anchors with id, kind and at. Kind is an asset or feature key in ID format. Both arrays may be empty. Polygon layers and detailed model metadata are outside this initial contract. |

Travel direction +1 follows a → b and −1 follows b → a. Distance s always measures from a, even in reverse. For example, the fixture starts at port, reaches market and quay, then follows diagonal backwards to port. With a 100 m cell, the first edge is 200 m long.

## Validation and failure behaviour

Run from the repository root with Node.js 24.

```sh
node tools/validate-map.cjs tests/fixtures/montreal-mini.json
node --test tests/map-contract.test.cjs
```

The CLI reads JSON as data. Invalid JSON, a missing file or a failed check returns exit code 1 and reports the first failure on stderr. Removing the market node gives `road north.b unknown node market`. The validator never edits the input. The future build must stop before replacing the last valid artifact. At runtime a failed validation should disable ride startup and show a map error without touching saves.

The validator checks required fields and tolerates extra metadata. It cannot detect duplicate object keys after JSON parsing, verify the real-world accuracy of coordinates, confirm asset availability or guarantee global graph reachability. Check these during generation. The validator is currently a development tool and is not yet wired into Pages or startup.

## Montréal ride profiles

The pilot adds `roads.profile` with `spacingMetres: 5`, `verticalDatum: "EPSG:5713"` (CGVD28) and `scale: 1.0`. Each edge stores `profileCm` as integer centimetres from a to b, including both endpoints. Divide the horizontal polyline into the nearest whole number of 5 m intervals, with at least one interval. All edges at a junction share one height. Traverse the same samples backwards to reverse a ride. Sum positive differences for ascent.

The ride model uses signed rise over run within 20 m on each side, shortened to half the edge length and clipped at endpoints. The builder flags adjacent samples above 15% in either direction for review by failing the build. Physics uses the full filtered grade. Existing trainer commands limit the requested grade to −10% through +15% after rider settings. Preview relief has no effect on these calculations. The original unversioned map keeps its 0.2 scale.

See the [generation and crossing notes](../tools/geo/README.md#road-heights) for the pilot's assumptions.
