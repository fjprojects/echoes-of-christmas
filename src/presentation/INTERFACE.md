# Echoes of Christmas — Presentation Layer Interface

These modules own all visuals, Canvas rendering, procedural art, particles, UI overlays, optional tutorial flow, and Web Audio cues. They **do not** modify game rules or mutate any game state passed into them.

## Owned Files

- `src/presentation/art.js` — Palette, typography helpers, colorblind-safe glyph catalog, and procedural Canvas drawing routines (sky, aurora, hills, cottages, trees, Great Everlight, flagstones, plates, gates, Star Socket, Nell, Frost Echoes).
- `src/presentation/effects.js` — Particle & visual effect system (snowfall, chimney smoke, snow footprints/trails, echo spawn ripples, rewind wave, plate/gate bursts, light-thread beads, tree-tier bloom ribbon, victory celebration).
- `src/presentation/renderer.js` — Main Canvas controller with responsive DPR sizing (`ResizeObserver`), offscreen static background cache, smooth visual actor interpolation decoupled from discrete grid state, reduced-motion awareness, and ambient title/victory scene rendering.
- `src/presentation/audio.js` — Plays the user's exact uploaded orchestral Christmas track (`./audio/uploaded_media_1798174476440.mp3`) as the sole continuous looping background music, alongside independent reverb-backed Web Audio sound effects (C/G/E bells, snow footsteps, plates, lanterns, gates, rewind, and celebration chimes).
- `src/presentation/santa.js` — Santa storyteller for all 4 levels (`first-echo`, `two-hands`, `lantern-grove`, `echo-choir`) with warm prewritten fallback dialogue, safe optional server-side AI endpoint adapter (zero API keys in browser code), caching, timeout fallback, and non-overlapping Web Speech API voice output.
- `src/presentation/buildInfo.js` — Single central config for `PROTOTYPE_ID` (`PROTO-01`), `BUILD_ID` (from Vite/Vercel/Git metadata, falling back to `LOCAL`), `formatLevelCode()`, and `formatRunReport()`.

### Optional Secure AI Endpoint Contract (Not Yet Deployed)

This repository is currently a static Vite app with **no backend** or Vercel serverless function. `santa.js` never stores or sends any API key from the browser. When you add a server endpoint (for example `api/santa.js` on Vercel), set `VITE_SANTA_API_URL=/api/santa` and accept:

```json
POST /api/santa
{
  "levelId": "echo-choir",
  "levelName": "The Echo Choir",
  "objective": "Play the bells in order: C, then G, then E. Then go through the gate.",
  "story": "...",
  "mechanics": ["musical-bells", "melody-order", "echo", "rewind", "melody-gate"],
  "melody": ["C", "G", "E"],
  "progress": { "turn": 0, "echoCount": 0, "melodyProgress": 0, "progressTag": "" },
  "type": "intro" | "hint" | "encouragement" | "victory",
  "rules": "..."
}
```

Return `{ "text": "Short friendly Santa line in simple English." }`. If the endpoint is absent, slow (`>2.5s`), or fails, `santa.js` automatically falls back to its verified prewritten scripts and caches the result.

### Pre-Recorded Santa Voice Assets (Natural Voice Setup)

No TTS credentials or voice recordings are configured in this repository yet. `santa.js` does **not** silently play robotic browser speech unless the player explicitly turns on **Browser Voice Fallback** inside **Sound & Voice**.

To give Santa a warm, natural recorded voice with zero code changes, place MP3 files in `public/audio/santa/` matching `SANTA_VOICE_FILES` in `src/presentation/santa.js`:

- `title-intro.mp3`
- `first-echo-intro.mp3`, `first-echo-hint.mp3`, `first-echo-victory.mp3`
- `two-hands-intro.mp3`, `two-hands-hint.mp3`, `two-hands-victory.mp3`
- `lantern-grove-intro.mp3`, `lantern-grove-hint.mp3`, `lantern-grove-victory.mp3`
- `echo-choir-intro.mp3`, `echo-choir-hint.mp3`, `echo-choir-note-c.mp3`, `echo-choir-note-g.mp3`, `echo-choir-gate.mp3`, `echo-choir-victory.mp3`
- `campaign-victory.mp3`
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
