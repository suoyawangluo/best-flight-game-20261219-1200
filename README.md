# Sky Courier — Ring Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/suoyawangluo/best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/suoyawangluo/best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An original browser flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
Thread courier rings over a patchwork valley — river, lake, pine slopes, a town,
hangars and a lighthouse — then land on runway 36.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server. No build step, no network requests.

## Missions

1. **Ring Courier** — 8 rings, then land.
2. **Canyon Post** — 7 low valley gates at golden hour.
3. **Sunset Landing** — 6 dusk rings, gear down, grease the landing.

Fuel burns with throttle, hull takes damage from hard arrivals, stalls drop the
nose, and bullseye rings build a combo. Chase and cockpit cameras (`C`).

## Controls

| Key | Action |
|---|---|
| W / S, Shift / Ctrl, wheel | throttle |
| ← → / A D | bank and turn |
| ↑ / ↓ | nose down / pull up |
| Q / E | rudder |
| G / F / B | gear / flaps / brakes |
| C | chase / cockpit camera |
| Mouse drag | steer |
| P / R / M | pause / restart / mute |

## Layout

- `game/` — the static game (`index.html` + ES modules in `game/src/`)
- `screenshots/` — real captures of the game
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — local static server

Source is split by job: `config` (missions), `world` (terrain), `physics`
(flight model), `render` (3D projection), `hud` (instruments), `input`,
`audio` (procedural engine/chimes), `main` (mission flow and scoring).

MIT licensed.
