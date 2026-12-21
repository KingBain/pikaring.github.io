# Old Port building density · #103

The integrated free ride at 844 × 390, starting from `/?world=montreal`. The top distance shows the sampled location. The side odometer only counts simulated pedalling. These are original game buildings arranged for the views from the bicycle. The new blocks are illustrative rather than surveyed addresses.

| Location | Before (4482d57) | After |
| --- | --- | --- |
| Rue Smith | ![Smith before](baseline-right-smith.png) | ![Warehouses behind the park](after-right-smith.png) |
| Smith in reverse | ![Bare slope](baseline-left-smith.png) | ![Stepped warehouse row](after-left-smith.png) |
| Return toward the canal | ![Open horizon](baseline-left-approach.png) | ![Cross street beyond the turn](after-left-approach.png) |
| Rue Ann | ![Turn before](baseline-right-turn.png) | ![Turn framed by buildings](after-right-turn.png) |
| McGill approaching Saint-Jacques | ![Park before](baseline-right-mcgill.png) | ![Stone façades behind the trees](after-right-mcgill.png) |
| Saint-Laurent in reverse | ![Exposed intersection](baseline-left-corner.png) | ![View across the intersection](after-left-corner.png) |
| Saint-Paul | ![Blank side walls](baseline-right-paul.png) | ![Windows on exposed sides](after-right-paul.png) |
| South waterfront | ![Open quay](baseline-right-south.png) | ![New inland row with river view](after-right-south.png) |

## Coverage

The shipped shoreline yields 599 existing ordinary buildings plus 237 new ones. The 22 authored runs use the shared façade kit with a brick warehouse palette near the canal and more limestone in the old town. Each candidate tries progressively smaller plots or a deeper setback. The original terrain, route, buildings, landmarks, trees and furniture stay in place. With no cover file, the new pass is skipped.

Every 10 m along the 5.21 km loop, check each side for an ordinary façade anchor within 85 m and less than 24 m ahead or behind. Omit the river-facing side for the first 2,350 m. The test counts 809 side samples. Gaps fell from 76 to 33, a 57% reduction. This measures proximity. Buildings can still be obscured by slopes or other scenery. The Smith stretch no longer has an empty sample. The planted space at the Rue Ann bend and landmark clearings remain open.

## Rendering and verification

| Forward sample | Draw calls before → after | Triangles before → after |
| --- | ---: | ---: |
| Canal | 26 → 30 | 60,394 → 64,250 |
| Smith | 26 → 29 | 29,892 → 35,436 |
| Ann | 23 → 25 | 36,978 → 41,516 |
| McGill | 20 → 26 | 42,652 → 49,202 |

Chromium 138 with SwiftShader showed 4,856 additional bytes of non-audio resource bodies and no new textures. Across 22 captures the highest draw count was 37 both times. The moving samples at the beacon were about 20 FPS both ways in both revisions. This short software run does not establish sustained Android performance. Revisit the canal and McGill under #49 with the physical trainer and installed app.

Serve each revision's ride-on-quest directory as the site root, then use the branch's Playwright script against each server. Use CHROMIUM_PATH to select the local executable. The default Node tests use coarse terrain water. For the exact counts above, use an 8-bit grayscale copy of the shipped shore raster.

```sh
REVIEW_DENSITY=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/before baseline
REVIEW_DENSITY=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/after after
convert ride-on-quest/play/montreal/shore.png -depth 8 gray:/tmp/shore.gray
SHORE_GRAY=/tmp/shore.gray node --test --test-name-pattern='second rows' tests/pilot-buildings.test.mjs
```
