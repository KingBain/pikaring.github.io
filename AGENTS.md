# Working on Ride on Quest

Montréal is the sole target world. Start with a rideable Old Port loop and a Mount Royal climb. Keep the current release playable during development. The [cutover audit](docs/island-dependency-audit.md) tracks the legacy dependencies for #57.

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

Use the [Montréal contract](docs/montreal-map.md) for new map data. Validate the actual candidate JSON before packaging. The current game reads the generated `play/assets/map/map-data.js` inside the site. Editing adjacent JSON alone does not update it. The replacement generator and runtime integration are follow-up work.

For each imported dataset or asset, record the creator, source URL, version or retrieval date, licence and modifications. Check redistribution and attribution requirements before packaging. Keep [credits](CREDITS.md), [third-party notices](ride-on-quest/play/THIRD_PARTY_NOTICES.md) and applicable in-game credits accurate. Include required notices in the published directory because root files are outside the Pages artifact.

The [pilot importer](tools/geo/README.md) prepares geographic inputs outside the repository. For importer changes, run `python -B -m unittest discover -s tests -v` in the pinned environment. Check an offline rebuild against the previous output hashes when the full source cache is available.
