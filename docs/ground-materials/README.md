# Old Port ground materials

[Issue #94](https://github.com/KingBain/ride-on-quest/issues/94) supplies the
art and texture factory for #95. The eight drawings use a fixed seed and
five shades each. Every square below shows two repeats across and two down.
Each tile covers 4 × 4 metres at 128 × 128 pixels. The grass blades, water
strokes and timber grain wrap through the borders. Stone courses have joints
at tile boundaries just as they do within a tile.

![Eight numbered repeating materials](swatches.png)

## Rider-height check

![Day and night material samples at 1.65 metres](rider.png)

Each pair shows the same flat plane by day and at night. The camera is
1.65 m above the surface with a 65° vertical field of view and 23° downward
pitch to expose nearby detail. Each frame is 384 × 180. These are material
studies rendered with Mesa GLES 3.2 software rendering. They omit the game HUD,
terrain relief, road markings and additive road lighting. The night frames
multiply RGB by (0.23, 0.32, 0.49) as in the street shader. The dark asphalt
stays distinct from the lighter quay and sidewalk. Recheck that boundary in
#95 with the road lighting enabled and the camera moving.

## Lookup and fallback

Use the [Old Port land-cover grid](../old-port-land-cover.md). Its canopy bit
never changes the underlying material. Layer numbers start at zero.

| Surface ID | Grid name | Array layer | Material |
| --- | --- | --- | --- |
| 0 | unknown | −1 | Keep existing terrain colour |
| 1 | water | 0 | Blue-green river with short reflected highlights |
| 2 | grass | 1 | Grass and scattered tufts |
| 3 | hardscape | 2 | Concrete with 2 m joints |
| 4 | road | 3 | Fine asphalt aggregate |
| 5 | quay | 4 | Staggered 1 × 0.5 m granite blocks |
| 6 | cobbles | 5 | Staggered 25 cm limestone setts |
| 7 | timber | 6 | 25 cm boards with end fasteners |
| 8 | gravel | 7 | Loose gravel and chips |

Import `groundTexture`, `layerFor` and `metres` from
`play/montreal/ground-materials.mjs`. Allocate once when entering Montréal
with WebGL2. Bind the returned Three.js texture to a high-precision
`sampler2DArray`. Keep the existing ground on WebGL1 or when the grid is
missing. Pass the packed grid byte to `layerFor` for CPU queries. A negative
result means fallback. Never sample layer −1, which can clamp to water.

For the GPU, mask off canopy and validate IDs 1–8 before subtracting one.
Sample at continuous east/south metres divided by four. Hardware repeat
keeps derivatives continuous across boundaries. Use unwrapped UV derivatives
for mip selection if neighbouring fragments select different layers. Blend
colours only after resolving discrete IDs. Match the street shader's direct
RGB values and apply lighting once. Preserve the precise road canvas and
harbour shapes. Dispose the texture on scene teardown.

## Seasonal palettes and cost

For #43, pass a partial object keyed by surface ID to `groundTexture(T, palette)`.
For example, `{[surface.grass]: [0x596036, 0x80763b, 0x9e9147, 0xb8a950, 0xdac57d]}`
recolours the same grass strokes for autumn. Supply five 24-bit RGB integers
in shadow-to-highlight order. Unspecified surfaces retain their defaults.
Replace palettes on a season change, keeping day and night in the shader.

- The module is 5,029 bytes, or 2,159 bytes using Node gzip level 9.
  The game needs no image requests or source photographs. The two PNGs here
  are review evidence outside the Pages directory.
- One RGBA8 array holds eight layers. Base CPU data occupies 524,288 bytes,
  plus a 16,384-byte temporary shade buffer per tile during generation.
  GPU storage is 699,040 bytes including all eight mip levels before driver
  overhead. Layers have independent mip chains.
- Run `node --test tests/ground-materials.test.mjs` from the repository root.
  The release pixels, mappings, seasonal isolation, texture settings and
  day/night contrast are covered. A separate GLES check sampled a 384 × 180
  window at level zero across negative and positive UVs and compared every
  pixel with the repeated source bytes in each layer.
