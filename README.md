# Soldatoid

A browser and mobile port of **OpenSoldat** (1.8.0 / `develop`), built with TypeScript, React, and Canvas. Playable offline as a desktop/mobile PWA or built as a native landscape fullscreen Android APK.

<img width="2712" height="1220" alt="366892" src="https://github.com/user-attachments/assets/656cbea6-40f4-4b3e-9c72-22f0a036efae" />
<img width="2712" height="1220" alt="366891" src="https://github.com/user-attachments/assets/ec0f7647-8db9-49a2-9bd0-04a7e6cbfe94" />
<img width="2712" height="1220" alt="366890" src="https://github.com/user-attachments/assets/71fdd2c1-c08d-4125-b72b-d9cc6490b0db" />
<img width="2712" height="1220" alt="366889" src="https://github.com/user-attachments/assets/f4f2fa1a-94e5-497c-9085-618dbf2bf05a" />


## Features

- **Accurate Mechanics**: 1:1 physics, movement, weapons (`Weapons.pas`), bot AI (`AI.pas`), and damage calculations matching OpenSoldat `develop`.
- **Game Modes**: Deathmatch, Pointmatch, Team Match, Capture the Flag, Infiltration, Rambo Match, Hold the Flag.
- **Controls**:
  - **Desktop**: Classic keyboard/mouse (`WASD` move/jump/crouch, `Left-Click` shoot, `Right-Click` jet, `E` grenade, `R` reload, `Q` switch weapon).
  - **Mobile**: Responsive touch UI with Twin-Stick aim/fire, jump/jetpack, throw aim guide, and fullscreen toggle.
- **Mod & Asset Support**: Load `.smod` / `.zip` mod packs, custom maps (`.pms`), bot profiles (`.bot`), weapon configs (`weapons.ini`), custom textures, and sounds. Imported assets persist locally via IndexedDB.

## Installation & Platforms

- **Web / PWA**: Open in any modern browser. Click **Install** in the menu to add to your home screen or desktop (runs in landscape fullscreen).
- **Android APK**: Build via GitHub Actions (**Actions → Build Android APK**) or locally with Capacitor (`npx cap add android && node scripts/configure-android.mjs`).

## Development

```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## Credits & Licenses

This project is an unofficial web and mobile port of **OpenSoldat**.

- **Original Game & Creator**: Based on *Soldat* by **Michał Marcinkowski** ([Transhuman Design](https://transhumandesign.com)).
- **OpenSoldat Engine & Code**: Game logic, physics, and mechanics are ported from [opensoldat/opensoldat](https://github.com/opensoldat/opensoldat), developed by the **OpenSoldat Contributors** (see [CONTRIBUTORS.md](https://github.com/opensoldat/opensoldat/blob/develop/CONTRIBUTORS.md)) and licensed under the **MIT License**.
- **Base Game Assets**: The original soldat.smod file is distributed separately and obtained unmodified from the official OpenSoldat Base repository. [opensoldat/base](https://github.com/opensoldat/base), created by **Michał Marcinkowski** and community contributors (see [Credits.md](https://github.com/opensoldat/base/blob/master/Credits.md)), licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**.
- **Disclaimer**: *Soldatoid* is an independent community port and is not affiliated with or endorsed by Michał Marcinkowski, Transhuman Design, or the official OpenSoldat team.
All third-party assets and code remain subject to their respective licenses. Please refer to the original repositories for complete licensing information.
