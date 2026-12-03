# Underworld: A Hades-Inspired Roguelike

A full-scale, top-down action roguelike for the browser, inspired by *Hades* and *Hades 2*. Escape the underworld through four biomes, slay bosses, collect boons from the gods, and grow stronger across runs with Mirror of Night upgrades.

Built with **Phaser 4**, **Vite**, and **Vitest** — no physics engine, custom deterministic combat math, fully testable game logic separated from rendering.

## Play

The game deploys automatically to GitHub Pages on every push to `main`:

```
https://<owner>.github.io/<repo>/
```

## Features

- **4 biomes** — Tartarus, Asphodel Meadows, Elysium, and the Temple of Styx, each ending in a boss fight (Megaera, the Bone Hydra, Theseus & Asterius, and Hades himself, with phase-2 enrage patterns).
- **5 weapons** — Stygian Blade, Heart-Seeking Bow, Chaos Shield, Eternal Spear, and Twin Fists, each with attack, special, and cast (bloodstones) moves plus dash.
- **Daedalus Hammers** — 2 per run, weapon-specific upgrade pool.
- **8 gods × 5 boon slots** — Zeus, Poseidon, Athena, Ares, Artemis, Dionysus, Aphrodite, and Demeter, with common/rare/epic rarities and on-hit proc effects (chain lightning, doom, hangover, chill, deflection, and more).
- **Meta-progression** — Mirror of Night (8 upgrades), Darkness currency, 4 keepsakes, all persisted in `localStorage`.
- **Charon's shop**, door rewards, elite enemies, 2-wave combat rooms with spawn telegraphs, and a full run/hub/title scene flow.

## Controls

| Action | Input |
| --- | --- |
| Move | `W` `A` `S` `D` or Arrow keys |
| Attack | Left click / `J` / `Space` |
| Special | Right click / `K` |
| Cast (bloodstone) | `Q` / `L` |
| Dash | `Shift` / `E` |
| Interact / confirm | `F` / `Enter` |
| Pause | `Esc` / `P` |

## Development

```bash
npm install
npm run dev      # local dev server
npm test         # 35 Vitest tests (balance, combat, data integrity)
npm run build    # production build to dist/
npm run preview  # serve the production build locally
```

### Architecture

- `src/systems/` — pure, Phaser-free game logic (RNG, balance curves, combat math, boon rolls, reward generation)
- `src/data/` — tunable data tables (weapons, boons, enemies/bosses, Mirror/keepsakes)
- `src/entities/` — player and enemy/boss AI (plain classes behind a `world` interface)
- `src/scenes/` — Phaser scenes (title, House of Hades hub, combat arena)
- `tests/` — Vitest suites asserting balance targets (wave clear times, boss fight durations, survivability bounds, rarity distributions)

### Balance model

Enemy HP scales per absolute room and biome; a per-wave threat budget caps the worst-case burst damage a room can deal relative to effective player HP (base + Mirror vitality). Boss HP is tuned so fights land in a 30–150s window at modeled player DPS. The test suite enforces all of these bounds.

## GitHub Pages deployment

`.github/workflows/deploy.yml` runs on every push to `main`:

1. **test** job — `npm ci`, `npm test`, `npm run build`
2. **deploy** job — uploads `dist/` and publishes via `actions/deploy-pages@v4`

`vite.config.js` sets `base: './'` so all asset paths are relative and Pages-compatible.

To enable: repository **Settings → Pages → Source: GitHub Actions**. The first push to `main` then publishes the site automatically.
