# Cloud9: Skyline Relay

**60-second esports booth kiosk reaction & tactical intercept mini-game** built for the **Cloud9 x JetBrains: Sky's The Limit Hackathon** (Category 3: Cloud9 Event Mini Game).

Live Booth Kiosk Demo: https://oppo2357.github.io/skyline-relay-c9/

## What It Is
Cloud9: Skyline Relay is designed for physical LAN booths and tournament kiosks:
- **Zero-friction 60-second booth sessions:** Players press `SPACE` or tap `START 60s MATCH` and immediately intercept incoming threats across 4 tactical lanes (`N / E / S / W`)—no tutorial wall required.
- **Tactile Esports Mechanics:**
  - **Cyan Diamond (`◆`):** Single intercept; hit inside the gold **PERFECT RING** for `1.5x` precision bonus + combo scaling.
  - **Cobalt Armor (`⬡`):** Two-hit shielded target; first hit cracks armor with knockback, second shatters.
  - **Gold Clutch Orb (`★`):** High-speed Overtime orb worth `500` base points + heavy Overdrive charge.
  - **Crimson Decoy Bait (`▲`):** **Let it pass.** Disciplined non-fires earn `+150 DISCIPLINE`; hitting it resets your combo.
  - **Skyline Overdrive (`SHIFT` / `Right-Click` / Touch Button):** At `100%` charge, triggers 3.6 seconds of bullet-time (`0.48x` threat speed) + `2x` score multiplier.
- **Live Reaction Telemetry & Booth Leaderboard:** Computes real-time median reaction speed (`ms`), peak combo, precision %, and grade (`S+` to `C`), saves 3-letter arcade initials locally, and exports a **1080×600 PNG Match Receipt Card**.
- **Offline-First & Operator Tempo Loader:** Zero external CDN dependencies (runs offline on congested venue Wi-Fi), procedural Web Audio synthesizer, 3 built-in LAN pacing presets, and a runtime **Custom Tempo JSON** drop-in panel (no proprietary GRID data files bundled or redistributed).

## JetBrains Workflow & Architecture
Structured for JetBrains WebStorm / Rider with checked-in `.idea/runConfigurations/` (`Dev Server (Booth Kiosk)` and `Run Vitest Suite`):
- `src/engine/types.ts` — Strong TypeScript domain models for entities, tempo profiles, and telemetry
- `src/engine/tempo.ts` — Built-in pacing presets & runtime JSON validator (`parseTempoProfileJson`)
- `src/engine/simulation.ts` — 100% pure, deterministic, DOM-free 60fps simulation engine (mulberry32 PRNG, hitstop, Overdrive slow-mo, scoring/reaction telemetry)
- `src/audio/synth.ts` — Zero-asset procedural Web Audio API sound engine with combo pentatonic scaling
- `src/render/canvasRenderer.ts` — High-DPI daylight Cloud9 stadium telemetry Canvas 2D renderer
- `src/kiosk/leaderboard.ts` — Persistent local kiosk leaderboard + 1080×600 PNG Match Card renderer
- `tests/simulation.test.ts` — Automated Vitest unit suite covering sector mapping, PERFECT window, 2-hit armor, decoy discipline, Overdrive 2x, phase transitions, telemetry math, and JSON validation

## Quick Start
```bash
npm install
npm test        # Runs Vitest deterministic simulation suite
npm run dev     # Starts local booth kiosk dev server
npm run build   # Type-checks (tsc) and builds production bundle to dist/
```

## License
MIT — All code, graphics, and procedural audio are 100% original.
