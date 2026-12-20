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
