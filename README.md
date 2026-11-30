# Geometry Dash — Neon Rhythm Runner

A complete, framework-free rhythm runner built with HTML canvas and the Web Audio API.
Jump, fly, dodge spikes and saws, grab coins, and clear three hand-built neon levels.

## Play

```bash
npm start
# or
bash start.sh
```

Open <http://localhost:3000>. No build step and no external asset files are required —
the soundtrack and sound effects are synthesized at runtime.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Jump / hold to fly | `Space`, `↑`, `W`, `Z` | Tap and hold the canvas |
| Pause | `P` or `Esc` | Pause button |
| Restart | `R` | Pause → Restart |
| Mute | `M` | Music / SFX toggles |

## Levels

1. **Neon Start** — a warm-up with spikes, pits, jump pads, and a short ship section.
2. **Circuit Rush** — triple spikes, orb pits, floating platforms, and a weaving ship corridor.
3. **Overdrive** — the fastest run, with tighter hazards and a saw-filled ship gauntlet.

Each level hides three coins. Best progress, collected coins, clear counts, and audio
settings are stored locally in the browser.

## Verification

```bash
npm run verify
```

The verifier drives a deterministic bot through every level using the exact same physics
module as the game (`js/engine.js`). All three levels must finish for the check to pass.

## Project layout

| File | Purpose |
| --- | --- |
| `index.html` | Screen structure, HUD, menus, and overlays |
| `styles.css` | Neon visual system and responsive layout |
| `js/game.js` | Game loop, state, input, effects, and UI wiring |
| `js/engine.js` | Shared deterministic physics and collision simulation |
| `js/levels.js` | Hand-built level specifications |
| `js/render.js` | Canvas world, hazards, player art, and backgrounds |
| `js/audio.js` | Procedural music and sound effects |
| `tools/verify.js` | Headless level completion check |
| `server.js` | Tiny static development server |

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/TotoZackary/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/TotoZackary/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/TotoZackary/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/TotoZackary/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/TotoZackary/PlayGround).
- 🛠️ [Check build runs](https://github.com/TotoZackary/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/TotoZackary/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/TotoZackary).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
<!-- omgithub:readme:end -->
