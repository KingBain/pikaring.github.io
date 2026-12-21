# Vegetation at rider height · #96

The first five comparisons use the original free ride, wizard and HUD in Chromium at 844 × 390. The course counter at the top shows the sampled location. The side odometer counts simulated pedalling. The last comparison uses the shared street camera on the Mount Royal pilot.

| Location | Before (2efb09f) | With vegetation |
| --- | --- | --- |
| Canal approach at 1,950 m | ![Canal](before-right-canal.png) | ![Rocky bank and far shore](final-right-canal.png) |
| Rue Smith at 2,430 m | ![Open paving](before-right-smith.png) | ![Planted areas behind the turn](final-right-smith.png) |
| McGill approaching Saint-Jacques at 3,570 m | ![City approach](before-right-urban.png) | ![Trees and skyline](final-right-urban.png) |
| Canal in reverse | ![Canal return](before-left-canal.png) | ![Open water view](final-left-canal.png) |
| Smith in reverse | ![Smith return](before-left-smith.png) | ![Reverse slope still visible](final-left-smith.png) |
| Camillien-Houde, first segment of aq-85-86581 | ![Summit climb](before-park.png) | ![Maples, birches and pines](final-park.png) |

## Placement

The 3 m surface grid guides the Old Port clusters. Several open areas were classified as hardscape. Small lawns and tree groups on the inland canal approach, Rue Smith and Saint-Jacques are deliberate game additions. The preview's summit and shoreline seeds still work without the optional grid. The park uses additional roadside trees because the preview's large symbols leave a wide gap.

The shipped shoreline produced 1,732 maples, 1,312 birches, 460 pines, 524 shrubs and 563 rock groups across the map. Only instances within 290 m of the current 40 m cell centre are submitted. The total includes trees beyond the playable routes. Existing buildings and road geometry are unchanged.

## Cost and checks

Run the same Playwright script from this branch against both static roots, using the corresponding mode. For the baseline use 2efb09f. Set CHROMIUM_PATH if needed.

```sh
REVIEW_PLANTS=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/trees-before before
REVIEW_PLANTS=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/trees-after after
node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/trees-missing missing
```

| Sample | Draw calls before → after | Triangles before → after |
| --- | ---: | ---: |
| Canal | 17 → 21 | 12,046 → 49,498 |
| Smith | 18 → 22 | 5,902 → 23,820 |
| McGill | 14 → 17 | 15,316 → 37,488 |
| Park pilot | 3 → 6 | 3,020 → 22,031 |

Non-audio resource bodies grew by 8,600 bytes. Renderer texture counts were unchanged. Short moving samples at the beacon ran near 20 FPS both ways before and after in Chromium 138 with SwiftShader. This is software rendering. Verify sustained frame rate, memory and heat on Android under #49, especially on the canal. Both directions ran without GL errors with and without the grid.

## Remaining gaps

An audit sampled the 5.21 km course every 10 m. On Rue Smith around 2,410–2,520 m, one side had no ordinary building anchor within 85 m and 24 m along the road. This is a proximity test, not a visibility measurement. Nearby turn clearances overlap and sloping ground limits standard building plots. The reverse view still exposes the slope. A separate architecture pass should try stepped foundations and a second row of low warehouse fronts behind the reserves. Keep water views and turn sightlines open.
