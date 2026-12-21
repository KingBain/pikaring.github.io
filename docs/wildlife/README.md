# Montréal wildlife review · #42

![Five geese banking past the sailboat and wheel](flight.gif)

Five seconds at 12 fps in the shared street pilot. The camera is at rider height at (4823, 2991), turned toward the marina. The flight uses ride seconds 2–7. The game uses the existing ride clock for both swimming and flight.

## Comparison with a8ddd5b

| View | Before | With wildlife |
| --- | --- | --- |
| Old Port at 210 m. Look left of the wheel and alongside the nearest mooring. | ![Marina before](before-right-marina.png) | ![Marina with geese](right-marina.png) |
| Mount Royal pilot, Voie Camillien-Houde at 8 s. The flock crosses above the trees on the left. | ![Park before](before-park.png) | ![Park with geese](park.png) |
| Boulevard Saint-Laurent at 4328 m. The façades still frame the road. | ![Street before](before-right-urban.png) | ![Street after](right-urban.png) |

[Reverse approach](left-marina.png) · [Night by the beacon](right-night.png) · [Tree and rocky bank placement](../vegetation/)

The Old Port photos use the integrated free ride at 844 × 390 with simulated power. The browser advances the course to the same distances on both builds. Time, traffic and the rider pose can vary. Mount Royal uses the shared street pilot because the integrated test runs the Old Port loop.

The original preview supplies the goose seeds. Shallow authored basins also get candidates along their inner edges. The shipped shoreline and surface grid yielded 78 swimming groups across the map. Only nearby groups render. The nine authored flight circuits favour open water and wooded slopes. Birds are oversized for readability on a landscape phone. Flocks alternate flapping and gliding, and all geese disappear at night.

## Verification

- Node 24 tests check repeatability, road and berth buffers, swim loops, terrain clearance, separation in flight, repeatable poses and night visibility. Repeated the placement tests with SHORE_GRAY pointing to the raw 2001 × 2001 grayscale shoreline.
- With a local Pages root and Playwright, run `REVIEW_BIRDS=1 node tests/ground-ride-browser.cjs http://127.0.0.1:8000 /tmp/wildlife after`. Use `baseline` for the earlier site. Both builds passed 11 daylight stops in each direction and the night check. Also checked the WebGL 1 fallback at the marina and beacon on the new build.
- At 210 m heading forward, 8 swimmers and 5 flyers increased draw calls from 41 to 45 and triangles from 38,218 to 40,410. Texture count stayed at 12. The park sample went from 7 to 10 calls. Wildlife uses at most four instanced meshes.
- Short beacon runs in Chromium with SwiftShader measured about 20 fps on both revisions. These runs only check rendering in software. Installed Android and physical IC4 testing remain open under #49.
