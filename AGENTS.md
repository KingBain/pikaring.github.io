# Working on Ride on Quest

Montréal is the sole target world. Start with a rideable Old Port loop and a Mount Royal climb. Keep the current release playable during development. The [cutover audit](docs/island-dependency-audit.md) tracks the legacy dependencies for #57.

## Integrate Montréal into the original game

Follow the [integration audit](docs/montreal-integration-audit.md) and roadmap #7. Start with #83 (original free ride), then #84 (quest and battle) and #85 (modes and saves). Check new scenery in the integrated scene after #83.

Use the existing game.html and app.js lifecycle, RQ.view3d scene, hero, HUD, trainer, training, RPG, audio and save systems. Share Montréal data and scene builders. Keep the standalone pilot as a comparison tool. Avoid parallel gameplay, clocks, trainer sessions and progression systems. Keep default and pilot entry points working until #57. Isolate experimental writes and verify world and revision before restoring rides.

## Montréal world design

Build a stylized Montréal Island in the retro style of Ride on Quest. Judge each route from the saddle on a landscape phone. A rider should recognize the district, see the next turn and enjoy the ride between landmarks.

- Keep the island outline, river, canal, mountain and broad relationships between districts recognizable. Compress stretches, omit repetitive blocks and adjust sightlines for pacing, navigation and RPG encounters.
- Use GIS, LiDAR and building footprints as references. Keep raw source measurements separate from authored changes. Validate connections, clearances, gradients, distance and ascent against the playable route. Preserve map contracts, trainer limits and attribution.
- Give historic landmarks their documented silhouettes, proportions, materials and defining details in simplified original models. Check references and review both approaches at rider height. Adjust placement for visibility where useful.
- Build ordinary streets with reusable, procedurally varied façades. Use limestone and storefronts in Old Montréal, brick triplexes and exterior stairs on the Plateau. Keep details legible at cycling speed within the mobile budget.

The [roadmap](https://github.com/KingBain/ride-on-quest/issues/7) defines coverage by playable routes and recognizable places. Municipal downloads, exact footprints and exhaustive street coverage are optional. Record significant creative departures and their gameplay benefit in the PR.

## Build and run

The [Pages workflow](.github/workflows/pages.yml) publishes `ride-on-quest/` directly on relevant pushes to master. There is no compilation step. Keep URLs relative to the project site and ship assets locally. Keep tooling, tests, large source datasets and intermediate files outside that directory.

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory ride-on-quest` and visit http://127.0.0.1:8000/. Start at the PIN page when checking navigation.

## Test and review

Use Node.js 24. The checks use built-in modules and require no package install.

```sh
node --test tests/ride-compat.test.cjs tests/map-contract.test.cjs
node tools/validate-map.cjs tests/fixtures/montreal-mini.json
```

Follow [the test guide](tests/README.md) for Pages file checks and manual browser coverage. For UI changes check phone landscape and installed mode. Distinguish simulated trainer tests from physical IC4 results. Keep real rider profiles, GPS traces and Bluetooth logs out of fixtures.

Link changes to the relevant issue and record verification and any untested behaviour in the PR. Preserve the PIN entry, ride progression, save recovery and trainer interfaces during map work.

## Maps and attribution

Use the [Montréal contract](docs/montreal-map.md) for new map data. Validate the actual candidate JSON before packaging. The current game reads the generated `play/assets/map/map-data.js` inside the site. Editing adjacent JSON alone does not update it. For the integrated opt-in, resolve the selected world before any network or save initialization.

For each imported dataset or asset, record the creator, source URL, version or retrieval date, licence and modifications. Check redistribution and attribution requirements before packaging. Keep [credits](CREDITS.md), [third-party notices](ride-on-quest/play/THIRD_PARTY_NOTICES.md) and applicable in-game credits accurate. Include required notices in the published directory because root files are outside the Pages artifact.

The [pilot importer](tools/geo/README.md) prepares geographic inputs outside the repository. For importer changes, run `python -B -m unittest discover -s tests -v` in the pinned environment. Check an offline rebuild against the previous output hashes when the full source cache is available.
