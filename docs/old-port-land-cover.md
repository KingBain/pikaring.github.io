# Old Port land cover

Issue #93 supplies the shared lookup for #95, #96 and #97. The ride renderer
continues to use its existing materials until #95. The overview, road graph,
shoreline and terrain files are unchanged.

## Rebuild

Use Node 24 and the GDAL command line tools (tested with GDAL 3.10.3).
Keep the original tile outside the published directory. From the repository
root, download once or use a previously cached copy.

```sh
curl -fL https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N45W075_Map.tif -o /tmp/worldcover.tif
node tools/build-land-cover.mjs /tmp/worldcover.tif /tmp/old-port.lc
cmp /tmp/old-port.lc ride-on-quest/play/montreal/old-port.lc
node --test tests/land-cover.test.mjs
```

The generator verifies the tile SHA-256 before use and never downloads data.
A missing or changed tile fails the full build. The checked-in result works
offline. To deliberately omit all ESA classes, run
`node tools/build-land-cover.mjs --local-only /tmp/local.lc`.
This preserves the roads, water and authored edits with zero inferred canopy.
Keep this fallback separate from the release asset.

## Grid and sources

The 6 km pilot uses EPSG:2950. The NW sample centre is E 296000.5,
N 5044000.5. Local x increases east, z increases south. The crop includes
shore.png columns 1250–1750 and rows 800–1700. Sample centres span
x 3750–5250 m and z 2400–5100 m. The Old Port route spans roughly
x 4083–4903 and z 2755–4769. The half-cell outer bounds for GDAL are
299749, 5038899, 301252, 5041602 (west, south, east, north).

[ESA WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) is a
nominal 10 m classification in EPSG:4326. Nearest-neighbour sampling at 3 m
keeps class IDs aligned with the shoreline. Detail remains limited by the
source. Class 10 sets a canopy hint and leaves the underlying ground unknown.
30 suggests grass and 50 suggests built hardscape. Other values, including
ESA water, fall back to existing terrain unless local data resolves them.
Tree cover is a broad placement hint. Check actual clearances before placing
trunks. Published credits and adaptation terms are in the
[third-party notices](../ride-on-quest/play/THIRD_PARTY_NOTICES.md).

## Lookup

Import from `play/montreal/land-cover.mjs`. Call `loadCover()` once during
Montréal asset preparation and share the result. If loading fails, retain
the existing renderer and pass null to sample. No fetch runs on import.

```js
const value = sample(data, x, z);
const material = value & surfaceMask;
const trees = Boolean(value & canopy);
```

| Low seven bits | Meaning |
| --- | --- |
| 0 | Unknown, keep existing terrain |
| 1 | River or harbour water |
| 2 | Grass |
| 3 | Generic hardscape |
| 4 | Road pavement |
| 5 | Quay stone |
| 6 | Cobbles |
| 7 | Timber deck |
| 8 | Gravel |

Each sample uses the nearest centre. Outside the half-cell bounds, invalid
coordinates or absent data return zero. For GPU lookup use nearest filtering
and texel centres at ((column + 0.5) / 501, (row + 0.5) / 901), north first.
Avoid interpolating numeric IDs. Retain the existing precise road markings,
pier meshes and basin outlines at close range.

The Québec GRHQ shore and #91 inlets replace coarse water classifications.
Stone extends up to 18 m inland from inlet edges. The authored patches in
the generator suggest Saint-Paul cobbles, gravel and a green strip. These
are art direction, not surveyed materials. Land overrides preserve canopy
and skip water. Pier decks cover water only at the surface. The 7.2 m road
wins at crossings. Use the underlying harbour geometry for boat placement.

## Size and validation

The LC01 header identifies this grid and revision. Byte pairs hold a run
length (1–255) followed by a packed value, in row-major order. The released
file is 34,188 bytes. Decoding yields 501 × 901 bytes (451,401 bytes, about
441 KiB). Encoded and decoded buffers together occupy 485,589 bytes before
runtime overhead. A future single-channel GPU copy adds about 441 KiB
before driver overhead. The local-only file is 15,392 bytes.

The tests verify the release digest, decoder bounds, all four corners, the
route at intervals of at most one metre, the beacon, all 11 berths, material
samples, canopy over pavement and the fallback. Regenerate and review the
digest when changing any source, patch or grid definition.
