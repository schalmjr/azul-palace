# Azul Palace

An offline-first, learning-focused browser adaptation of the classic Portuguese tile-drafting board game **Azul**, built with **React 19, TypeScript, Vite, and Tailwind CSS v4**. Designed for computer, iPad, and phone — learn with an interactive first-round tutorial and live Coach hints, practice solo against 3 AI difficulties, pass a device around with 2–4 players, compete in the Daily Palace Challenge, or play online with friends.

## Features

- **Authentic Classic & Gray Variant Azul Rules**: 100 Portuguese *azulejo* tiles (5 geometric colorblind-safe SVG patterns), 5/7/9 Factory Displays for 2/3/4 players, Center spill & `1` First Player Marker, Pattern Lines with live fit/overflow/points previews, exact horizontal + vertical adjacency Wall-Tiling scoring, Floor penalties, end-of-game bonuses (`+2` rows, `+7` columns, `+10` full color sets), and official tie-breakers.
- **Crystal Mosaic Expansion**: Both sides of the expansion board as optional walls. *Double Spaces* doubles tiles placed on its printed spaces; *Big Bonuses* pays `+3` rows, `+10` columns and `+12` colors.
- **Learning-First UX**: Interactive 4-step Guided Tutorial, toggleable live Coach Hints with plain-language strategic explanations, hover/tap ghost previews, quick-reference Rules drawer, Round Recap scoring breakdowns, and chronological Table Log.
- **Fits Your Screen**: On phones and upright tablets the factories, center, your full board and an opponent's full board share one screen. Settings offer only your board, or larger tiles with scrolling. Tiles slide from factory to line, leftovers spill to the Center, and walls score tile by tile (speed adjustable, or off).
- **Game Modes**:
  - **Solo vs. AI**: Apprentice, Artisan, and Master Tiler difficulties (2–4 players).
  - **Pass & Play**: Local 2–4 player matches with optional privacy handoff screen.
  - **Daily Palace Challenge**: Shared deterministic daily seed with streak tracking, plus a private leaderboard for groups of up to 20 friends (today and last 7 days).
  - **Online Multiplayer**: 2–4 player live tables via shareable 6-character invite codes & links, with away-player stand-in support.
- **Match Replay**: Step through any of your last 10 finished matches and see your best missed move, next to the Coach's pick.
- **Bilingual (`EN` / `pt-BR`)**: Instant mid-game switching between English and Brazilian Portuguese.
- **Themes, Audio, Saves & PWA**: 5 Portuguese ceramic visual themes (including sunlit *Lisbon Sun* and *High-Contrast Porcelain*), Web Audio API ceramic sound effects & optional Iberian acoustic ambience, Undo history, local Save Slots, portable Save Codes, optional Google Cloud Sync across devices, 16 Achievements, downloadable PNG summary cards, and offline PWA support.

## Development

```bash
bun install      # or npm install
npm run dev      # start local Vite dev server
npm test         # run Vitest rules & engine test suite
npm run test:rules  # run online tables against firestore.rules (needs Java)
npm run build    # type-check & build production dist/
npm start        # run Node.js production server on PORT (default 8080)
```

## Notice

This is a personal, non-commercial fan project built to learn and practice **Azul**. *Azul* is designed by Michael Kiesling and published by Plan B Games / Next Move Games; please support the official physical board game.
