# Old Port street population (#35)

The 5.2145 km starter circuit now has a rider-height street view using the
original #34 façade kit. Start at the PIN, choose the Montréal pilot, and start
the Old Montréal demo or connected-bike ride. **Map view** switches back to the
existing north-up view; pause still shows the overview. The Mount Royal ride
keeps its current map view. Street-art load failures leave the map ride usable.

This is an authored streetscape, not a cadastral reconstruction. The road graph,
IDs, course order, geometry, distance, ascent, physical profiles, turn choices,
trainer control and save format are unchanged. No route edits require #27
coordination. The street camera is 1.65 m above the rendered 25 m terrain;
trainer grades and displayed physical elevation continue to use the independent
filtered road profiles. Street terrain has no relief exaggeration. No new
landmark models are introduced; #37 still supplies their recognizable forms.

## Placement and reproducibility

`play/montreal/streets.mjs` is a pure placement stage. It uses stable edge IDs,
canonical endpoint orientation, segment/slot IDs and separate left/right seeds.
Sorting edges makes input-array order irrelevant. Widths, shopfronts, window
rhythms, roofs and gaps vary without source building footprints. Saint-Paul uses
two upper storeys of limestone shops and 1–3 m frontage gaps; other streets mix
limestone/brick, two/three upper storeys and 3–9 m gaps. Copper and slate roofs
vary independently on each side. At 20 km/h an 8 m frontage passes in about
1.4 seconds: large windows, shop colour bands and primary roof profiles carry
the rhythm. This is a spatial/software review, not a physical cycling study.

Placement bounds include cornices, windows, dormers and the full awning. Exterior
stairs are omitted along this narrow pilot. Candidate footprints must clear
**all** mapped roads by at least 6 m; the generated frontage setback is 9 m and
its conservative envelope actually retains at least 7.5 m from road centres.
Water is excluded using the shipped 3 m GRHQ shoreline. Footprint bounds are
sampled at 2 m intervals, and plots with more than 1.5 m of terrain range are
omitted. Plot collisions and the selected source footprint's entire bounding
box are excluded, preventing duplicate massing.

Eighteen 22 m turn/start disks leave space around sharp course turns and the
finish. Three 50 m disks reserve the existing Old Port, Place d’Armes and
Bonsecours pilot cue anchors. These are authored visibility/placement reserves,
not surveyed landmark footprints or final #37 locations. Both travel directions
share exactly the same geometry. Street cues remain readable HUD elements.
Reserves and river banks deliberately interrupt the rows rather than filling
every open space with a building.

Whole buildings belong to 100 m spatial chunks, never to clipped tile fragments.
Near detail enters within 65 m; existing near chunks leave at 85 m to avoid
boundary flicker. Chunks beyond 280 m are disposed. One material/atlas is shared
across procedural chunks; far detail removes the kit ornament. Geometry is
created only for resident chunks, rather than every façade at startup.

Each building has a horizontal upper structure above its sampled ground maximum.
Its wall bottoms meet the **actual terrain triangles** minus a 0.15 m skirt.
Bilinear interpolation would differ on noncoplanar grid cells, so `groundAt`
uses the renderer's triangle diagonal. Foundations therefore stay attached across
terrain cells and building-chunk borders. Broad/high foundations and omissions
on steeper plots are creative departures to keep the pilot clear and legible.

Roads/sidewalks are painted onto the terrain itself, avoiding intersection or
floating ribbons. The moving terrain patch extends beyond the fog distance.
Its 2048 × 2048 road texture uses a fixed 0.5 m world texel lattice; moving
between patches translates by integer texels rather than shifting road edges.
The render keeps the existing 3 m water mask and source route centrelines.
These stylized widths and colours do not establish real cycling restrictions.

## Selective #33 footprint

One reviewed MRNF footprint, **8575986**, is a neutral, untextured massing reference
among the original façades. Other sample buildings either crowd reserved corners,
lie inside the 6 m road margin, or are unnecessary for this pilot. Selection
does not imply the building's historic identity or a reconstructed façade.
The #33 exporter supplies 32 triangles in a 3,400-byte GLB with a deterministic
7 m **estimated** height and estimated flat roof. Its base is resampled with
`groundAt`; the roof remains horizontal. No municipal model download is needed.

`play/montreal/buildings/footprint.json` preserves the source rings, producer,
version, licence, modifications, terrain hash, mesh hash and estimation flags.
The strict `footprint-mesh.mjs` reader supports only the local, untextured,
indexed single-primitive GLB emitted by this exporter. It does not fetch general
glTF resources or extensions. The published third-party notices include MRNF,
Ville de Montréal, CC BY 4.0 and the modifications.

Reproduce the asset without network access:

```sh
node tools/package-street-footprint.cjs /workspace/footprint-a
node tools/package-street-footprint.cjs /workspace/footprint-b
diff -r /workspace/footprint-a /workspace/footprint-b
cmp /workspace/footprint-a/footprint.glb ride-on-quest/play/montreal/buildings/footprint.glb
```

## Verification

Run from the repository root with Node 24 and the existing pinned GIS environment:

```sh
node --test tests/pilot-buildings.test.mjs
node --test tests/*.test.cjs tests/*.test.mjs
/usr/bin/python3 -B -m unittest discover -s tests -v
node tools/validate-map.cjs tests/fixtures/montreal-mini.json
node tools/check-map.mjs
# Optional Playwright/Chromium review; start the static server first.
node tests/pilot-buildings-browser.cjs http://127.0.0.1:3000 /workspace/issue35
```

The Node tests compare repeated placements and reordered input edges, check
road/reserve clearances over the complete population, test exact foundation
contact and verify reproduction, attribution, malformed-mesh rejection and
clearance of the selected source GLB. Existing 150 W ride tests finish the
5.2145 km loop in both directions, with save recovery on every road, and keep
the Mount Royal/manual-resistance checks.

The optional browser review uses the **real 3 m shoreline**, independently audits
road/reserve distances, compares two complete runtime populations, and sweeps the
full loop every 5 m in both directions. It retains a frame every 500 m and
forward/reverse views on Saint-Paul, McGill and the Place d’Armes/Bonsecours
approaches. The review inspects these frames for floating buildings, road
intrusion and chunk/terrain seams. Terrain-painted roads replaced the ribbon
geometry after the first visual pass exposed ground poking through it.

The browser also exercises street/map switching, pause/reload/resume, phone
landscape/portrait, optional-art failure, the unchanged mountain view, Chromium
standalone app-window mode and fullscreen. This is headless software WebGL and
viewport emulation; physical phone readability, touch ergonomics, installed PWA
behaviour, hardware performance and real bike review remain pending. The
5 m sweep is spatial sampling, not continuous real-time/FPS validation.

The new street renderer retains a 512 KiB atlas, about 15.3 MiB of decoded
shoreline and a 16 MiB road texture, plus chunk geometry and render buffers.
The existing map renderer remains allocated for immediate switching and has its
own textures. These are raw allocation estimates, not measured mobile VRAM.
Physical Android budgeting belongs to #49; no device FPS claim is made.

## Recorded review results

Two runtime builds with the real shoreline are identical: **356 procedural
buildings plus one selected footprint**, across 13 named corridors of the same
5,214.512 m source loop. A façade is within 60 m of 97.6% of the 5 m samples;
the farthest sampled distance is 78.73 m in an intentionally open/reserved area.
Placement rejects 22 wet plots, 121 reserved plots, 15 steep plots and six plots
that overlap the selected footprint’s bounding box. The smallest procedural
road-centre clearance is 7.50 m. All three landmark reserves and 18 turn/start
reserves are empty. These checks cover the conservative rendered extents, not
just façade centres.

The full forward/reverse software-WebGL sweep rendered 1,043 poses per direction,
with no page errors. Peak observed counts were **28,088 triangles, 11 draw calls
and 15 resident chunks**. These are scene-count observations, not hardware FPS.
Khronos glTF Validator reported no errors or warnings for the selected mesh.
The unit suite, existing ride tests and static map/asset checks also pass.

[Machine-readable browser results](street-views/results.json) include the actual
shoreline-based placements’ counts, reserves, clearances, repeat comparison,
capture list and renderer limits. The checked views below are 844 × 390 browser
landscape captures with a 1.65 m camera.

### Two street rhythms

Saint-Paul: lower limestone shops, closer gaps and independently varied roofs.

![Saint-Paul forward](street-views/saint-paul-forward.png)

McGill: mixed brick/limestone rows, taller variations and more spacing.

![McGill forward](street-views/mcgill-forward.png)

The reverse views confirm that the same rows and open junctions remain legible:
[Saint-Paul](street-views/saint-paul-reverse.png),
[McGill](street-views/mcgill-reverse.png).

### Landmark approaches and loop review

The open Place d’Armes and Bonsecours approaches are reserved for later models,
not filled with invented historic buildings:

![Place d’Armes approach](street-views/place-armes-forward.png)

![Bonsecours approach](street-views/bonsecours-forward.png)

Reverse approaches: [Place d’Armes](street-views/place-armes-reverse.png) and
[Bonsecours](street-views/bonsecours-reverse.png).

The complete 500 m snapshot review is retained for checking placement rhythm,
waterfront gaps and terrain/chunk continuity:

| Distance | View | Distance | View |
| --- | --- | --- | --- |
| 0 m | [Start](street-views/loop-0000.png) | 500 m | [Waterfront](street-views/loop-0500.png) |
| 1,000 m | [View](street-views/loop-1000.png) | 1,500 m | [View](street-views/loop-1500.png) |
| 2,000 m | [View](street-views/loop-2000.png) | 2,500 m | [View](street-views/loop-2500.png) |
| 3,000 m | [View](street-views/loop-3000.png) | 3,500 m | [View](street-views/loop-3500.png) |
| 4,000 m | [View](street-views/loop-4000.png) | 4,500 m | [View](street-views/loop-4500.png) |
| 5,000 m | [Return](street-views/loop-5000.png) | | |

Current ride UI: [landscape](street-views/pilot-landscape.png),
[portrait](street-views/pilot-portrait.png),
[standalone/fullscreen window](street-views/standalone.png). These views and the
geometry audits showed no floating houses, street-blocking façades or visible
terrain/building tile cracks in the sampled review. Continuous real-time riding
and physical Android/iOS review remain separate follow-ups.

Final local validation: all 76 Node tests and 19 Python tests passed, together
with map schema/asset/attribution checks, Pages entry-file checks and
`git diff --check`. The optional browser smoke/review run also passed.
