# Montréal in four seasons

In the [Montréal game](https://kingbain.github.io/ride-on-quest/?world=montreal), open **Settings** and choose a season. Summer is the default. **Follow season** brings spring rain, clear summer skies, drifting autumn leaves or winter snow. Choose clear, rain or snow to override it. **Low effects** stops the moving weather and keeps seasonal ground and trees. It starts enabled with light graphics or a reduced-motion preference. Choices are saved with Montréal settings.

[Controls](settings.png) · [Winter with low effects](2430-low.png) · [Night](night.png) · [WebGL 1 fallback](webgl1.png) · [Winter battle](battle-winter.png)

## Original free ride at 844 × 390

The first two columns show the same stretch of canal and Rue Smith across all four seasons. At the last stop the street sign and both turn choices remain visible. The course position is held while the ride clock, weather and HUD continue running.

| Season | Canal at 1,950 m | Rue Smith at 2,430 m | Saint-Paul at 5,062 m |
| --- | --- | --- | --- |
| Spring | ![Thaw](1950-spring.png) | ![Rain](2430-spring.png) | ![Spring turn](5062-spring.png) |
| Summer | ![Canal](1950-summer.png) | ![Greenery](2430-summer.png) | ![Summer turn](5062-summer.png) |
| Autumn | ![Canal foliage](1950-autumn.png) | ![Maples](2430-autumn.png) | ![Autumn turn](5062-autumn.png) |
| Winter | ![Snowy banks](1950-winter.png) | ![Snow](2430-winter.png) | ![Winter turn](5062-winter.png) |

## Frame cost

Chromium 138 with SwiftShader, simulated trainer, one 1.8-second sample per setting on Rue Smith after the switch. The original game updates every 50 ms. These figures measure delivered frames and rendering work at this stop. They cannot establish GPU headroom or Android performance.

| Setting | Frames/s | Draw calls | Weather points | Textures |
| --- | ---: | ---: | ---: | ---: |
| Summer | 19.9 | 34 | 0 | 12 |
| Spring | 19.8 | 35 | 950 | 12 |
| Autumn | 19.6 | 35 | 260 | 12 |
| Winter | 19.7 | 35 | 1,200 | 12 |
| Winter, low effects | 19.9 | 34 | 0 | 12 |

All four seasons reuse the scene, road markings, tree placements and ground texture array. Weather stops during battle so the original cadence prompts stay clear. WebGL 1 retains the simpler terrain with seasonal trees, surface shading and weather. Physical Android and installed mode remain unverified.

Run the material tests with `node --test tests/ground-materials.test.mjs`. With Playwright available and the Pages directory served on port 8000, run `node tests/seasons-browser.cjs http://127.0.0.1:8000 /tmp/seasons`. Append `webgl1` for the fallback or `signs` for the street sign sample alone.
