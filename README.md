# Soldatoid

A browser and mobile port of **OpenSoldat** (1.8.0 / `develop`), built with TypeScript, React, and Canvas. Playable offline as a desktop/mobile PWA or built as a native landscape fullscreen Android APK.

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
