/**
 * Echoes of Christmas — UI & Interactive Tutorial Layer
 *
 * Pure Vanilla JS DOM presentation layer with zero broken static dependencies.
 * Supports optional injection of:
 *   - `@formkit/auto-animate` via `options.autoAnimate` (or globalThis.__ECHOES_AUTO_ANIMATE__)
 *   - `driver.js` via `options.driver` (or globalThis.driver?.js?.driver)
 * Includes polished built-in animation & spotlight tutorial fallbacks when absent.
 */

const DEFAULT_LEVELS = Object.freeze([
  {
    index: 0,
    id: 'first-spark',
    name: 'The First Spark',
    subtitle: 'Village Square',
    treeTier: 1,
    minEchoes: 1,
    idea: 'You stay. I go.',
    objective: 'Guide an echo onto the brass plate, then reach the Star Socket.',
  },
  {
    index: 1,
    id: 'frost-fair',
    name: 'The Frost Fair',
    subtitle: 'Market Lane',
    treeTier: 2,
    minEchoes: 2,
    idea: 'You hold the first door. I will hold the second.',
    objective: 'Relay two echoes through matching plates to open the lane.',
  },
  {
    index: 2,
    id: 'longest-night',
    name: 'The Longest Night',
    subtitle: 'Tree Courtyard',
    treeTier: 3,
    minEchoes: 3,
    idea: 'Hold this door for me. Then let it close behind us.',
    objective: 'Coordinate three echoes to crown The Great Everlight.',
  },
]);

const TUTORIAL_STORAGE_KEY = 'echoes-of-christmas-tutorial-seen';

const ICONS = {
  star: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a2 2 0 0 0-2 2v.4C6.6 5.2 4.5 8.2 4.5 12v4.3L3 18v1h18v-1l-1.5-1.7V12c0-3.8-2.1-6.8-5.5-7.6V4a2 2 0 0 0-2-2zm0 20a2.5 2.5 0 0 0 2.4-2H9.6a2.5 2.5 0 0 0 2.4 2z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" rx="1.4" fill="currentColor"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.4" fill="currentColor"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>`,
  help: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9.6 9.3a2.6 2.6 0 1 1 3.7 2.4c-.9.4-1.3 1-1.3 2"/><circle cx="12" cy="17.2" r="1" fill="currentColor"/></svg>`,
  restart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 12a8 8 0 1 0 2.3-5.6L4 8.7M4 4v4.7h4.7"/></svg>`,
  move: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3l3 4H9l3-4zm0 18l-3-4h6l-3 4zM3 12l4-3v6l-4-3zm18 0l-4 3V9l4 3z"/></svg>`,
  wait: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M12 7.5V12l3.2 2"/></svg>`,
  plate: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="4" fill="currentColor" opacity="0.75"/></svg>`,
  treeMini: (tier = 0) => {
    const t1 = tier >= 1 ? '#ffd875' : 'rgba(180,206,240,0.22)';
    const t2 = tier >= 2 ? '#ffd875' : 'rgba(180,206,240,0.22)';
    const t3 = tier >= 3 ? '#ffd875' : 'rgba(180,206,240,0.22)';
    const st = tier >= 3 ? '#fff7cf' : 'rgba(180,206,240,0.28)';
    return `<svg viewBox="0 0 24 28" aria-hidden="true">
      <polygon points="12,1 13.4,3.8 16.4,4.2 14,6 14.8,9 12,7.3 9.2,9 10,6 7.6,4.2 10.6,3.8" fill="${st}"/>
      <polygon points="12,6 17,13 7,13" fill="${t3}"/>
      <polygon points="12,11 19,19 5,19" fill="${t2}"/>
      <polygon points="12,16 21,25 3,25" fill="${t1}"/>
      <rect x="10.2" y="24.5" width="3.6" height="3" rx="0.8" fill="#6b4a35"/>
    </svg>`;
  },
};

const ECHO_COLORS = ['#6ce6ff', '#82c8ff', '#6ff2d6', '#b99cff', '#fface1'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function loadTutorialSeen() {
  try {
    return window.localStorage?.getItem(TUTORIAL_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveTutorialSeen() {
  try {
    window.localStorage?.setItem(TUTORIAL_STORAGE_KEY, '1');
  } catch {
    // Ignore storage issues.
  }
}

function getTutorialSteps() {
  return [
    {
      element: '[data-tut="move"]',
      popover: {
        title: '1. Move on the Beat',
        description: 'Use the Arrow keys or WASD (or the on-screen D-pad) to guide Nell one tile at a time through Mistlewick.',
      },
    },
    {
      element: '[data-tut="wait"]',
      popover: {
        title: '2. Pause & Wait',
        description: 'Press Space to hold still for a beat. Waiting lets your past echoes catch up or hold a brass gate open longer.',
      },
    },
    {
      element: '[data-tut="rewind"]',
      popover: {
        title: '3. Fold Time (Rewind)',
        description: 'Press R (or tap the Frost Bell) to rewind. Your previous run becomes a Frost Echo that repeats every step you took.',
      },
    },
    {
      element: '[data-tut="echoes"]',
      popover: {
        title: '4. Echoes & Pressure Plates',
        description: 'Every glowing Frost Echo can stand on a brass pressure plate to unlock its matching stained-glass gate — even after you rewind again!',
      },
    },
  ];
}

export function createGameUI(root, options = {}) {
  if (!root || !(root instanceof HTMLElement)) {
    throw new Error('createGameUI requires a valid container HTMLElement');
  }

  const levels = Array.isArray(options.levels) && options.levels.length > 0
    ? options.levels
    : DEFAULT_LEVELS;

  const autoAnimateFn = options.autoAnimate
    || (typeof globalThis !== 'undefined' ? globalThis.__ECHOES_AUTO_ANIMATE__ : null);

  const driverFactory = options.driver
    || (typeof globalThis !== 'undefined' ? (globalThis.driver?.js?.driver || globalThis.driver) : null);

  const callbacks = {
    onPlay: options.onPlay || (() => {}),
    onSelectLevel: options.onSelectLevel || (() => {}),
    onRestartRoom: options.onRestartRoom || (() => {}),
    onRewind: options.onRewind || (() => {}),
    onPauseToggle: options.onPauseToggle || (() => {}),
    onHint: options.onHint || (() => {}),
    onNextLevel: options.onNextLevel || (() => {}),
    onMuteToggle: options.onMuteToggle || (() => {}),
    onMoveInput: options.onMoveInput || (() => {}),
    onReturnToTitle: options.onReturnToTitle || (() => {}),
    onTutorialComplete: options.onTutorialComplete || (() => {}),
    onUiSound: options.onUiSound || (() => {}),
  };

  let state = {
    screen: 'title',
    levelIndex: 0,
    levelName: levels[0].name,
    levelSubtitle: levels[0].subtitle,
    objective: levels[0].objective,
    hint: '',
    treeTier: 0,
    turn: 0,
    minEchoes: 1,
    echoes: [],
    stats: { totalTurns: 0, totalEchoes: 0, completedLevels: [] },
  };
  let modalView = null; // null | 'levelSelect' | 'instructions'
  let muted = !!options.muted;
  let activeTutorialCleanup = null;
  let autoAnimateControllers = [];
  let keyHighlightTimer = null;
  let lastEchoCount = -1;
  let lastTurn = -1;
  let lastModalView = null;
  let lastScreen = null;

  // Build persistent shell so AutoAnimate & focus remain stable across updates
  root.classList.add('eoc-ui-root');
  root.innerHTML = `
    <div class="eoc-hud" data-role="hud" aria-label="Game status">
      <div class="eoc-hud-left">
        <div class="eoc-glass eoc-level-badge">
          <div class="eoc-tree-progress" data-role="tree-progress" aria-label="Great Everlight progress"></div>
          <div class="eoc-level-text">
            <span class="eoc-kicker" data-role="level-subtitle">Village Square</span>
            <h2 class="eoc-level-title" data-role="level-title">The First Spark</h2>
          </div>
        </div>
        <div class="eoc-glass eoc-objective" data-role="objective" aria-live="polite"></div>
      </div>

      <div class="eoc-hud-right">
        <div class="eoc-glass eoc-stat-pill" aria-label="Turn count">
          <span class="eoc-stat-label">Turn</span>
          <span class="eoc-stat-value" data-role="turn-count">0</span>
        </div>

        <div class="eoc-glass eoc-echo-panel" data-tut="echoes" aria-label="Echo choir">
          <div class="eoc-echo-header">
            <span class="eoc-stat-label">Echoes</span>
            <span class="eoc-stat-value" data-role="echo-count">0</span>
          </div>
          <div class="eoc-echo-pips" data-role="echo-pips" aria-live="polite"></div>
        </div>

        <div class="eoc-hud-actions">
          <button type="button" class="eoc-icon-btn" data-action="hint" aria-label="Show hint or tutorial" title="Hint (H)">${ICONS.help}</button>
          <button type="button" class="eoc-icon-btn" data-action="mute" aria-label="Toggle sound" aria-pressed="false" title="Mute / Unmute">${ICONS.soundOn}</button>
          <button type="button" class="eoc-icon-btn" data-action="pause" aria-label="Pause game" title="Pause (Esc)">${ICONS.pause}</button>
        </div>
      </div>
    </div>

    <div class="eoc-bottom-dock" data-role="bottom-dock">
      <div class="eoc-whisper" data-role="whisper" aria-live="polite"></div>

      <div class="eoc-controls-bar">
        <div class="eoc-glass eoc-key-strip" aria-label="Keyboard controls">
          <span class="eoc-key-group" data-tut="move" data-key="move">
            <kbd>WASD</kbd><kbd>↑↓←→</kbd><span>Move</span>
          </span>
          <span class="eoc-key-group" data-tut="wait" data-key="wait">
            <kbd>Space</kbd><span>Wait</span>
          </span>
          <span class="eoc-key-group" data-tut="rewind" data-key="rewind">
            <kbd>R</kbd><span>Rewind</span>
          </span>
          <span class="eoc-key-group" data-key="restart">
            <kbd>⌫</kbd><span>Restart</span>
          </span>
          <span class="eoc-key-group" data-key="hint">
            <kbd>H</kbd><span>Hint</span>
          </span>
          <span class="eoc-key-group" data-key="pause">
            <kbd>Esc</kbd><span>Pause</span>
          </span>
        </div>

        <button type="button" class="eoc-bell-btn" data-action="rewind" aria-label="Rewind time and create a frost echo">
          <span class="eoc-bell-icon">${ICONS.bell}</span>
          <span>Rewind</span>
        </button>
      </div>

      <div class="eoc-touch-pad" aria-label="Touch movement controls">
        <button type="button" class="eoc-dpad-btn" data-dir="up" aria-label="Move up">▲</button>
        <div class="eoc-dpad-mid">
          <button type="button" class="eoc-dpad-btn" data-dir="left" aria-label="Move left">◀</button>
          <button type="button" class="eoc-dpad-btn eoc-dpad-wait" data-dir="wait" aria-label="Wait one beat">•</button>
          <button type="button" class="eoc-dpad-btn" data-dir="right" aria-label="Move right">▶</button>
        </div>
        <button type="button" class="eoc-dpad-btn" data-dir="down" aria-label="Move down">▼</button>
      </div>
    </div>

    <div class="eoc-overlay-host" data-role="overlay-host"></div>
    <div class="eoc-tutorial-host" data-role="tutorial-host"></div>
  `;

  const elHud = root.querySelector('[data-role="hud"]');
  const elBottom = root.querySelector('[data-role="bottom-dock"]');
  const elTreeProgress = root.querySelector('[data-role="tree-progress"]');
  const elLevelSubtitle = root.querySelector('[data-role="level-subtitle"]');
  const elLevelTitle = root.querySelector('[data-role="level-title"]');
  const elObjective = root.querySelector('[data-role="objective"]');
  const elTurnCount = root.querySelector('[data-role="turn-count"]');
  const elEchoCount = root.querySelector('[data-role="echo-count"]');
  const elEchoPips = root.querySelector('[data-role="echo-pips"]');
  const elWhisper = root.querySelector('[data-role="whisper"]');
  const elOverlayHost = root.querySelector('[data-role="overlay-host"]');
  const elTutorialHost = root.querySelector('[data-role="tutorial-host"]');
  const btnMute = root.querySelector('[data-action="mute"]');

  // Attach @formkit/auto-animate to appropriate DOM containers (never Canvas!)
  if (typeof autoAnimateFn === 'function') {
    const targets = [elEchoPips, elOverlayHost, elWhisper];
    for (const target of targets) {
      if (target) {
        try {
          const ctrl = autoAnimateFn(target, { duration: 220, easing: 'ease-out' });
          if (ctrl) autoAnimateControllers.push(ctrl);
        } catch {
          // Graceful fallback if injected function signature differs.
        }
      }
    }
  }

  function updateMuteButton() {
    if (!btnMute) return;
    btnMute.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btnMute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    btnMute.title = muted ? 'Unmute sound' : 'Mute sound';
  }

  function renderHud() {
    const showHud = state.screen === 'playing' || state.screen === 'paused';
    elHud.classList.toggle('is-visible', showHud);
    elBottom.classList.toggle('is-visible', showHud && !modalView);

    const meta = levels[state.levelIndex] || levels[0];
    elLevelSubtitle.textContent = state.levelSubtitle || meta.subtitle || '';
    elLevelTitle.textContent = state.levelName || meta.name || `Level ${(state.levelIndex ?? 0) + 1}`;
    elObjective.textContent = state.objective || meta.objective || '';
    elTreeProgress.innerHTML = ICONS.treeMini(state.treeTier ?? state.levelIndex ?? 0);

    const turnVal = Number(state.turn ?? 0);
    elTurnCount.textContent = String(turnVal);
    if (lastTurn !== turnVal && lastTurn !== -1) {
      elTurnCount.classList.remove('eoc-bump');
      void elTurnCount.offsetWidth;
      elTurnCount.classList.add('eoc-bump');
    }
    lastTurn = turnVal;

    const echoes = Array.isArray(state.echoes) ? state.echoes : [];
    const minEchoes = state.minEchoes ?? meta.minEchoes ?? 1;
    elEchoCount.textContent = minEchoes ? `${echoes.length}/${minEchoes}` : String(echoes.length);

    // Update echo pips minimally so AutoAnimate/CSS transitions animate smoothly
    if (echoes.length !== lastEchoCount || elEchoPips.children.length === 0) {
      const slotTotal = Math.max(minEchoes, echoes.length);
      let html = '';
      for (let i = 0; i < slotTotal; i++) {
        if (i < echoes.length) {
          const color = ECHO_COLORS[i % ECHO_COLORS.length];
          const label = ROMAN[i] || String(i + 1);
          html += `<span class="eoc-echo-pip is-active" style="--pip-color:${color}" title="Frost Echo ${label}">${label}</span>`;
        } else {
          html += `<span class="eoc-echo-pip is-empty" title="Empty echo slot"></span>`;
        }
      }
      elEchoPips.innerHTML = html;
      lastEchoCount = echoes.length;
    }

    const hintText = state.hint || '';
    elWhisper.textContent = hintText;
    elWhisper.classList.toggle('is-visible', Boolean(hintText));
    updateMuteButton();
  }

  function buildTitleOverlay() {
    return `
      <section class="eoc-title-screen" aria-label="Echoes of Christmas title screen">
        <div class="eoc-title-card">
          <div class="eoc-emblem" aria-hidden="true">${ICONS.star}</div>
          <p class="eoc-eyebrow">Mistlewick Winter Tale</p>
          <h1 class="eoc-title">Echoes of<br><span>Christmas</span></h1>
          <p class="eoc-tagline">You cannot be in two places at once.<br>Be in more.</p>

          <div class="eoc-title-actions">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="play">
              <span>Play</span>
            </button>
            <div class="eoc-title-secondary">
              <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
              <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-instructions">How to Play</button>
              <button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-icon-inline" data-action="mute" aria-pressed="${muted ? 'true' : 'false'}">
                ${muted ? ICONS.soundOff : ICONS.soundOn}
                <span>${muted ? 'Muted' : 'Sound On'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function buildLevelSelectOverlay() {
    const completed = new Set(state.stats?.completedLevels || []);
    const cards = levels.map((lvl, idx) => {
      const done = completed.has(lvl.id) || completed.has(idx);
      const active = idx === state.levelIndex && state.screen !== 'title';
      return `
        <button type="button" class="eoc-level-card ${done ? 'is-complete' : ''} ${active ? 'is-current' : ''}" data-select-level="${idx}">
          <div class="eoc-level-card-top">
            <span class="eoc-level-num">Level ${idx + 1}</span>
            <span class="eoc-level-tier-icon">${ICONS.treeMini(lvl.treeTier ?? idx + 1)}</span>
          </div>
          <h3>${escapeHtml(lvl.name)}</h3>
          <p class="eoc-level-sub">${escapeHtml(lvl.subtitle || '')}</p>
          <p class="eoc-level-idea">“${escapeHtml(lvl.idea || lvl.objective || '')}”</p>
          <div class="eoc-level-meta">
            <span>${lvl.minEchoes ?? idx + 1} Echo${(lvl.minEchoes ?? idx + 1) === 1 ? '' : 'es'}</span>
            <span>${done ? '★ Lit' : 'Play →'}</span>
          </div>
        </button>
      `;
    }).join('');

    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-wide" role="dialog" aria-modal="true" aria-labelledby="eoc-levels-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Three Rooms, One Night</p>
              <h2 id="eoc-levels-heading">Select a Level</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="close-modal" aria-label="Close level select">✕</button>
          </div>
          <div class="eoc-level-grid">${cards}</div>
        </div>
      </div>
    `;
  }

  function buildInstructionsOverlay() {
    return `
      <div class="eoc-backdrop" data-action="close-modal">
        <div class="eoc-dialog eoc-dialog-wide" role="dialog" aria-modal="true" aria-labelledby="eoc-rules-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Lamplighter’s Field Guide</p>
              <h2 id="eoc-rules-heading">How to Play</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="close-modal" aria-label="Close instructions">✕</button>
          </div>

          <div class="eoc-rules-grid">
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon">${ICONS.move}</div>
              <h3>Move on the Beat</h3>
              <p>Use <kbd>WASD</kbd> or <kbd>Arrow Keys</kbd> to step across the snowy square toward the golden Star Socket.</p>
            </article>
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon">${ICONS.wait}</div>
              <h3>Pause &amp; Time Your Step</h3>
              <p>Press <kbd>Space</kbd> to wait one beat so your echoes can reach plates and hold doors right when you need them.</p>
            </article>
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon eoc-rule-cyan">${ICONS.bell}</div>
              <h3>Rewind to Add an Echo</h3>
              <p>Press <kbd>R</kbd> to fold time. Your past run replays as a glowing Frost Echo — never a failure, always a helper.</p>
            </article>
            <article class="eoc-rule-card">
              <div class="eoc-rule-icon eoc-rule-gold">${ICONS.plate}</div>
              <h3>Match Glyphs &amp; Hold Gates</h3>
              <p>Each brass plate links to its stained-glass gate via a glowing floor thread and matching symbol. Only Nell can enter the Star Socket.</p>
            </article>
          </div>

          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="start-tutorial">Start Guided Tour</button>
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="close-modal">Got It</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildPauseOverlay() {
    return `
      <div class="eoc-backdrop">
        <div class="eoc-dialog" role="dialog" aria-modal="true" aria-labelledby="eoc-pause-heading">
          <div class="eoc-dialog-header">
            <div>
              <p class="eoc-kicker">Time Stands Still</p>
              <h2 id="eoc-pause-heading">Paused</h2>
            </div>
            <button type="button" class="eoc-icon-btn" data-action="resume" aria-label="Resume game">✕</button>
          </div>
          <div class="eoc-menu-stack">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="resume">Resume</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="restart">Restart Room (Clear Echoes)</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-instructions">How to Play</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="start-tutorial">Replay Tutorial</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="title">Return to Title</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildLevelCompleteOverlay() {
    const meta = levels[state.levelIndex] || levels[0];
    const hasNext = state.levelIndex + 1 < levels.length;
    const echoes = Array.isArray(state.echoes) ? state.echoes.length : 0;
    const tier = state.treeTier ?? meta.treeTier ?? state.levelIndex + 1;
    const tierNames = ['Bottom Tier', 'Middle Tier', 'Top Tier & Star'];
    return `
      <div class="eoc-backdrop">
        <div class="eoc-dialog eoc-dialog-celebrate" role="dialog" aria-modal="true" aria-labelledby="eoc-complete-heading">
          <div class="eoc-celebrate-tree">${ICONS.treeMini(tier)}</div>
          <p class="eoc-kicker">${escapeHtml(tierNames[Math.max(0, Math.min(2, tier - 1))] || 'Tier')} Restored</p>
          <h2 id="eoc-complete-heading">${escapeHtml(state.levelName || meta.name)}</h2>
          <p class="eoc-dialog-copy">A ribbon of golden light rises up The Great Everlight.</p>

          <div class="eoc-stat-row">
            <div class="eoc-stat-box"><span>Turns</span><strong>${state.turn ?? 0}</strong></div>
            <div class="eoc-stat-box"><span>Echoes</span><strong>${echoes}</strong></div>
          </div>

          <div class="eoc-dialog-footer">
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="restart">Replay</button>
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="${hasNext ? 'next-level' : 'victory-continue'}">
              ${hasNext ? 'Next Level' : 'Light the Star'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function buildVictoryOverlay() {
    const totalTurns = state.stats?.totalTurns ?? state.turn ?? 0;
    const totalEchoes = state.stats?.totalEchoes ?? (Array.isArray(state.echoes) ? state.echoes.length : 0);
    return `
      <section class="eoc-victory-screen" aria-label="Victory celebration">
        <div class="eoc-victory-card">
          <div class="eoc-emblem is-victory" aria-hidden="true">${ICONS.star}</div>
          <p class="eoc-eyebrow">The Great Everlight Shines Again</p>
          <h2 class="eoc-victory-quote">“No one lights the tree alone.”</h2>
          <p class="eoc-dialog-copy">Mistlewick glows warm beneath the winter stars, carried by every step you shared with your past self.</p>

          <div class="eoc-stat-row">
            <div class="eoc-stat-box"><span>Total Turns</span><strong>${totalTurns}</strong></div>
            <div class="eoc-stat-box"><span>Echoes Shared</span><strong>${totalEchoes}</strong></div>
          </div>

          <div class="eoc-title-secondary">
            <button type="button" class="eoc-btn eoc-btn-primary" data-action="play">Play Again</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="open-levels">Select Level</button>
            <button type="button" class="eoc-btn eoc-btn-ghost" data-action="title">Title</button>
          </div>
        </div>
      </section>
    `;
  }

  function renderOverlay() {
    let html = '';
    if (modalView === 'levelSelect') {
      html = buildLevelSelectOverlay();
    } else if (modalView === 'instructions') {
      html = buildInstructionsOverlay();
    } else if (state.screen === 'title') {
      html = buildTitleOverlay();
    } else if (state.screen === 'paused') {
      html = buildPauseOverlay();
    } else if (state.screen === 'levelComplete') {
      html = buildLevelCompleteOverlay();
    } else if (state.screen === 'victory') {
      html = buildVictoryOverlay();
    }
    elOverlayHost.innerHTML = html;
  }

  function updateState(nextState) {
    if (!nextState || typeof nextState !== 'object') return;
    const prevScreen = state.screen;
    state = { ...state, ...nextState };

    const overlayChanged = prevScreen !== state.screen || lastModalView !== modalView;
    lastScreen = state.screen;
    lastModalView = modalView;

    renderHud();
    if (overlayChanged) {
      renderOverlay();
      if (state.screen === 'playing' && prevScreen === 'title' && !loadTutorialSeen() && options.autoStartTutorial !== false) {
        window.setTimeout(() => {
          if (state.screen === 'playing' && !modalView) startTutorial();
        }, 550);
      }
    }
  }

  /**
   * Optional first-time guided tutorial.
   * Uses `driver.js` if provided, otherwise uses a sleek built-in spotlight tour.
   */
  function startTutorial() {
    stopTutorial();
    const steps = getTutorialSteps();
    saveTutorialSeen();

    if (typeof driverFactory === 'function') {
      try {
        const d = driverFactory({
          showProgress: true,
          allowClose: true,
          overlayOpacity: 0.58,
          stagePadding: 8,
          steps,
          onDestroyed: () => {
            activeTutorialCleanup = null;
            callbacks.onTutorialComplete();
          },
        });
        d.drive();
        activeTutorialCleanup = () => {
          try { d.destroy(); } catch { /* noop */ }
        };
        return;
      } catch {
        // Fall through to built-in spotlight coachmarks.
      }
    }

    // Built-in skippable spotlight coachmark fallback
    let idx = 0;
    const drawStep = () => {
      const step = steps[idx];
      if (!step) {
        stopTutorial();
        callbacks.onTutorialComplete();
        return;
      }

      const targetEl = root.querySelector(step.element);
      elTutorialHost.querySelectorAll('.is-tut-highlight').forEach((n) => n.classList.remove('is-tut-highlight'));
      root.querySelectorAll('.is-tut-highlight').forEach((n) => n.classList.remove('is-tut-highlight'));
      if (targetEl) targetEl.classList.add('is-tut-highlight');

      const rect = targetEl?.getBoundingClientRect();
      const cardWidth = Math.min(340, window.innerWidth - 32);
      let top = window.innerHeight * 0.5 - 90;
      let left = window.innerWidth * 0.5 - cardWidth / 2;

      if (rect && rect.width > 0 && rect.height > 0) {
        left = Math.max(16, Math.min(window.innerWidth - cardWidth - 16, rect.left + rect.width / 2 - cardWidth / 2));
        if (rect.top > window.innerHeight * 0.52) {
          top = Math.max(16, rect.top - 178);
        } else {
          top = Math.min(window.innerHeight - 190, rect.bottom + 18);
        }
      }

      elTutorialHost.innerHTML = `
        <div class="eoc-tut-scrim" data-tut-action="skip"></div>
        <div class="eoc-tut-card" role="dialog" aria-label="${escapeHtml(step.popover.title)}" style="top:${Math.round(top)}px;left:${Math.round(left)}px;width:${Math.round(cardWidth)}px;">
          <div class="eoc-tut-meta">
            <span>Tip ${idx + 1} of ${steps.length}</span>
            <button type="button" class="eoc-tut-skip" data-tut-action="skip">Skip</button>
          </div>
          <h3>${escapeHtml(step.popover.title)}</h3>
          <p>${escapeHtml(step.popover.description)}</p>
          <div class="eoc-tut-actions">
            ${idx > 0 ? '<button type="button" class="eoc-btn eoc-btn-ghost eoc-btn-sm" data-tut-action="prev">Back</button>' : '<span></span>'}
            <button type="button" class="eoc-btn eoc-btn-primary eoc-btn-sm" data-tut-action="next">${idx === steps.length - 1 ? 'Done' : 'Next'}</button>
          </div>
        </div>
      `;
    };

    const onTutClick = (e) => {
      const btn = e.target.closest('[data-tut-action]');
      if (!btn) return;
      const act = btn.getAttribute('data-tut-action');
      if (act === 'skip') {
        stopTutorial();
        callbacks.onTutorialComplete();
      } else if (act === 'next') {
        idx++;
        drawStep();
      } else if (act === 'prev') {
        idx = Math.max(0, idx - 1);
        drawStep();
      }
    };

    const onTutKey = (e) => {
      if (e.key === 'Escape') {
        stopTutorial();
        callbacks.onTutorialComplete();
      }
    };

    elTutorialHost.addEventListener('click', onTutClick);
    window.addEventListener('keydown', onTutKey);
    activeTutorialCleanup = () => {
      elTutorialHost.removeEventListener('click', onTutClick);
      window.removeEventListener('keydown', onTutKey);
      root.querySelectorAll('.is-tut-highlight').forEach((n) => n.classList.remove('is-tut-highlight'));
      elTutorialHost.innerHTML = '';
    };
    drawStep();
  }

  function stopTutorial() {
    if (activeTutorialCleanup) {
      activeTutorialCleanup();
      activeTutorialCleanup = null;
    }
  }

  function flashKeyIndicator(keyName) {
    const el = root.querySelector(`[data-key="${keyName}"]`);
    if (!el) return;
    el.classList.add('is-pressed');
    if (keyHighlightTimer) window.clearTimeout(keyHighlightTimer);
    keyHighlightTimer = window.setTimeout(() => {
      root.querySelectorAll('.eoc-key-group.is-pressed').forEach((n) => n.classList.remove('is-pressed'));
    }, 180);
  }

  // Delegated click handler
  const onClick = (e) => {
    const dirBtn = e.target.closest('[data-dir]');
    if (dirBtn) {
      callbacks.onUiSound('uiClick');
      callbacks.onMoveInput(dirBtn.getAttribute('data-dir'));
      return;
    }

    const levelBtn = e.target.closest('[data-select-level]');
    if (levelBtn) {
      const idx = Number(levelBtn.getAttribute('data-select-level'));
      modalView = null;
      lastModalView = null;
      callbacks.onUiSound('uiClick');
      renderHud();
      renderOverlay();
      callbacks.onSelectLevel(idx);
      return;
    }

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    if (actionEl.classList.contains('eoc-backdrop') && e.target !== actionEl) return;

    const action = actionEl.getAttribute('data-action');
    callbacks.onUiSound('uiClick');

    switch (action) {
      case 'play':
        modalView = null;
        callbacks.onPlay();
        break;
      case 'open-levels':
        modalView = 'levelSelect';
        renderHud();
        renderOverlay();
        break;
      case 'open-instructions':
        modalView = 'instructions';
        renderHud();
        renderOverlay();
        break;
      case 'close-modal':
        modalView = null;
        renderHud();
        renderOverlay();
        break;
      case 'start-tutorial':
        modalView = null;
        renderHud();
        renderOverlay();
        if (state.screen === 'title') {
          callbacks.onPlay();
          window.setTimeout(startTutorial, 280);
        } else {
          startTutorial();
        }
        break;
      case 'mute':
        muted = !muted;
        updateMuteButton();
        if (state.screen === 'title') renderOverlay();
        callbacks.onMuteToggle(muted);
        break;
      case 'pause':
        callbacks.onPauseToggle(true);
        break;
      case 'resume':
        callbacks.onPauseToggle(false);
        break;
      case 'restart':
        modalView = null;
        callbacks.onRestartRoom();
        break;
      case 'rewind':
        flashKeyIndicator('rewind');
        callbacks.onRewind();
        break;
      case 'hint':
        flashKeyIndicator('hint');
        callbacks.onHint();
        break;
      case 'next-level':
      case 'victory-continue':
        callbacks.onNextLevel();
        break;
      case 'title':
        modalView = null;
        callbacks.onReturnToTitle();
        break;
      default:
        break;
    }
  };

  // Visual press feedback on the compact keycap strip
  const onKeyDown = (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'a' || k === 's' || k === 'd' || e.key.startsWith('Arrow')) flashKeyIndicator('move');
    else if (k === ' ') flashKeyIndicator('wait');
    else if (k === 'r') flashKeyIndicator('rewind');
    else if (k === 'backspace') flashKeyIndicator('restart');
    else if (k === 'h') flashKeyIndicator('hint');
    else if (k === 'escape') {
      if (modalView) {
        modalView = null;
        renderHud();
        renderOverlay();
      } else {
        flashKeyIndicator('pause');
      }
    }
  };

  root.addEventListener('click', onClick);
  window.addEventListener('keydown', onKeyDown);

  // Initial render
  renderHud();
  renderOverlay();

  return {
    updateState,
    setMuted(value) {
      muted = !!value;
      updateMuteButton();
      if (state.screen === 'title') renderOverlay();
    },
    openModal(name) {
      modalView = name === 'levelSelect' || name === 'instructions' ? name : null;
      renderHud();
      renderOverlay();
    },
    startTutorial,
    stopTutorial,
    flashKeyIndicator,
    destroy() {
      stopTutorial();
      if (keyHighlightTimer) window.clearTimeout(keyHighlightTimer);
      root.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown);
      autoAnimateControllers = [];
      root.innerHTML = '';
    },
  };
}
