# Echoes of Christmas — Presentation Layer Interface

These modules own all visuals, Canvas rendering, procedural art, particles, UI overlays, optional tutorial flow, and Web Audio cues. They **do not** modify game rules or mutate any game state passed into them.

## Owned Files

- `src/presentation/art.js` — Palette, typography helpers, colorblind-safe glyph catalog, and procedural Canvas drawing routines (sky, aurora, hills, cottages, trees, Great Everlight, flagstones, plates, gates, Star Socket, Nell, Frost Echoes).
- `src/presentation/effects.js` — Particle & visual effect system (snowfall, chimney smoke, snow footprints/trails, echo spawn ripples, rewind wave, plate/gate bursts, light-thread beads, tree-tier bloom ribbon, victory celebration).
- `src/presentation/renderer.js` — Main Canvas controller with responsive DPR sizing (`ResizeObserver`), offscreen static background cache, smooth visual actor interpolation decoupled from discrete grid state, reduced-motion awareness, and ambient title/victory scene rendering.
- `src/presentation/audio.js` — Procedural Web Audio synthesizer (celesta/glockenspiel chimes, snow footsteps, musical C/G/E bell chimes with duplicate-note debounce, brass gate chimes, rewind shimmer, victory fanfare, optional ambient pad) with mute persistence.
- `src/presentation/buildInfo.js` — Single central config for `PROTOTYPE_ID` (`PROTO-01`), `BUILD_ID` (from Vite/Vercel/Git metadata, falling back to `LOCAL`), `formatLevelCode()`, and `formatRunReport()`.
- `src/presentation/ui.js` — Premium indie-game UI layer (opening title screen, level select, instructions, minimal HUD, echo choir pips, control keycap strip, touch controls, whisper/hint strip, pause menu, level complete & final victory screens, optional AutoAnimate & Driver.js integration with graceful built-in fallbacks).
- `src/styles.css` — Midnight-blue, snow, brass, frost-cyan, and warm-gold visual theme, responsive layout, accessibility focus rings, and `prefers-reduced-motion` support.

## Expected Package Dependencies (Coordinate with OpenCode)

None are required to run — there are **zero static imports** to uninstalled packages so Vite will never fail to build. Once added to `package.json`, pass them into `createGameUI(...)`:

- `@formkit/auto-animate` → pass as `createGameUI({ autoAnimate })` (also checks `globalThis.__ECHOES_AUTO_ANIMATE__`). Animates DOM HUD counters, echo choir badges, whisper strip, and overlay transitions.
- `driver.js` → pass as `createGameUI({ driver })` (also checks `globalThis.driver?.js?.driver`). Powers the optional, skippable first-time tutorial (Movement → Wait → Rewind/Reset → Echoes & Plates). Includes a styled built-in spotlight fallback when absent.

## Quick Integration Example

```js
import './styles.css';
import { createRenderer, controllerToPresentationState } from './presentation/renderer.js';
import { createGameUI } from './presentation/ui.js';
import { createAudio } from './presentation/audio.js';

const audio = createAudio();
const renderer = createRenderer(canvasEl, { reducedMotion: false });
const ui = createGameUI(uiRootEl, {
  // Optional packages once added to package.json:
  // autoAnimate, driver,
  onPlay: () => { controller.startGame(); sync(); },
  onRewind: () => { controller.resetTimeline(); sync(); },
  onNextLevel: () => { controller.nextLevel(); sync(); },
  onMuteToggle: (muted) => audio.setMuted(muted),
  onMoveInput: (dir) => { controller.handleAction(dir); sync(); },
});

// Direct GameController adapter (zero mutation of engine state):
function sync() {
  const snapshot = controllerToPresentationState(controller);
  renderer.setState(snapshot);
  ui.updateState(snapshot);
}
```

### Also accepted: generic `renderer.setState(state)` / `ui.updateState(state)` shape

All fields are optional with safe defaults:

- Supports `switches: [{ id: 'K', x, y, latched }]` (rendered as glowing brass lantern pedestals with light threads to gates listing `requiresSwitches: ['K']`).
- Supports multi-requirement gates via `requiresPlates: ['A', 'B']`, `requiresSwitches: ['K']`, and `requiresMelody: true`.
- Supports Echo Choir bells & melody via `bells: [{ id, note: 'C' | 'G' | 'E', x, y }]`, `melody: ['C', 'G', 'E']`, and `melodyProgress` (read directly from `sim.melodyProgress`).
- Maps OpenCode phases (`title`, `playing`, `solved`, `complete`, `paused`) directly to presentation screens (`title`, `playing`, `levelComplete`, `victory`, `paused`) and includes `canRewind` (`recording.length > 0`).

### Connecting Bell Audio in `src/main.js` (Outside Presentation Ownership)

`src/presentation/audio.js` already implements `bell` / `bellRung` (C5, E5, G5 with 60ms same-note deduplication), `melodyComplete`, and `melodyReset`. To hear bell sounds during gameplay, add this to `processEngineEvents()` in `src/main.js`:

```js
case 'bellRung':
  audio.play('bell', { note: event.note, actor: event.actor });
  if (
    controller.level.melody.length > 0 &&
    event.progress >= controller.level.melody.length
  ) {
    audio.play('melodyComplete');
  }
  break;
```

*(Note: `renderer.js` already auto-animates bell swinging, musical ripples, and melody-gate bloom from state diffs, so no duplicate audio is played by the renderer.)*

`renderer.setState(state)` and `ui.updateState(state)` accept either structured objects or compact grid arrays. All fields are optional with safe defaults:

```js
{
  screen: 'title' | 'playing' | 'paused' | 'levelComplete' | 'victory',
  levelIndex: 0,
  levelId: 'first-spark',
  levelName: 'The First Spark',
  levelSubtitle: 'Village Square',
  objective: 'Hold the brass plate with an echo and reach the Star Socket.',
  hint: '',                     // optional whisper strip line
  treeTier: 0,                  // 0 = dark, 1 = bottom, 2 = middle, 3 = full + star
  turn: 0,                      // current beat / turn number
  maxEchoes: null,              // optional hint cap; null = unlimited
  minEchoes: 1,                 // recommended minimum echoes for this level
  gridWidth: 9,
  gridHeight: 7,
  // Grid cells: array of strings OR 2D array of chars/objects
  // Recognized chars: '#' wall/house, 'T' pine tree, '.' floor, 'S' start,
  //                   'E' Star Socket exit, 'P' plate, 'G' gate
  grid: [
    '#########',
    '#S..P...#',
    '###.#.###',
    '#...G..E#',
    '#########',
  ],
  player: { x: 1, y: 1, dir: 'right', moving: false },
  echoes: [
    { id: 'echo-0', x: 4, y: 1, dir: 'down', active: true, step: 5, totalSteps: 8, finished: false },
  ],
  plates: [
    { id: 'a', x: 4, y: 1, linkId: 'a', glyph: 'snowflake', color: '#f5be58', active: true },
  ],
  gates: [
    { id: 'a', x: 4, y: 3, linkId: 'a', glyph: 'snowflake', color: '#f5be58', open: true, closingSoon: false },
  ],
  exit: { x: 7, y: 3, unlocked: true },
  start: { x: 1, y: 1 },
  stats: {
    totalTurns: 0,
    totalEchoes: 0,
    completedLevels: [],
  },
}
```
