# OpenSoldat Web

A browser-native TypeScript/React/Canvas port of **OpenSoldat** (`Mentalizt/opensoldat`, `develop` branch) — the fast-paced 2D side-view arena shooter with jet boots, polygon maps, ragdolls, and classic arsenal. Runs fully offline in the browser with desktop and mobile Twin-Stick touch controls.

## Mandatory Startup Files

No maps, bots, textures, or weapon artwork are bundled or fabricated. On launch, the startup upload screen asks you to load authentic Soldat / OpenSoldat assets from your device:

- **Maps (`.pms`)** — Required to enter a match. Parses polygons (types `0..25`), perpendiculars, UV coordinates, colliders, spawns, flags, pickups, stationary M2 guns, scenery, and bot waypoints.
- **Bots (`.bot`)** — Optional. Bots only spawn from uploaded `.bot` files (`SharedConfig.pas` INI format).
- **Weapons (`weapons.ini`)** — Optional override applied directly on top of the exact `Weapons.pas` Normal and Realistic tables.
- **Sprites, Textures, Animations & Audio** — Optional `.png/.bmp/.tga` (`gostek-gfx`, `weapons-gfx`, `scenery-gfx`, `textures`, `interface-gfx`), `.poa` animations, and `.wav/.ogg` sounds.

## What Was Ported (`develop`)

- **Game Modes**: Deathmatch (DM), Pointmatch (PM), Team Match (TM), Capture the Flag (CTF), Infiltration (INF), Rambo Match, and Hold the Flag (HTF).
- **Rulesets**: **Normal** (150 HP) and **Realistic** (65 HP) with Survival option and `CreateWMChecksum` parity.
- **Exact Weapons (`shared/Weapons.pas`)**: All 23 weapon definitions including `thrownknife`, shell-by-shell SPAS-12/Ruger reloads, LAW crouch/prone + startup requirement, M79 empty spawn reload, cluster grenade splits (5 sub-clusters on map collision), and M2 stationary gun overheat/aim jitter (`STAT_RADIUS = 15`, `M2GUN_OVERAIM = 4`, `M2GUN_OVERHEAT = 18`).
- **Physics & Combat**: Exact gravity/damping/movement/surface friction constants, 7-point `BodyPartsPriority` (`[12, 11, 10, 6, 5, 4, 3]`) hitbox collision with `PART_RADIUS = 7` (`8` for fragnades), non-melee `-2px` X offset, special polygon effects (`deadly`, `hurts`, `hurtFlaggers`, `explosive`, `regenerates`, `ice`, `bouncy`), Vest/Berserker/Flame God damage rules, and chain explosions (`AFTER_EXPLOSION_RADIUS = 50`).
- **Controls**:
  - Desktop: `A/D` move, `W/Space` jump/backflip, `S` crouch, `X/Ctrl` prone, `Right-Click/Shift` jet boots, `Left-Click` fire, `E/G/Middle-Click` grenade (or throw knife), `R` reload, `Q/Scroll/1–2` switch weapon, `F` drop/use M2, `B` weapon menu, `M` minimap, `Tab` scoreboard, `Esc` pause.
  - Mobile: Responsive layout with multi-touch Twin-Stick aim/fire controls.

## Not Included

- Multiplayer, networking, or dedicated server (`opensoldatserver`)
- Native Free Pascal / SDL2 / OpenGL / OpenAL compilation
- PascalScript scripting engine, Steamworks, or anti-cheat modules

## Development

```bash
npm install
npm run dev
```

Runs on `http://localhost:3000`.
