# Drain It

A casual water-puzzle game for iOS. Tap exposed colored water blocks to scoop same-color groups into buckets, fill buckets to carry them away, and empty the tank before the timer runs out — revealing a hidden photo behind the water.

<p align="center"><img src="store/screenshots/6.5in-1242-1-drain-the-tank.png" width="240" alt="Drain It screenshot"> <img src="store/screenshots/6.5in-1242-2-reveal-beautiful-photos.png" width="240" alt="Drain It screenshot"> <img src="store/screenshots/6.5in-1242-4-power-ups-to-help.png" width="240" alt="Drain It screenshot"></p>

## Features

- **Live on the iOS App Store**
- 300 hand-tuned levels, every one verified solvable by a built-in solver, plus endless mode
- Difficulty curve with 5 tiers (6×8 → 10×12 tanks, 3 → 7 colors) and HARD / breather levels
- Boosters (+Bucket, Freeze, Undo), coin economy, daily rewards, photo album
- Whole play area rendered in one Skia canvas; all animation on the UI thread (Reanimated 4)
- AdMob rewarded + interstitial ads with ATT and GDPR (UMP) consent flow
- Synthesized sound pipeline and pre-rendered pour sequences

## Tech stack

Expo SDK 57 · React Native 0.86 · TypeScript (strict) · expo-router · Reanimated 4 · React Native Skia · Zustand · Vitest · EAS Build

## Project structure

```
app/            screens (expo-router)
src/engine/     pure TypeScript game logic, unit-tested
src/components/ UI and the Skia game board
src/services/   ads, storage, sound, haptics wrappers
src/levels/     generated level data
scripts/        level generation/validation and asset pipelines
```

`src/engine/` holds the pure TypeScript game logic and level solver (unit-tested, no React imports). `docs/prototype.html` is the original single-file web prototype.

## Run it locally

```bash
npm install
npx expo start        # press w for the web build
npm test              # engine unit tests
npx tsc --noEmit      # typecheck
```

Native builds use a development client via EAS (`npx eas-cli@latest build --profile development`).
Ads use Google's public test IDs in this repository.

## Credits

See [CREDITS.md](CREDITS.md) for sound and photo sources.

---

© 2026 Muhammad Abdullah. All rights reserved. Source shared for portfolio and reference.
