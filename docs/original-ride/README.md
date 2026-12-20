# Old Port in the original game · #83

From the repository root run `python3 -m http.server 3001 --bind 127.0.0.1 --directory ride-on-quest`. Use the PIN at each entry point.

| Entry | Exact local test URL |
| --- | --- |
| Original game with Old Port | http://127.0.0.1:3001/?world=montreal |
| Default game | http://127.0.0.1:3001/ |
| Standalone terrain preview | http://127.0.0.1:3001/#montreal |

After deployment the corresponding project-site URL is `https://kingbain.github.io/ride-on-quest/?world=montreal`. Remove the query to return to the default game. The PIN already forwards it to game.html.

Select **Free ride**, choose a hero and direction in the course menu, then **Start** and **Try without trainer**. Clockwise begins on the waterfront and bends past the Clock Tower. Anticlockwise begins on Berri. Follow the highlighted Saint-Paul turn at the fork. Pause, resume, then end the ride or let the timer expire.

## What changed

- The world selector skips the island package on opt-in. Application startup waits for the projected graph, decoded elevation grid, shore mask, footprint and façade assets. The adapter checks the package revision, oriented loop, edge profiles and grid before publishing the game network. Missing files show a retry message and PIN link. The revision in the storage prefix and adapter must match the package when updating it.
- Only Old Port has a course card. Its distance comes from the directed plan and its display ascent rounds to 25 m. The original road engine retains the full Montréal network for junction choices. The map and moving dot use the same east/south grid and crop. The camera uses triangle heights. Physics uses signed road profiles at physical scale with existing mass, grade effect and trainer limits.
- The original app owns timing, recording, trainer and summary. Its three trainer UI refreshes share one change listener. The original ride view and view3d keep the camera, hero animation, lighting, sky, HUD and turn controls. A shared street builder mounts a disposable group under the existing scene. Only the separate pilot page creates its own renderer. No route or landmark placement edits.
- Local writes are prefixed with `rq.montreal.aq-b39a483b7c14b2bf.`. The web ghost database, share keys and session note are separated too. First use reads a limited set of ride preferences including mass, FTP, hero, audio and grade effect. Historical progression, sharing credentials, legacy resume and pilot checkpoints stay outside the experiment. Free ride supports in-session pause and resume. Quest recovery, quest continuation, races, trials and ghost playback are unavailable here. Follow-ups are #84 and #85.

## Review evidence

Chromium 156.0.8078.79, software WebGL, 844 × 390 landscape, simulated 120 W. The default comparison retains the original island and warrior. The integrated run uses the Witch, the same camera and HUD, a projected waterfront outline and the Clock Tower. The anticlockwise turn panel shows both exits and highlights Saint-Paul. After the turn the minimap dot follows the street and the grade changes sign.

| Reference | Integrated |
| --- | --- |
| ![Default game](default-start.png) | ![Original course menu](right-menu.png) |
| ![Clock Tower at the bend](right-turn.png) | ![Standalone Chromium app window](standalone.png) |
| ![Berri fork](left-turn.png) | ![Saint-Paul after turning](left-after.png) |
| ![Pause controls](right-pause.png) | ![End from pause](right-summary.png) |
| Timer completion after resume | ![Timed summary](left-summary.png) |

[Recorded measurements](results.json) show one 50 ms app interval, one trainer change subscription, one view creation and one ride canvas per run. The test instruments the served app in memory. It accelerates movement using the existing timeScale test hook, then restores normal time, verifies the pause freezes the clock and checks that resume advances it. The clockwise test ends from pause. Anticlockwise shortens the remaining timer to 0.3 s to exercise normal completion. These short runs do not measure device performance. The sampled dot position differed from road-grid interpolation by under 4 cm, including rounding to six decimal places.

The browser test checks that unavailable modes cannot start, compares all unprefixed storage with synthetic originals and tests blocked roads, elevation, shoreline, atlas and footprint requests separately. A fresh Chromium app window also exercised first-run language selection and BGM mute. Only scoped language and settings keys were created. Physical Android, IC4, audible playback and external services remain unverified.

## Reproduction

Run with Node 24. Browser checks additionally use Playwright and Chromium with the local server above.

```sh
node --test tests/*.test.cjs tests/*.test.mjs
node tools/validate-map.cjs tests/fixtures/montreal-mini.json
node tools/check-map.mjs
/usr/bin/python3 -B -m unittest discover -s tests
node tests/original-montreal-browser.cjs http://127.0.0.1:3001 /tmp/original-ride
node tests/pilot-buildings-browser.cjs http://127.0.0.1:3001 /tmp/pilot
```

The Node runs cover both 5,214.5 m directions, approximately 24.59 m ascent, signed grade parity and package rejection. The pilot regression sweeps 1,043 positions each way. The four [Pages entry checks](../../tests/README.md) still apply. The site continues to publish without a build step.
