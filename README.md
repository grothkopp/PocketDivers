# PocketDivers

A small top-down co-op shooter for the phone browser, in German. The United Suburbs shrink their soldiers to seven centimetres to save money and drop them into gardens, freezers and basements in tin cans. Clear the objective, throw the air strikes you find lying around, pick an upgrade every time the bar fills up, get on the bus with your weapon.

Play: https://grothkopp.github.io/PocketDivers/ (landscape, works offline after the first visit)

## Development

```
npm install
npm run dev     # http://localhost:5173
npm run build   # type check and bundle into dist/
```

Every push to `main` builds the game and publishes it to GitHub Pages (`.github/workflows/pages.yml`). The site is served under `/PocketDivers/`, so asset paths stay relative.

`?debug` in the address exposes `window.dbg` (renderer, current game, menu, audio, `launch(cfg)`). With `window.__manual = 1` set before loading, the loop stops and `dbg.step(dt)` / `dbg.render()` drive the game from a test.

| Path | Content |
| --- | --- |
| `src/gfx` | All 3D models, built in code. One material with vertex-shader animation, one instanced draw call per model |
| `src/engine` | Renderer and post-processing, particles, audio |
| `src/game` | World generation, enemies, stratagems ("Anträge"), missions, balancing data, texts |
| `src/ui` | HUD, touch, keyboard and gamepad input, menus |
| `tools/audio` | Scripts that generate music, effects and voices |

## Sound

`public/audio`, `src/engine/sprites.json` are generated. `music.mjs` composes and renders the score, `ingredients.mjs` and `sfx.py` build the effects, `voice.py` speaks `src/engine/lines.json` and the barks from `src/game/text.ts`, `pack.sh` packs everything. After changing a spoken line, run `voice.py` and `pack.sh` again. The scripts need the GeneralUser GS sound bank, `spessasynth_core`, the Supertonic model and ffmpeg, none of which are part of this repository.

## Credits

three.js (MIT). Music rendered with GeneralUser GS by S. Christian Collins. Voices generated with Supertonic 3 (OpenRAIL-M). Fonts: Sofia Sans Extra Condensed and Courier Prime (OFL).
