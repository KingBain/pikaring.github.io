# Replacing the original island with Montréal

Audit for #17 against [bd54d39](https://github.com/KingBain/ride-on-quest/tree/bd54d3945db6c4c75ceb712ebb2c287d3a21615b). Paths below are relative to [play/renderer](../ride-on-quest/play/renderer/) unless specified.

**First cutover requirement** — give the pilot a default course, a valid closed race loop and an FTP trial route with spawn points. A single loop could serve all three initially. Swapping terrain and street data alone leaves the trial unable to start. Removing just the first trial road in a copy of the lookup table reproduced a TypeError in `followDirs`. An absent race ID can silently select the first course instead.

## What ships

[pages.yml](../.github/workflows/pages.yml) uploads the checked-in `ride-on-quest/` tree directly. [game.html](../ride-on-quest/play/renderer/game.html#L155) loads [map-data.js](../ride-on-quest/play/assets/map/map-data.js) into `RQ.mapData`. [app.js](../ride-on-quest/play/renderer/app.js#L7) builds `RQ.net` immediately. The generator named in the bundle header is absent from this checkout. Updating JSON alone will leave the running game unchanged.

| Shipped input under play/assets/map | Baseline and action |
| --- | --- |
| island.json and the bundled island | Oshima Ōshima (渡島大島), 257 × 310 grid, ~14.31 m cells. Northwest 41.526475, 139.332347 to southeast 41.493567, 139.385390. Replace bounds, row/column mapping, heights and water mask together (#22–25). |
| roads.json, road-courses.json and bundled roads, courses and places | 14 nodes, 21 edges, two tunnel spans, 12 courses, 22 places. Generate new stable keys, endpoints, directions, distance, ascent and descent. Rebuild places separately from node labels (#19, #27–30). |
| landmarks.json and features.json | 62 placements plus lake, hot spring, rivers, bridges, fields, towns, cliffs, stones, forests and rocks. Rebuild anchors, feature masks and road references against the new grid (#35–42). |
| island_map.png and island_map.json | [ui/common.js](../ride-on-quest/play/renderer/ui/common.js#L65) fixes 2476 × 2052 pixels, scale 8 and offset 4 in code. Generate the map and projection metadata together. Test both route highlights and live position (#25, #30). |
| island_pixel.png and trails.json | Shipped even without an observed runtime filename reference. Check downstream use, then omit obsolete copies and source-only inputs from the Pages package (#26, #57). |

## Couplings to resolve before switching the default

### Navigation, training and elevation

- [game/roadnet.js](../ride-on-quest/play/renderer/game/roadnet.js#L145) sorts exits and returns only the first and last. `game/ride.js:47–90` assumes left and right in route search, warm-up avoidance and forced turns. A four-way crossing can lose the straight exit. Handle zero, one and multiple choices in the planner, `ui/world.js` and `ui/turn-view.js`. Test overpasses separately from intersections (#28).
- Course keys are `around, east, west, hirakata, benten, plateau, pass, ring, north, cross, midloop, passloop`. `app.js:65,672,721,758,875,1005,1256` and `game/race.js:14` couple settings, fallback, route highlighting, race selection and loop badges to these keys. Replace `around` and `ring` with explicit course roles. Validate every named edge and both start directions before opening the picker (#19, #30, #56).
- [FTP trial](../ride-on-quest/play/renderer/app.js#L1022) uses 島一周, starts at 北風泊, 東風泊, 日方泊 or トリカラスノ浜 and traces 弁天岬の道 → トリカラスノ浜道 → 日方泊の海岸 → 堤防の海岸 → 東風泊の海岸 from 北風泊. Lines 1061–63 resolve road IDs and destructure place coordinates. Derive this loop and its permitted starts from validated data. Exercise every spawn and re-entry after a trial (#30, #52).
- `game/roadnet.js:8–21` independently scales heights by 0.2 and samples every 10 m. `ui/view3d.js:7–19` and `game/landmarks.js:27–42` apply a visual factor of 2.2 to scaled terrain. `app.js:1013,1281` uses the scale in UI and captures position and altitude. Use one physical profile for grades, ascent and FIT exports, with a separate visual multiplier. Check bridge decks, tunnels, rider height and landmark bases (#29, #31).

### Saved rides and historical data

| Consumer | Migration in #18 and #20 |
| --- | --- |
| [Snapshot](../ride-on-quest/play/renderer/app.js#L1639), game/resume.js and platform/backup.js | `rq.resume` v1 and its chunks contain numeric road offsets, direction, trial state and samples with rd/rs/rdir. The snapshot has no explicit map revision. A reused index can put a rider on an unrelated road. Check map identity before restoring, including after backup import. Preserve recoverable activity data and offer a valid spawn. |
| game/ghost.js, app.js:161,838–917 and platform storage | Ghost routes use road names. The [network version](../ride-on-quest/play/renderer/game/roadnet.js#L116) derives from names and rounded lengths. Keep local and shared ghost filtering and add explicit world revision checks. Never replay old ghosts against new geometry. |
| app.js:1335–84, game/storyfacts.js and game/badges.js:79 | Numeric road coverage in `rq.badges`, `islandLoop` and all-roads totals can carry across maps. Scope new coverage by revision. Keep earned badges, historical GPS tracks, FTP, characters, records and progress. Validate `rq.settings.courseId` and test migrating the same backup twice. |

### Rendering and assets

- `ui/view3d.js:244,398–408,606,896–1027,1092,1180` targets town `east`, style `venice`, `palace1`, three ports, 灯台 and 江良岳. Remove palace grading, castle lighting and volcano effects. Replace them with district and landmark metadata. Check `ui/features-view.js:224` for 日方泊の海岸, `ui/ride-view.js:109` for the castle suffix, and `ui/roadside.js` for nearby objects (#35–37, #42).
- Replace `game/groundclass.js` beach, ash and lava bands (8, 470 and 620 m) and corresponding vegetation and rock rules in `ui/view3d.js:315,760,866`. Use explicit water, park, pavement and slope masks. Review `ui/sealife.js` for river-appropriate wildlife (#25, #42).
- Reconcile the 26 PNGs in [landmark](../ride-on-quest/play/assets/landmark/) and its manifest against `game/landmarks.js` and `ui/landmark-view.js`. Retire fumarole, lavarock, onifort, shrine and palace art and procedural lava. Reuse generic props only where appropriate. Check `enemy/` variants including oniking, redoni, blueoni, onibi, ashpuff and golem, plus NPC, item and hero manifests against new story IDs (#36, #46).
- [style.css](../ride-on-quest/play/renderer/style.css#L30) uses a separate `play/assets/title/island_map.jpg`. Replace it and check the battle fallback in `ui/battle-view.js:33`. Refresh affected screenshots in `shots/{en,ja}/`, preview images in `assets/` and both languages of `guide/{battle,erg,plans}.html`. Review binary art visually during #57. Filename scans cannot establish its contents.

### Story, encounters and sound

- [game/area.js](../ride-on-quest/play/renderer/game/area.js#L7) switches music regions at 100 and 470 m. Enemy zones also use shore distance and a 200 m radius around 江良岳 and 寛保岳. `app.js:1495` and `game/ride.js:171` feed separate consumers. Replace both classifiers together. Map `coast/forest/crater` in `audio/scenes.js` and `audio/recordings.js` (crater selects `hateshinaimichi`) and `coast/forest/summit` in `game/data.js` and `game/course.js`. Check music transitions, encounter availability and recovery dialogue across boundaries (#47).
- Replace `WORLD`, equipment descriptions, enemy tables and boss lines in `game/data.js`, `talks.js`, `trial.js` and `npclines.js`. Update proximity tags in `game/npctalk.js`, story summaries, `i18n/{ja,en,names,names.en,npclines.en,talks.en}.js` and trial UI. Road and place names double as lookup keys. Separate IDs from translated labels before renaming. Preserve training timing and verify short resumed sessions (#44–48).

## Exceptions and release gate

Keep [CREDITS.md](../CREDITS.md), [third-party notices](../ride-on-quest/play/THIRD_PARTY_NOTICES.md#L74) and applicable in-game attribution. Update `cr.terrain` in both locales when the source changes, identifying historical GSI DEM10B separately and crediting Montréal sources (#21). Japanese language support, moon craters in `ui/sky.js`, generic combat fire and historical ride coordinates are not removal targets.

Before #57, run new-map equivalents for ordinary rides, FTP, race, resume, ghost rejection, maps and badges. Test Android and the IC4 separately (#52). Keep the PIN, trainer protocols and static hosting unchanged.

## Reproduce the original baseline

Run inside `ride-on-quest/` at the audited commit with Git and Node. The search lists candidates, including comments and credits. The baseline deliberately exercises the original IDs and should not become a permanent Montréal test.

```sh
set -eu
for file in index.html play/index.html play/renderer/index.html play/renderer/app.js; do test -s "$file"; done
git grep -IlEi '渡島|大島|火の島|島一周|北風泊|江良岳|寛保岳|火山|火口|溶岩|噴火|island|isle of fire|oshima|ōshima|volcan|crater|lava|41[.]5[0-9]{2}|139[.]3[0-9]{2}' -- .
cd play/renderer
node <<'JS'
const assert = require('node:assert/strict')
const fs = require('node:fs')
global.window = {}
require('../assets/map/map-data.js')
const m = window.RQ.mapData, rn = require('./game/roadnet.js')
const net = rn.build(m.roads, m.island, m.places)
const keys = Object.keys
console.log(net.version, keys(m.roads.nodes).length, net.roads.length,
  keys(m.places).length, m.landmarks.length, m.courses.length)
for (const c of m.courses) for (const side of ['left','right']) {
  const start = rn.courseStart(net,c,side), plan = rn.coursePlan(net,c,side)
  assert.equal(plan.seq[0].road,start.road)
  assert.equal(plan.seq[0].dir,start.dir)
  assert.equal(plan.seq.length,c.roads.length)
}
const src = fs.readFileSync('app.js','utf8')
const list = id => src.match(new RegExp(id+' = (\\[[^\\]]+\\])'))[1]
  .match(/'[^']+'/g).map(s=>s.slice(1,-1))
const ring = list('TRIAL_RING')
assert.deepEqual(ring,m.courses.find(c=>c.id==='around').roads)
assert(m.courses.some(c=>c.id==='ring' && c.loop))
for(const name of list('TRIAL_STARTS')) assert(m.places[name])
assert.equal(rn.followDirs(net,ring,'北風泊').size,5)
const missing = new Map(net.byName)
missing.delete(ring[0])
assert.throws(()=>rn.followDirs({...net,byName:missing},ring,'北風泊'),TypeError)
console.log('Baseline and missing-road reproduction passed')
JS
```

Observed with Node 24.24.0: all four Pages file checks passed. The scan returned 48 text files. Coordinate matches were limited to island.json and map-data.js. Network `fl1u3d` produced 24 valid directional plans. The missing-road check changed only an in-memory copy. This audit did not exercise a browser, physical bike or deployed site.
