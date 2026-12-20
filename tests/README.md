# Ride compatibility baseline

Run from the repository root with Node.js 24. No package install, account, saved profile, Bluetooth device or network connection is needed.

```sh
node --test tests/ride-compat.test.cjs
```

The suite loads the shipped scripts and map. It generates synthetic rider samples in memory and uses a fixed clock for saved rides. It checks both directions of every course, a workout battle, XP and FTP changes, FTMS decoding, trainer load changes, and recovery after interruption or export failure. The PIN test reads the landing page and runs its script against a minimal form fixture.

At e4913b6 the expected baseline is nine passing tests, including 24 directional starts and a 601-sample save across two storage chunks. The tests live outside the published directory. To repeat the Pages workflow's file checks in a POSIX shell, run the following from the repository root.

```sh
(
  set -eu
  cd ride-on-quest
  for file in index.html play/index.html play/renderer/index.html play/renderer/app.js; do
    test -s "$file"
  done
)
```

## Browser follow-up

The Node checks exercise module interfaces. They do not verify browser navigation, WebGL, the automatic snapshot timer, FIT files on disk or physical Bluetooth equipment.

For a manual check, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory ride-on-quest` and open http://127.0.0.1:8000/ in a fresh browser profile.

1. Enter an incorrect PIN, then the configured PIN. Check the error clears and the game loads.
2. Use the built-in trainer simulator and start a quest. Let it record at least 40 seconds. Free rides do not use the quest resume prompt.
3. Reload and choose to continue. Check the hero, route and workout progress. An interrupted battle should restart at its beginning.
4. Finish and save. Reload again and check that the completed quest no longer prompts for recovery.

Before changing save formats in #20, retain a synthetic snapshot written by the old serializer as a migration fixture. A round trip through the current serializer alone cannot prove backward compatibility.

## Map-aware recovery

Run `node --test tests/ride-compat.test.cjs` for migration coverage. The synthetic fixture in `fixtures/resume-v1.json` was written by the original serializer at 999fd3c using the 30-sample quest helper and an empty outing. Keep it frozen when changing the writer. The Montréal tests use the small contract fixture with edge IDs as lookup names for the current road builder.

The original untagged saves can reuse numeric positions only on the audited legacy network (fl1u3d). Version 2 stores the world, revision and stable road keys. A mismatched route starts at the active default course. Historical coordinates and workout data remain available, while incompatible road references are excluded from badges and ghost playback. The local backup format continues to exclude interrupted rides.

Loading does not rewrite a snapshot. On the first successful autosave after resuming, the writer commits new chunks before retiring the previous set. A failed commit leaves the original readable. The existing 30-second minimum and 24-hour recovery window still apply.

## Montréal turn choices

Run `node --test tests/urban-turns.test.mjs` to exercise all approaches to three- and four-way junctions, reversed storage order, very short blocks, overpasses, dead ends, and both directions of the two pilot courses. These tests decode the actual preview terrain. They check traversal only. Grade calibration belongs to #29.

The ride model uses the edge ID as the course key when present. A common endpoint ID creates a junction. Geometry crossings alone do not. Single onward links are automatic. A dead end returns the rider along the incoming edge. The camera preview and minimap should follow the same selection as the rider.

For UI review use a synthetic four-way fixture with the game styles and `RQ.ui.turnArrows`. Check portrait and landscape, select each button and cycle with Space. Verify the highlighted road, distance and direction at the junction. Use two short consecutive blocks to check that the second prompt appears immediately. The standalone terrain viewer shows the route overlay only. The current game's two-arrow junctions retain their localized labels.

## Old Montréal pilot

Open [the pilot PIN](https://kingbain.github.io/ride-on-quest/#montreal) or append `#montreal` to the local site root. Enter the PIN and select **Ride Old Montréal**. The map follows the rider with north at the top. The circuit steers automatically.

1. Choose clockwise and start the 150 W demo. Verify that the next turn counts down and grade and distance update. Pause, reload and resume. The pilot uses one local checkpoint separate from existing game saves.
2. Complete the circuit and verify that the finish screen shows time, distance and ascent. Reload to confirm the checkpoint cleared. Repeat counterclockwise. Check Old Port, Place d’Armes and Bonsecours Market in reverse order.
3. On a Bluetooth-capable browser, connect a bike before starting. Check power, loss of signal, pause and resume. The pilot assumes an 85 kg combined mass. Compatible trainers receive grade requests. A bike with manual resistance supplies power only.

Run `node --test tests/old-port.test.mjs` to exercise the full loop in both directions with simulated power, including restoration on every road. This does not test hardware.

## Mount Royal round trip

From the same Montréal PIN entry, select **Ride Mount Royal**. The pilot reads bike telemetry and displays manual resistance cues. It skips the FTMS control point and FE-C transmit channel. Start a demo without a bike for a simulated 150 W ride.

1. Follow the purple route from the waterfront. Watch the grade and accumulated ascent on Voie Camillien-Houde.
2. At 9.10 km the ride pauses at the lookout. Reload and choose **Start descent**. Confirm the return follows the same roads in reverse, including uphill sections. The lookout is a game stop at the end of the mapped Chemin Olmsted segment.
3. Pause and reload on the return. Complete 18.20 km with 295.5 m of ascent. Confirm the finish clears only the mountain checkpoint.

Run `node --test tests/mount-royal.test.mjs` for the full simulated ride and Bluetooth mocks. To compare terrain, use the offline 1 m mosaic and the sampling functions in `tools/geo/profiles.py`. Compare each edge's unfiltered heights against `profileCm / 100` before reversing the course for the return.
