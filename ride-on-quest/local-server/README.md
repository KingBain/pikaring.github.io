# Ride on Quest local server

Run the browser game from your existing checkout even if GitHub Pages or the original ghost service disappears. This is an independent server for one trusted computer. It uses Node.js and its built-in SQLite support. No package install, account, API key or network connection is needed to play.

## Start

1. Install a current [Node.js 24 LTS](https://nodejs.org/en/download) release (24.2 or newer). Keep the installer with your offline files.
2. Keep this directory next to the existing `play` directory. The server reads the game files in place. Keep your checkout on disk, including the map, audio, fonts and images.
3. On Windows, double-click `start.cmd`. Alternatively, run the following from the repository root.

```sh
node ride-on-quest/local-server/server.mjs
```

Open [http://127.0.0.1:8787/](http://127.0.0.1:8787/) in Chrome or Edge on that computer. Leave the terminal open. Stop with Ctrl+C.

To check it offline, disconnect the internet, keep Bluetooth enabled and reload the local address. Try **Try without trainer** first. You can then pair your trainer with the local page. A new browser profile or port has separate browser storage and permissions.

## Bring your progress over

On the original site, in the same browser profile you used to ride, select **Settings → Export save data**. Keep the JSON file private. In the local game, use **Settings → Import save data**. Import replaces the current profile, so export any progress you want to keep first.

A populated **Server URL** is mapped to this computer. An empty URL stays empty and disables sharing and reports. Enter the local address to turn them back on. The public service's database and other riders' ghosts do not come with a fork.

## Back up and restore

After a ride finishes saving, select **Settings → Back up save and database on this PC**. Each click creates a new folder under `~/.ride-on-quest/backups/` (on Windows, `%USERPROFILE%\.ride-on-quest\backups\`). The terminal prints the data directory at startup.

- `save.json` contains the current browser profile in the game's normal export format, including progression, personal ghosts and sharing keys.
- `records.sqlite` contains a snapshot of local shared ghosts, races and any mode B summaries across profiles.
- Keep both files together on a second drive. Back up each browser profile separately. Keep your original checkout and downloaded FIT files separately, too. In-progress rides are excluded from the game's export.

To restore, stop the server and keep a copy of any existing data directory. Put the snapshot's `records.sqlite` in a **fresh** data directory. Start the server using that directory and import its matching `save.json` in Settings. Retain the same port so the game recognises the local ghost deletion keys.

For a database-only snapshot, run the following with a new destination filename outside the repository. The server may stay running.

```sh
node ride-on-quest/local-server/server.mjs --backup ../ride-records.sqlite
```

`RQ_DATA_DIR` overrides the data directory. `RQ_PORT` overrides the port. Use a private directory outside your checkout. Saves, keys and ride data are sensitive and stored in plain files. Records stay until deleted. Older backup folders survive deletions from the live database.

## What runs locally

- The browser handles training, Bluetooth, gameplay, personal progress and FIT/ZIP export.
- The local API handles ghost uploads and removal, course and direction filters, races matched by time, and optional ride summaries. The game filters out ghosts you uploaded yourself and uses its own personal ghosts.
- Adventure logs and monthly reports use English or Japanese templates. No requests go to an AI provider. Mode A keeps ride summaries in browser storage. Mode B also stores aggregate ride data, including power and heart-rate summaries, in the local database.
- The server listens only on IPv4 loopback. Any local user who can reach the port can see shared ghosts. Keep it off public networks. Page scripts, media and API calls are restricted to this local origin. External links, manual Strava upload and third-party services still need internet. No purchase checks or third-party logins are provided.

This directory contains only the independent service and its tests. The original game and assets remain subject to the [author's terms](../terms.html). Keep the setup private.

## Test

From the repository root, run the test suite with the existing browser client files present.

```sh
node --test ride-on-quest/local-server/server.test.mjs
```

Tests use temporary databases. They exercise the game's sharing client, race simulation, FIT encoder, export format, local page dependencies and backup recovery. They do not require a trainer.
