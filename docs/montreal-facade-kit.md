# Original Montréal façade kit (#34)

The kit establishes an original retro streetscape for #35. It uses pale limestone,
brick, painted shopfronts, copper/slate roof profiles, dormers and exterior stairs.
It does not reconstruct real properties, depend on GIS downloads, or model a
historic landmark. Narrow frontages, dark glazing, broad cornices and restrained
colour changes carry the detail at rider height. No photographs or outside art
were used.

Serve the existing static Pages directory and navigate from the root PIN page to
`play/montreal/facades/` by entering that path, or use the link in the terrain viewer’s Guide & credits dialog. The preview is a standalone study;
it does not alter PIN forwarding, game state or the current ride renderer.
Use Rider view for the 1.65 m camera, the Ride along slider or canvas arrow keys
to move, and Distant view to see the lower-detail alternative. Entering the same
block seed reconstructs exactly the same geometry. The page uses relative URLs,
the bundled Three.js r149, and a local editable SVG atlas. No build or npm step
is required to publish it. `python3 -m http.server 3000 --bind 127.0.0.1
--directory ride-on-quest` works from the repository root (8000 is reserved in
Cloud).

![Rider-height block in 844 × 390 phone landscape viewport emulation](montreal-facade-landscape.png)

![Distant block with ornament removed](montreal-facade-distant.png)

## Editable sources

All sources are in `ride-on-quest/play/montreal/facades/`:

- `kit.mjs`: seeded block plans, component builders, indexed geometry batching,
  shared palette and raw buffer cost accounting.
- `atlas.svg`: original 512 × 256 artwork with eight 128 × 128 cells. Edit vector
  paths or colours directly. The documented palette and SVG swatches must stay
  in the same order: limestone, brick, glass, timber, copper, slate, ochre, trim.
- `workshop.mjs`: local rendering, lights, a 1.65 m camera and detail switching.
- `index.html` and `workshop.css`: accessible preview, controls and field notes.

`createKit(THREE)` exposes `building(plan, low)`, `storefront(plan)`,
`dormer(x, y, z, roofMaterial)`, `roof(plan, wallTop, low)` and
`staircase(plan)`. `finish()` returns one indexed `BufferGeometry` and clears the
builder's accumulated parts. Boxes and roof prisms provide the basic forms;
no external models, textures or conversion tools are needed.

## Reuse in #35

```js
import {planBlock, buildBlock} from './facades/kit.mjs';

// Use a stable route/block ID, not array order or the current clock.
const plan = planBlock('old-port:segment-17', 7);
const near = new THREE.Mesh(buildBlock(THREE, plan), sharedAtlasMaterial);
const far = new THREE.Mesh(buildBlock(THREE, plan, true), sharedAtlasMaterial);
// Place both in the same route-local group, then show one detail level.
```

`planBlock(seed, count)` accepts 1–32 frontages. The string seed drives widths
(6–10 m), depths (9–12 m), two/three upper storeys, two/three window bays,
cross/tall window patterns, awnings, shops and three roof profiles. A repeated
seed produces the same plan and buffers. Brick and stair variants are scheduled
among limestone frontages to ensure a mixed sample. The default nine-frontage
block is centred on local X, with its frontage at Z=0; Y is up and the street
is toward negative Z. Geometry uses metres, without terrain exaggeration.

For route placement, choose a seed per block, map local X to the street tangent,
and translate Y to the reviewed ground datum. Keep real footprints optional.
The plan describes original massing, not a property ownership or historic record.
Keep roads, junction sight lines, landmark sites and route clearance under the
placement code's control. The complete exterior stair projects about 5.8 m in
front of the façade: reserve a 6.5 m sidewalk/setback as in this study, or omit
stairs on narrow Old Montréal footways. Stairs are primarily a later-neighbourhood
variant. This study uses flat ground; #35 must solve sloping block foundations.

Load `atlas.svg` once using `TextureLoader`, `sRGBEncoding`, nearest sampling and
`generateMipmaps = false`, and share a single `MeshLambertMaterial` for all kit
meshes. Four-pixel cell gutters isolate atlas UVs. Both detail levels use the
same atlas and hard normals. Dispose replaced geometries, retain the shared
material/texture, and only render one detail level per block. The preview
switches at a camera-to-block distance of 65 m. For moving route cameras use
separate enter/exit thresholds around that value to prevent boundary flicker.

The distant geometry omits dormers, masonry edge trim, sills, mullions, awnings,
shop subdivisions and stair assemblies. It retains frontage widths, wall
materials, upper-window rhythm and the primary mansard/gable/flat roof profile.
It can also be generated directly on constrained devices by passing `true` as
the third `buildBlock` argument. No near geometry needs to be allocated in that
case. Full crossfades and route streaming belong to #35.

## Cost and verification

Default seed `saint-paul-34`, nine frontages:

| Resource | Street detail | Distant detail |
| --- | ---: | ---: |
| Triangles | 5,360 | 1,096 |
| Indexed vertices | 10,764 | 2,196 |
| Position/normal/UV/index buffers | 376,608 bytes | 76,848 bytes |
| Kit draw calls | 1 | 1 |

Distant geometry removes 79.6% of triangles and buffer bytes. Keeping both levels
resident costs 453,456 bytes of raw geometry; browser/GPU object overhead is
additional. The atlas is 1,753 source bytes and 524,288 decoded RGBA bytes
(512 KiB, no mipmaps). These are source/raw allocation costs, not compressed
network transfer or measured mobile VRAM. The static workshop files total about
22 KB before HTTP compression, in addition to the already-bundled Three.js.
The preview environment uses four instanced material batches; the whole scene
renders in five calls. Headless Chromium is a functional check, not an FPS or
physical GPU benchmark.

Automated checks:

```sh
node --test tests/facade-kit.test.mjs
node --test tests/*.test.cjs tests/*.test.mjs
/usr/bin/python3 -B -m unittest discover -s tests -v
# Optional: installed Playwright + Chromium, with the static server running.
node tests/facade-kit-browser.cjs http://127.0.0.1:3000 /workspace/issue34
```

The Node tests verify seeded variations, identical buffers, atlas cell gutters,
finite normals/positions, index bounds, batching, reusable elements, primary
roof heights, and lower-detail costs across multiple seeds. Existing map,
trainer and save tests remain part of the full suite. The browser smoke test
checks repeatable rendered geometry, seed changes, camera movement, detail
switching and missing-atlas recovery. It checks 1440 × 1000 desktop,
844 × 390 phone landscape and 390 × 844 phone portrait for overflow and renders
screenshots. The installed-window check launches an actual headless Chromium
`--app` window, asserts standalone display mode, exercises the distance
controls and enters fullscreen. This is browser emulation, not installation on
a phone. Physical phone readability, touch ergonomics, installed PWA behaviour
on iOS/Android, mobile performance and real cycling-speed review remain pending.

The phone viewport screenshots were inspected: dark window shapes, pale stone,
brick bands and copper silhouettes remain distinct, shopfronts read at street
level, and no control or field-note text overflows horizontally. Roof ornament
is intentionally absent in the distant view. There is no claim of surveyed
height, actual façade fidelity or rider hardware validation.

Recorded verification: 71 Node tests, 19 Python tests, map schema/asset checks
and Pages file checks passed. The optional browser smoke test passed with
Chromium 156.0.8078.79 using software WebGL; no page errors occurred.
[Browser results](montreal-facade-browser-results.json) record viewport sizes
and full-scene counts. Both screenshots above come from that checked browser
run, not an offline illustration.


The kit is now used by the [starter circuit street population](montreal-street-population.md)
with stable road IDs, land/road/reserve filtering, terrain-matched foundations
and resident-chunk detail switching. That guide records the #35 integration.
