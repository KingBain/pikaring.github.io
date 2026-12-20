# Montréal landmark placements

Edit [the Montréal manifest](../ride-on-quest/play/assets/landmark/montreal.mjs) for local 3D models. The generated island sprite list stays separate so the sprite generator cannot overwrite these entries. Both sample markers are original navigation props. Neither depicts a historic structure.

## Adding a placement

1. Give it a unique ID and a course. Use `midpoint` with an edge ID for the centre of its endpoint chord, matching the street reservations. Use `finish` for the oriented end of the last course edge. Review the result after route edits, especially for curved edges.
2. Set east and south offsets in metres, yaw in radians from +Z toward +X and groundOffset in metres. Optional `reference: {lat, lon}` records geographic coordinates in degrees separately from the authored position. The base samples the same terrain triangle as the street. Map relief scales the anchor and model together.
3. Supply detailed and simplified model keys. Authored models use local box parts. Procedural cairns use a tier count and polygon side count. Add other builders in [landmarks.mjs](../ride-on-quest/play/montreal/landmarks.mjs). Both versions stay resident. Only one draws, switching at simplifyAt and disappearing beyond visibleTo, measured horizontally from the rider or map focus.
4. Enclose both rotated models in the square with half-width radius. Keep the foundation deep enough to intersect the downhill ground. Run the tests below. The registry rejects water, out-of-bounds sites, road clearance below 6 m and overlapping landmarks. Street view also rejects fixed building conflicts and skips ordinary plots within each reservation. Remove a conflicting fixed shell from the package before replacing it.

## Review for #36

| Marker | Position east, south (m) | Base Y (m) | Minimum road clearance (m) | Simplify / hide beyond (m) |
| --- | --- | --- | --- | --- |
| Quay beacon | 4629.85, 3581.70 | 13.32 | 14.75 | 90 / 220 |
| Lookout cairn | 1730.40, 3102.80 | 226.80 | 13.80 | 100 / 240 |

The beacon sits 16 m east of the Old Port anchor, 8.16 m from the nearest wet pixel centre on the 3 m shore mask. The cairn sits 16 m west of the Mount Royal turnaround. Ground ranges from 226.46 to 227.43 m across its reservation. Both offsets keep sightlines down the road clear.

[Quay approach](landmark-views/quay-forward.png) · [Opposite approach](landmark-views/quay-reverse.png) · [Lookout map detail](landmark-views/lookout.png)

The captures use Chromium software WebGL at 844 × 390. The quay views use rider height about 40 m either side of the anchor. The lookout is an enlarged orthographic review at 0.35 m/pixel. The climb remains map-only.

Run from the root with Node 24. The optional second command needs Playwright, Chromium and the static site running on port 3000. It checks the decoded shoreline and samples both directions every 5 m.

```sh
node --test tests/landmark-registry.test.mjs tests/pilot-buildings.test.mjs
node tests/pilot-buildings-browser.cjs http://127.0.0.1:3000 /tmp/landmark-review
```

See [Old Montréal from the saddle](old-montreal-landmarks.md) for the four architectural models, placement comparisons and animation measurements. Long buildings can set halfX and halfZ in metres within radius to reserve a tighter axis-aligned rectangle.

## Skyline review for #38

Select Night ride before starting or while paused. Mount Royal starts in map view. Choose Street view to see the climb at rider height. The map retains the lookout label while street view uses the stop cue above the Cross.

The original steel lattice model follows the [Mount Royal Cross](https://en.wikipedia.org/wiki/Mount_Royal_Cross) dimensions of 31.4 m by 11 m with steady white lighting. It stands 30 m east and 45 m north of the turnaround to remain visible over the crest. The [Farine Five Roses sign](https://en.wikipedia.org/wiki/Farine_Five_Roses) uses original red tube lettering above a simplified mill on dry ground across the canal bend. The 27 m frame and 32 m total height are authored estimates. Both references were consulted 20 December 2026. No external art was imported. Both models use two draws each, with simplified geometry beyond 125 and 135 m respectively and a 245 m cutoff. Only the tubes bypass night fog.

| Day | Night |
| --- | --- |
| ![Climb](landmark-views/climb-day.png) | ![Climb](landmark-views/climb-night.png) |
| ![Canal](landmark-views/canal-day.png) | ![Canal](landmark-views/canal-night.png) |
| ![West](landmark-views/canal-west-day.png) | ![West](landmark-views/canal-west-night.png) |

Run `node tests/skyline-browser.cjs http://127.0.0.1:3001 /tmp/skyline` against the static site with Playwright and Chromium. Synthetic resume points on both canal approaches and 65 m below the lookout were checked at 844 × 390 in software WebGL. The red lettering is clearer on the southbound approach. The reverse view is oblique. No physical device measurements.

### Original game after #88

At `/?world=montreal` the shared street scene follows the game's sky clock. The pilot retains its Night ride checkbox and Mount Royal climb. The browser test moves a simulated rider to the canal in Free Ride and sets the existing clock override to noon and midnight. It checks the sign lighting and verifies that the ride uses a single canvas.

[Noon](landmark-views/game-canal-day.png) · [Midnight](landmark-views/game-canal-night.png)
