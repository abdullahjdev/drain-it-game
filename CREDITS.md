# Credits

## Photos: Pexels

The hidden pictures in `assets/photos/` are from [Pexels](https://www.pexels.com) and used under the
[Pexels license](https://www.pexels.com/license/) (free to use; attribution appreciated). Every
photographer is credited in the app (Settings → Photo credits) with a link to their Pexels page; the full
list with each photo's page is in `src/photos/manifest.ts`. Rebuild with `scripts/fetch-photos.ts`.

## Sound effects: `assets/sounds/sfx/`

Built by `scripts/make-sounds.ts`.

- From [Kenney.nl](https://kenney.nl) (CC0 1.0, public domain):
  - Interface Sounds: `click` (click_001), `notExposed` (tick_002), `bucketPlus` (drop_002)
  - Impact Sounds: `noRoom` (impactSoft_medium_001)
  - Casino Audio: `coin` (chips-collide-1), `coinTick` (chip-lay-1)
- Synthesized for this project by `scripts/make-sounds.ts` (no third-party material):
  the water bloops and bucket chime, `freeze`, `undo`, `timerTick`, `timeUp`, `stuck`, `win`, `lose`,
  `whoosh`, `dailyChime`, `ready`.
- Mixed by `scripts/make-sounds.ts` from the above: `pour_<drops>_c<completions>` (bloops + bucket
  chime + coin clink) and `coins_<n>` (coin clinks).

## Music

`assets/sounds/music.mp3`: supplied by the project owner.

## Art, font

- Game art in `drain-it-assets/` / `assets/images/`: original artwork made for this project.
- Fredoka font (SIL Open Font License) via `@expo-google-fonts/fredoka`.
