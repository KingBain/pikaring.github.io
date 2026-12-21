# Montréal street furniture and French signage · #41

[Placement checks for the original fixtures](../furniture/README.md) cover the hydrants, café patios, bike docks, bicycle signs and life rings. The additional curb pass adds 30 French nameplates, 89 lamps, 18 Québec flags and 18 orange cones on the shipped Old Port loop. The locations are game scenery. The street names come from the existing route graph.

## Integrated ride

Chromium 138, 844 × 390 landscape, original free ride, simulated trainer. Captures seek along the course. The top distance shows the location and the side odometer counts simulated pedalling.

| Review | First view | Second view |
| --- | --- | --- |
| Saint-Paul approaching Rue Berri, before and after | ![Before the sign](before-paul.png) | ![Street name above the turn options](right-paul.png) |
| Turn choices and the opposite approach | ![Reverse approach to the turn](left-turn.png) | ![Rue McGill](right-mcgill.png) |
| Boulevard Saint-Laurent both ways | ![Forward](right-boulevard.png) | ![Reverse](left-boulevard.png) |
| Rue Notre-Dame Ouest both ways | ![Forward](right-square.png) | ![Reverse](left-square.png) |
| Old Port and Québec flags | ![Route verte](right-port.png) | ![Flag by the café](right-flag.png) |
| Roadside details | ![Cone at curb](right-cone.png) | ![Amber lamps at night](right-night.png) |

At Saint-Paul both options lead onto Rue Berri. The arrows distinguish the two directions. Street signs identify the current road and leave instructions to the original turn controls. The flags were lowered after the first review to reduce overlap with the course HUD.

## Pilot street camera

The shared pilot renderer was checked at rider height near the Saint-Laurent intersection without the game overlay.

| Corner | Facing back |
| --- | --- |
| ![Approach with café and flag](pilot-corner.png) | ![Reverse sign face](pilot-reverse.png) |
| ![Street blade](pilot-boulevard.png) | ![Night pass](pilot-night.png) |

## Cost and reproduction

A single canvas texture holds the labels and flag. Each face has independent winding and texture coordinates. The lanterns stay bright at night without adding point lights. Old Port still has 836 ordinary buildings. Missing cover skips the extra furniture.

| Sample | Draw calls before → after | Triangles before → after |
| --- | ---: | ---: |
| Route verte, 128 m | 32 → 37 | 32,636 → 35,960 |
| Saint-Laurent, 4,396 m | 32 → 37 | 49,834 → 54,826 |
| Saint-Paul, 5,062 m | 23 → 28 | 32,574 → 35,406 |

Non-audio resource bodies increased by 6,276 bytes on the local server. The short moving samples near the beacon measured around 20 FPS with SwiftShader. Those are software-renderer observations. Physical Android, installed mode and IC4 checks remain under #49.

Serve the Pages directory locally. Use the branch's Playwright script with the original revision 46eda7f for baseline mode and the branch for after and missing modes. Set CHROMIUM_PATH to the browser binary as needed.

```sh
REVIEW_SIGNS=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/signs-base baseline
REVIEW_SIGNS=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/signs-after after
REVIEW_SIGNS=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/signs-missing missing
```
