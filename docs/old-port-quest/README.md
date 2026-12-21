# The Clock Tower key · Old Port quest

After deployment, open [Montréal](https://kingbain.github.io/ride-on-quest/?world=montreal), start a free ride and select **Pause → Old Port quest · Clock Tower key**. Follow the three cadence prompts to chase the crow. After recovery, keep pedalling and choose **Finish** to see one combined summary.

![The original battle UI over the moving Montréal street](battle.png)

## Phone landscape review

These captures use the integrated game at 844 × 390 with simulated power and accelerated time. The dialogue capture holds the first line longer. The checkpoint comes from a second run.

| Stage | What to look for | Active music ID |
| --- | --- | --- |
| [Pause](pause.png) | Optional quest while riding | umioiku |
| [Dockhand](dialogue.png) | Original hero, route, HUD and warm-up | umioiku |
| [Crow](battle.png) | Original cadence reels and combat sprites | kiheisen |
| [Recovery](reward.png) | Three earned stars, key returned, reduced power target | yuuhinihabatakukokoro |
| [Reload](checkpoint.png) | Continue from recovery | keijokyoku |
| [Free riding](ride.png) | Original hero visible again with accumulated distance | umioiku |
| [Summary](report.png) | One record across all three parts | orchestrajingle |

## Checks

- The browser test follows the wizard's cadence targets. Both runs kept one scene, one training interval and one trainer subscription across the quest handoff. The original ride object keeps position, direction, speed, route and distance.
- Reloading at recovery retained the road, direction, position, distance and battle result. A fresh page needs a fresh trainer connection or simulator selection. The original mid-battle resume rule restarts that battle.
- The tests check a single credited set, positive Montréal XP and unchanged default records, XP, hero level, equipment unlock level, settings and resume data. Reintroducing the completed checkpoint after the summary did not offer another resume.
- Deterministic tests exercise all four playable heroes with 60 seconds of warm-up, three 30-second intervals, 11 seconds of battle intro and result time, and 60 seconds of recovery. The live view also allows time for combat effects. Skipping gives no battle stars or set credit.
- The music IDs come from the active music player. Physical IC4, installed Android and audible output on a phone remain unverified.

Run from the repository root with Playwright and Chromium available. Serve the site in another terminal with `python3 -m http.server 8000 --bind 127.0.0.1 --directory ride-on-quest`.

```sh
node --test tests/original-montreal.test.mjs
node tests/port-quest-browser.cjs http://127.0.0.1:8000 /tmp/port
RELOAD_QUEST=1 node tests/port-quest-browser.cjs http://127.0.0.1:8000 /tmp/port-reload
```

For #44–48, keep Montréal dialogue and enemy choices in the map adapter. The existing course, battle, training and progress systems handle this encounter. Campaign scheduling, localization and permanent story flags remain separate work.
