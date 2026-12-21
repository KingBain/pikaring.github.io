# Old Port ground materials · #95

These are the integrated free ride and original HUD at 844 × 390, starting from `/?world=montreal`. The baseline is 6982ff9. The guided capture advances the course through junctions and holds position for each shot. Use the **top** distance for location. The side odometer only counts simulated pedalling.

| View | Before | After |
| --- | --- | --- |
| Marina · 210 m | ![Original marina](before-right-marina.png) | ![Textured marina](after-right-marina.png) |
| Beacon · 853 m (0.53 mi) | ![Original beacon](before-right-beacon.png) | ![Textured beacon](after-right-beacon.png) |
| Boulevard Saint-Laurent · 4,361 m | ![Original street](before-right-inland.png) | ![Textured street](after-right-inland.png) |
| Near the beacon at night | ![Original night](before-right-night.png) | ![Textured night](after-right-night.png) |
| Reverse · inland | ![Reverse street](before-left-inland.png) | ![Reverse street after](after-left-inland.png) |
| Reverse · beacon | ![Reverse waterfront](before-left-beacon.png) | ![Reverse waterfront after](after-left-beacon.png) |
| Reverse · marina | ![Reverse marina](before-left-marina.png) | ![Reverse marina after](after-left-marina.png) |
| Reverse · night | ![Reverse night](before-left-night.png) | ![Reverse night after](after-left-night.png) |

## Local comparison against #49

Chromium 138 on SwiftShader, fresh contexts on a local static server. Samples are in ride order. The renderer reuses the existing terrain mesh.

| Measurement | Before | After |
| --- | ---: | ---: |
| Non-audio resource bodies at ride start | 5,026,155 B | 5,070,274 B |
| Draws per frame, forward | 24 / 28 / 24 | 24 / 28 / 24 |
| Draws per frame, reverse | 17 / 21 / 19 | 16 / 21 / 19 |
| Renderer textures, forward / reverse | 9 / 8 | 11 / 10 |
| Moving frames/s near beacon, forward / reverse | 20.2 / 19.7 | 19.8 / 19.6 |

The 44,119 B increase includes the local cover file and code. The grid and mipmapped array add about 1.10 MiB of GPU texels and 0.93 MiB of source arrays, excluding driver overhead. These are calculated sizes. Draw counts can vary with visible scenery. FPS samples span 1.8 seconds each with concurrent software rendering, so small differences are inconclusive.

The local server returned repeated music bodies on media seeks. Total recorded resource bodies including audio were about 27 MB in both versions. Verify the full cold transfer on deployed Pages against the 15 MB budget. Check sustained 30 FPS, memory, shimmer and thermals on Android in landscape and installed mode with an IC4. These device checks remain open under #49.

## Reproduce

Serve `ride-on-quest/` as the site root. With Playwright available, set CHROMIUM_PATH to a Chromium executable and run the following against the branch. For comparison, run the same script with mode `before` against a server serving 6982ff9.

```sh
for mode in after missing webgl1; do
  REVIEW_MOTION=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 "/tmp/ground-$mode" "$mode"
done
```

Short moving sequences near the beacon showed no obvious tile seams or flashing in either direction. The original centre stripe remains soft up close. Both directions retained the original colours when the grid was blocked or WebGL2 disabled. No external imagery, shader errors or GL errors were observed. The pilot passed camera switching, pause and resume. The default island uses its existing renderer.
