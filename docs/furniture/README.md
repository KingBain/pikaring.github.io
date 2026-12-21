# Street furniture placement · #97

These views use the integrated Old Port ride at 844 × 390 with the original hero and HUD. The test advances the real course to each stop, so the top distance shows the capture location. The side odometer counts simulated pedalling. The reverse Saint-Laurent stop is 27 m further along the forward route so the rider approaches the same cluster from the other side.

| Location | Before (e241640) | After |
| --- | --- | --- |
| Waterfront near the wheel | ![Open quay](baseline-right-wheel.png) | ![Life ring between the pier and promenade](after-right-wheel.png) |
| Waterfront, forward | ![Stone apron](baseline-right-docks.png) | ![Bike dock on paving](after-right-docks.png) |
| Waterfront, reverse | ![Reverse quay](baseline-left-docks.png) | ![Patio with the river beyond](after-left-docks.png) |
| Boulevard Saint-Laurent, forward | ![Corner before](baseline-right-corner.png) | ![Bicycle sign and café](after-right-corner.png) |
| Boulevard Saint-Laurent, reverse | ![Reverse corner before](baseline-left-corner.png) | ![Open approach to the turn](after-left-corner.png) |
| Rue Saint-Paul Est | ![Shopfronts before](baseline-right-shops.png) | ![Café terrace and hydrant](after-right-shops.png) |

[Shared pilot street camera at Saint-Laurent](pilot.png)

## What gets placed

With the shipped shoreline and planted cover, the loop has 48 bicycle signs, 60 hydrants, 22 café patios, eight bike docks and 15 life rings. The placements are authored game scenery. They do not claim to represent surveyed municipal assets. French signage and the final asset review remain in #41.

The 7.2 m road and 11.6 m outer curb widths define the sidewalk. The cover grid screens out incompatible surfaces. Without the grid the extra props stay off. Existing #91 mooring posts are shared as exclusion points. Water, vessels, piers, buildings, landmarks, tree crowns, turn clearances and other furniture constrain the remaining candidates.

## Review and cost

Serve each revision's ride-on-quest directory as the site root. Run the branch's Playwright script against e241640 in baseline mode, then the branch in after and missing modes. Set CHROMIUM_PATH when Chromium is outside the default location.

```sh
REVIEW_FURNITURE=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/base baseline
REVIEW_FURNITURE=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/current after
REVIEW_FURNITURE=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/fallback missing
```

| Sample | Calls before → after | Triangles before → after |
| --- | ---: | ---: |
| Waterfront forward | 25 → 30 | 32,674 → 44,678 |
| Waterfront reverse | 27 → 32 | 30,000 → 42,004 |
| Saint-Laurent forward | 27 → 33 | 41,268 → 52,178 |
| Saint-Laurent reverse | 19 → 24 | 29,304 → 41,116 |

Each visible furniture type uses one instanced draw, up to five. Total scene counts also vary with other objects. No additional textures were observed. Local non-audio resource bodies grew from 5,078,874 to 5,085,589 bytes. Both directions passed with and without cover, with no GL errors or external requests. The moving beacon samples were about 20 FPS on Chromium 138 SwiftShader after the change. Concurrent software rendering made the baseline variable (11–20 FPS). Sustained Android performance, installed mode and physical IC4 checks remain open under #49.
