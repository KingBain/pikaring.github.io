# Old Montréal from the saddle

The [original models](../ride-on-quest/play/assets/landmark/architecture.mjs) use metre-scale primitives and vertex colours. The following references informed the exterior design on 20 December 2026. No photographs, textures, meshes or source text were imported.

## Comparing the silhouettes

- [Notre-Dame Basilica](https://en.wikipedia.org/wiki/Notre-Dame_Basilica_(Montreal)) lists stone construction, 46 m width, 60 m height and 79 m length. The grey stone front is about 29 m across and the twin square towers reach 39 m, close to the reference height-to-width ratio of 1.30. The nave is shortened to 20 m to fit the block. Pale corner piers, dark paired bell openings and three pointed portals separate the towers and entrance. At distance the pinnacles and narrow mullions disappear but the two 37 m crowns remain above the slate roof.
- [Marché Bonsecours](https://www.marchebonsecours.qc.ca/en/) shows the silver dome above a long stone frontage. The [market description](https://en.wikipedia.org/wiki/Bonsecours_Market) identifies two storeys. A 52 m roofline, warm masonry, projecting ends and central colonnade frame an 11 m diameter silver hemisphere on a drum. The 26 m lantern tip stands more than twice as high as the eaves. The distant version retains the lantern, an eight-sided dome and the long wings while thinning the window rhythm.
- The [Clock Tower](https://en.wikipedia.org/wiki/Montreal_Clock_Tower) is a 45 m square-based concrete tower with four clock faces, a 12 m companion and a connecting wall. The ivory model has a slender 5 m shaft and reaches 31 m. The companion reaches about 8 m, preserving the relative height. Both variants retain the wall, corner piers, four dark-rimmed dials and hands. The distant version removes the vertical openings under the dials.
- [La Grande Roue](https://lagranderouedemontreal.com/about-us/) rises 60 m. The game uses a 40 m diameter rim reaching about 44 m, pale A-frames, radial spokes and blue glazed cabins. The smaller silhouette fits the landscape view. At distance 18 cabins replace 36. Both versions make one revolution every three minutes, an authored speed for visible motion.

## Route placement

These are authored positions relative to existing edge midpoints, in metres. The route, elevation profiles and checkpoint data are unchanged. The last column measures the gap from the reservation to the nearest road centreline.

| Model | Edge | East | South | Gap |
| --- | --- | ---: | ---: | ---: |
| Basilica | aq-85-88215 | −39.16 | −20.06 | 19.77 |
| Market | aq-97-547777 | 28.58 | 9.12 | 7.20 |
| Clock Tower | aq-16-23726 | 27.43 | 9.42 | 17.57 |
| Wheel | aq-16-23724 | 28.14 | 10.41 | 7.61 |

The basilica sits 44 m back across the Place d’Armes clearing so riders see daylight between the towers. The market runs parallel to Saint-Paul between two corridors. The waterfront pair move inland from their real sites onto dry ground by the cycle path. Ordinary plots are excluded from an 80 m stretch on either side of each waterfront anchor to open the approaches. The registry checks rectangular bounds against the shoreline, other models and all road segments.

## Approach review

The paired frames use the course tangent and the street camera at 1.65 m, 844 × 390 CSS pixels. Sampling begins 65 m before each edge midpoint in either direction, extended to 78 m for the wheel to fit the rim. These are isolated renderer captures without HUD overlays.

| Forward | Reverse |
| --- | --- |
| ![Basilica forward](landmark-views/basilica-forward.png) | ![Basilica reverse](landmark-views/basilica-reverse.png) |
| ![Market forward](landmark-views/market-forward.png) | ![Market reverse](landmark-views/market-reverse.png) |
| ![Tower forward](landmark-views/clock-forward.png) | ![Tower reverse](landmark-views/clock-reverse.png) |
| ![Wheel forward](landmark-views/wheel-forward.png) | ![Wheel reverse](landmark-views/wheel-reverse.png) |

The nearer bell tower changes sides and the opposite tower remains visible above the nave. The end pavilions hide part of the market’s lower arcade on both approaches, leaving the central dome clear. The Clock Tower presents two faces on the bend and a single dominant dial in reverse. The first review showed shopfronts obscuring the wheel supports and the reverse clock view. The open promenade restores both sightlines.

## Cost and reproduction

| Model | Near triangles | Far triangles | Draw calls |
| --- | ---: | ---: | ---: |
| Basilica | 902 | 382 | 1 |
| Market | 1,044 | 528 | 1 |
| Clock Tower | 612 | 372 | 1 |
| Wheel including instances | 1,188 | 648 | 3 |

At 105 m the simplified variant takes over. Beyond 245 m neither variant draws or animates. The ride’s existing draw loop updates the visible rim rotation and one instanced cabin buffer, preserving upright cabins without rebuilding geometry. The wheel uses a maximum of 36 matrices (2,304 bytes) per update.

Run the [registry checks and optional browser sweep](montreal-landmarks.md#review-for-36). The browser script writes the paired frames and browser-results.json. Its animation benchmark excludes ten warm-up batches, then times 90 batches of 1,000 updates per variant using the browser clock.

Chromium 156.0.8078.79 with software WebGL measured median batch means of 0.0009 ms near and 0.0008 ms far per wheel update. The 95th percentiles of the batch means were 0.0012 and 0.0009 ms. This CPU work is a small fraction of the provisional 33.3 ms frame budget in #49. The measurement excludes GPU uploads, rendering and other ride logic. Physical Android frame rate remains unverified.

The final sweep sampled 1,043 poses each way with no page errors. Forward peaks were 24,504 triangles and 15 draws for the street scene. The promenade leaves 340 ordinary buildings plus one packaged footprint. See the [recorded browser results](landmark-views/old-montreal-results.json).
