# Montréal integration audit

20 December 2026 · [Reviewed tree after PR #82](https://github.com/KingBain/ride-on-quest/tree/2cd0d2a5492b79fe0fb0fd9414f176f73709b597) · [Roadmap #7](https://github.com/KingBain/ride-on-quest/issues/7)

**Decision.** Bring Montréal into the existing Ride on Quest game. Keep the pilot as a reference while the same character, ride controls, workouts and RPG progression work on Montréal roads. The first proof is a rider turning a corner in Old Montréal with their chosen hero and the familiar HUD.

## What the code does today

Paths below start in [play](../ride-on-quest/play/). This is a static source audit. Browser, device and save migration checks below are pending.

| Area | Evidence | Consequence |
| --- | --- | --- |
| Entry | [pin.js](../ride-on-quest/play/renderer/pin.js) normally forwards to renderer/game.html. The #montreal branch sends the rider to montreal/index.html and then [ride.html](../ride-on-quest/play/montreal/ride.html). | The pilot never boots the main application. Changing its link alone cannot restore gameplay. |
| Data | [app.js](../ride-on-quest/play/renderer/app.js) lines 7–9 construct the network and save identity immediately from RQ.mapData. [montreal-view3d.mjs](../ride-on-quest/play/renderer/ui/montreal-view3d.mjs) loads heights, shoreline and graph asynchronously. [circuit.mjs](../ride-on-quest/play/montreal/circuit.mjs) builds a network from graph roads and grid. | Resolve the selected world before consumers read it. Separate data loading from creating the preview canvas. Preserve stable IDs, places, course roles, grid orientation and signed physical profiles. |
| Session | Both paths use roadnet, ride, save-map, trainer protocol, trainer and physics. [pilot.mjs](../ride-on-quest/play/montreal/pilot.mjs) owns a separate frame loop, checkpoint keys and 85 kg physics call. The main loop in app.js uses the rider's configured mass. | Let app.js own time, power, grade, pause, recording and completion. A shared physics function alone does not ensure identical behaviour. Compare at equal mass and power. |
| Scene | [street-view.mjs](../ride-on-quest/play/montreal/street-view.mjs) creates its own WebGL renderer, camera and scene for Old Port. The mountain uses the map. [ride-view.js](../ride-on-quest/play/renderer/ui/ride-view.js) line 36 and [world.js](../ride-on-quest/play/renderer/ui/world.js) line 23 both call RQ.view3d.create. | Use that shared scene entry for free rides and quests. Supply Montréal geometry, materials and placement data to the original renderer. Keep hero animation, camera, sky, HUD, turn handling and disposal. Avoid a second canvas driving the ride. |
| RPG and workouts | app.js startRide uses RQ.views.ride. Its continuation can call startQuestHere. Journey and trial paths create RQ.world. The original app handles music, training summaries, XP and FIT. | Prove the free-ride and quest paths separately. Keep battle rules, recovery timing, character progression, sound controls and export in the game. Replace location-specific content. |
| Compatibility | [save-map.js](../ride-on-quest/play/renderer/game/save-map.js) checks world and revision. Legacy trial starts still use named roads in app.js around line 1064. courseOf can fall back to the first course. | Check identity before loading or writing. Assign explicit default, race and trial roles. Disable unavailable choices in the experiment. Never redirect a stale position or ghost to another world. |

### What the preservation count measures

The [pre-Montréal baseline](https://github.com/KingBain/ride-on-quest/tree/bd54d3945db6c4c75ceb712ebb2c287d3a21615b) had 100 JS script references in renderer/game.html. All 100 remain. Comparing those paths to the reviewed tree gives 87 unchanged files and 13 modified files. The game also loads the new save-map.js. The PIN script is outside this count. These counts measure retained files only. They say nothing about which features run during a pilot ride.

## Delivery order

1. **[#83](https://github.com/KingBain/ride-on-quest/issues/83) • Original free ride.** Add a reversible opt-in through the PIN. Keep the default release and #montreal preview unchanged. Adapt the existing course picker, mini-map and terrain projection. Ride Old Port in both directions past a current landmark. Show the original hero, HUD, turn, pause and summary. Demonstrate failure handling without affecting another save. Then resume #38–42 against the integrated scene.
2. **[#84](https://github.com/KingBain/ride-on-quest/issues/84) • Playable RPG encounter.** Continue into a quest from the same road. Exercise dialogue, music, combat, a single reward, recovery and return to riding. Test a supported reload. Use disposable fixtures before the full campaign in #48.
3. **[#85](https://github.com/KingBain/ride-on-quest/issues/85) • Mode and save checks.** Exercise Mount Royal and Old Port, race, FTP, training, ERG limits, pacers, ghosts, exports and backup recovery. Preserve earned progress and historical tracks. Specify recovery for incompatible snapshots. Use the [original dependency inventory](island-dependency-audit.md) for remaining island-specific assumptions.
4. **Device and release checks.** Capture the original Android baseline in #49 now. Test the integrated build on Android in #51, with the real IC4 in #52 and under full load in #53. Keep #57 as the only removal step after the campaign and compatibility checks pass. Retire superseded pilot orchestration while retaining reusable assets, licences, credits and test coverage. Verify Pages in #58.

## Evidence for review

- Compare default, preview and integrated entry points from the same revision. Record URLs, viewport, course, direction and whether readings were simulated. Capture a landscape screenshot at the same turn and a short run through the end screen.
- Run the [test guide](../tests/README.md) plus applicable route, gradient, building and landmark tests. Add integration coverage for startup order, missing assets, one active ride loop, world-specific persistence and the ride-to-quest handoff. Exercise fresh profiles and restored fixture backups twice.
- Compare distance, signed grade and ascent with the existing route fixtures. Keep visual relief separate. Check the mountain lookout and manual resistance behaviour. Record time, power and rewards across pause and resume to detect duplicate ticks.
- Use physical hardware for frame rate, fullscreen, pairing and reconnect claims. Keep personal ride data out of the repository.
