# Call of Soldiers

An original, mobile-style 3D team-deathmatch shooter that runs in the browser. Deploy into a sun-baked tactical outpost with a squad of AI allies, fight a squad of enemy bots, and race to 50 eliminations.

Built with [Three.js](https://threejs.org/) and [Vite](https://vite.dev/).

## Play

```bash
npm install
npm run dev -- --port 3002
```

Open <http://localhost:3002>. Production builds use `npm run build` and can be served with `npm run preview`.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Move | `WASD` / arrow keys | left joystick |
| Look / aim | mouse | drag the right side |
| Fire | left mouse | fire button |
| Aim down sights | right mouse | AIM |
| Reload | `R` | RELOAD |
| Swap weapon | `Q` / `1` / `2` | SWAP |
| Sprint | `Shift` | push joystick to edge |
| Jump / crouch | `Space` / `C` | JUMP / CROUCH |
| Frag grenade | `G` | FRAG |
| UAV / airstrike | `F` / `V` or HUD cards | HUD cards |
| Pause | `Esc` or pause button | pause button |

## Features

- Two weapons: M4A1 "Spectre" rifle and RAPTOR 9 SMG, each with its own ammo, recoil and reload.
- 4v4 bot combat with line-of-sight checks, cover movement, burst fire and respawns.
- Damage, armor, headshots, hitmarkers, damage numbers, kill feed and killstreaks.
- UAV recon and airstrike scorestreaks, frag grenades, ADS and sprint/crouch stances.
- Full match flow: lobby, live HUD, pause, respawn timer, victory/defeat summary and replay.
- Responsive portrait/landscape HUD with mouse-and-keyboard and touch controls.
- Procedural textures, merged static geometry, pooled effects and capped pixel ratio for smooth mobile play.

## Project layout

- `index.html` — lobby, HUD, pause, respawn and match-end markup.
- `src/main.js` — Three.js world, bots, weapons, controls, effects and match logic.
- `src/style.css` — art direction, HUD and responsive layouts.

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
