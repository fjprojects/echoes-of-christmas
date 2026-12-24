import { ACTIONS } from './game/actions.js';
import { GameController, PHASES } from './game/gameController.js';

const { UP, DOWN, LEFT, RIGHT, WAIT } = ACTIONS;

const KEY_ACTIONS = new Map([
  ['ArrowUp', UP],
  ['w', UP],
  ['W', UP],
  ['ArrowDown', DOWN],
  ['s', DOWN],
  ['S', DOWN],
  ['ArrowLeft', LEFT],
  ['a', LEFT],
  ['A', LEFT],
  ['ArrowRight', RIGHT],
  ['d', RIGHT],
  ['D', RIGHT],
  [' ', WAIT],
  ['.', WAIT],
]);

const ACTION_GLYPHS = Object.freeze({
  [UP]: '↑',
  [DOWN]: '↓',
  [LEFT]: '←',
  [RIGHT]: '→',
  [WAIT]: '•',
});

const stageEl = document.getElementById('stage');
const panelsEl = document.getElementById('panels');
const statusEl = document.getElementById('status');

const controller = new GameController();

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function makeButton(label, command, { primary = false, disabled = false } = {}) {
  const node = el('button', primary ? 'primary' : '', label);
  node.type = 'button';
  node.dataset.command = command;
  node.disabled = disabled;
  return node;
}

function tileKey(x, y) {
  return `${x},${y}`;
}

function formatLog(log) {
  if (log.length === 0) return '—';
  return log.map((action) => ACTION_GLYPHS[action] ?? '?').join(' ');
}

function statusText() {
  const { phase, level } = controller;
  switch (phase) {
    case PHASES.TITLE:
      return 'Start when ready. Every move advances one turn.';
    case PHASES.PLAYING:
      return `${level.title} · tick ${controller.tick} · ${
        controller.echoCount === 1 ? '1 echo' : `${controller.echoCount} echoes`
      }`;
    case PHASES.SOLVED:
      return `${level.title} solved on tick ${controller.tick}.`;
    case PHASES.COMPLETE:
      return 'All three timelines aligned — the village is lit.';
    default:
      return '';
  }
}

function buildIntro() {
  const intro = el('section', 'intro');
  intro.append(el('p', 'kicker', 'A turn-based time-loop puzzle'));
  intro.append(el('h2', '', 'Outsmart the gate. Leave yourself behind.'));
  intro.append(
    el(
      'p',
      'note',
      'Each command advances exactly one turn, even when a move is blocked. Rewind with R and your finished attempt becomes an echo that repeats those commands in perfect sync. Hold plates, light the lantern, and open the way to the Christmas tree.',
    ),
  );
  return intro;
}

function buildGrid() {
  const { level, sim, world, tick } = controller;
  const grid = el('div', 'game-grid');
  grid.style.setProperty('--cols', String(level.cols));
  grid.style.setProperty('--rows', String(level.rows));
  grid.setAttribute('role', 'img');
  grid.setAttribute(
    'aria-label',
    `${level.title}: player at (${sim.positions[0].x}, ${sim.positions[0].y}), ${controller.echoCount} echoes.`,
  );

  const actorsByTile = new Map();
  sim.positions.forEach((position, actorIndex) => {
    const key = tileKey(position.x, position.y);
    if (!actorsByTile.has(key)) actorsByTile.set(key, []);
    actorsByTile.get(key).push(actorIndex);
  });

  for (let y = 0; y < level.rows; y += 1) {
    for (let x = 0; x < level.cols; x += 1) {
      const key = tileKey(x, y);
      const cell = el('div', 'cell');

      if (!level.walkable[y][x]) {
        cell.classList.add('wall');
      } else {
        const gateId = level.gateAt.get(key);
        const plateId = level.plateAt.get(key);
        const switchId = level.switchAt.get(key);
        const isGoal = x === level.goal.x && y === level.goal.y;

        if (gateId !== undefined) {
          const open = world.gates[gateId] === true;
          cell.classList.add('gate');
          if (open) cell.classList.add('open');
          cell.append(el('span', 'glyph', gateId));
          cell.title = `Gate ${gateId}: ${open ? 'open' : 'closed'}`;
        } else if (plateId !== undefined) {
          const active = world.plates[plateId] === true;
          cell.classList.add('plate');
          if (active) cell.classList.add('active');
          cell.append(el('span', 'glyph', plateId));
          cell.title = `Plate ${plateId}: ${active ? 'held' : 'free'}`;
        } else if (switchId !== undefined) {
          const latched = world.latches[switchId] === true;
          cell.classList.add('switch');
          if (latched) cell.classList.add('latched');
          cell.append(el('span', 'glyph', switchId));
          cell.title = `Lantern switch ${switchId}: ${latched ? 'lit' : 'unlit'}`;
        } else if (isGoal) {
          cell.classList.add('goal');
          cell.append(el('span', 'glyph', '★'));
          cell.title = 'Christmas tree';
        } else {
          cell.classList.add('floor');
          cell.append(el('span', 'glyph', '·'));
        }
      }

      const actors = actorsByTile.get(key);
      if (actors) {
        const actorsEl = el('span', 'actors');
        for (const actorIndex of actors) {
          const isPlayer = actorIndex === 0;
          const badge = el(
            'span',
            `badge ${isPlayer ? 'player' : 'echo'}`,
            isPlayer ? 'P' : String(actorIndex),
          );

          if (!isPlayer) {
            const log = controller.echoLogs[actorIndex - 1];
            const settled = Boolean(log) && log.length <= tick;
            if (settled) badge.classList.add('settled');
            badge.title = isPlayer
              ? 'Player'
              : `Echo ${actorIndex}${settled ? ' (settled on this tile)' : ''}`;
          }

          actorsEl.append(badge);
        }
        cell.append(actorsEl);
      }

      grid.append(cell);
    }
  }

  return grid;
}

function buildInfoCard() {
  const { level } = controller;
  const card = el('section', 'card');
  card.append(
    el(
      'p',
      'kicker',
      `Level ${level.number ?? controller.levelIndex + 1} of ${controller.totalLevels}`,
    ),
  );
  card.append(el('h2', '', level.title));
  card.append(el('p', 'note', level.objective));
  card.append(el('p', 'hint', `Hint: ${level.hint}`));
  return card;
}

function buildTimelineCard() {
  const card = el('section', 'card');
  card.append(el('h2', '', 'Timeline'));

  const current = el('p', 'log');
  current.append(
    el('span', 'label', 'Now: '),
    document.createTextNode(formatLog(controller.recording)),
  );
  card.append(current);

  const echoes = controller.echoLogs;
  if (echoes.length === 0) {
    card.append(
      el(
        'p',
        'note',
        'No echoes yet. Make a move, then rewind to leave one behind.',
      ),
    );
  } else {
    echoes.forEach((log, index) => {
      const actorIndex = index + 1;
      const position = controller.sim.positions[actorIndex];
      const settled = log.length <= controller.tick;
      const line = el('p', 'log');
      line.append(
        el(
          'span',
          'label',
          `Echo ${index + 1} · ${settled ? 'settled' : 'replaying'} at (${position.x},${position.y}): `,
        ),
        document.createTextNode(formatLog(log)),
      );
      card.append(line);
    });
  }

  return card;
}

function buildControlsCard() {
  const card = el('section', 'card');
  const actions = el('div', 'actions');

  switch (controller.phase) {
    case PHASES.TITLE:
      card.append(el('h2', '', 'Begin'));
      card.append(
        el(
          'p',
          'note',
          'Three hand-built levels. No timer. Rewind as often as you need.',
        ),
      );
      actions.append(makeButton('Start — Enter', 'start', { primary: true }));
      break;

    case PHASES.PLAYING:
      card.append(el('h2', '', 'Controls'));
      actions.append(
        makeButton('↶ Rewind — R', 'rewind', {
          disabled: controller.recording.length === 0,
        }),
      );
      actions.append(makeButton('• Wait — Space', 'wait'));
      card.append(actions);
      card.append(
        el(
          'p',
          'note',
          controller.recording.length === 0
            ? 'Make a move before rewinding.'
            : 'Rewinding saves this timeline as a new echo.',
        ),
      );
      return card;

    case PHASES.SOLVED: {
      const isFinal = controller.levelIndex === controller.totalLevels - 1;
      card.append(el('h2', '', 'Timeline aligned'));
      card.append(
        el(
          'p',
          'note',
          isFinal
            ? 'The final tree is lit. Finish the game to see the ending.'
            : 'The tree is lit. Your echoes can rest.',
        ),
      );
      actions.append(
        makeButton(isFinal ? 'Finish — Enter' : 'Next level — Enter', 'next', {
          primary: true,
        }),
      );
      break;
    }

    case PHASES.COMPLETE:
      card.append(el('h2', '', 'All echoes aligned'));
      card.append(
        el(
          'p',
          'note',
          'Every level is complete. Ready to begin again from the first timeline?',
        ),
      );
      actions.append(
        makeButton('Play again — Enter', 'start', { primary: true }),
      );
      break;

    default:
      break;
  }

  card.append(actions);
  return card;
}

function render() {
  statusEl.textContent = statusText();

  if (controller.phase === PHASES.TITLE) {
    stageEl.replaceChildren(buildIntro());
  } else {
    stageEl.replaceChildren(buildGrid());
  }

  panelsEl.replaceChildren(
    buildInfoCard(),
    buildTimelineCard(),
    buildControlsCard(),
  );
}

function runCommand(command) {
  switch (command) {
    case 'start':
      controller.startGame();
      break;
    case 'rewind':
      controller.resetTimeline();
      break;
    case 'wait':
      controller.handleAction(WAIT);
      break;
    case 'next':
      controller.nextLevel();
      break;
    default:
      return;
  }
  render();
}

function runAction(action) {
  if (controller.phase !== PHASES.PLAYING) return;
  controller.handleAction(action);
  render();
}

document.addEventListener('click', (event) => {
  const target =
    event.target instanceof Element
      ? event.target.closest('button[data-command]')
      : null;
  if (!target || target.disabled) return;
  runCommand(target.dataset.command);
});

window.addEventListener('keydown', (event) => {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey
  ) {
    return;
  }

  const { key } = event;

  switch (controller.phase) {
    case PHASES.TITLE:
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        runCommand('start');
      }
      return;

    case PHASES.SOLVED:
      if (key === 'Enter') {
        event.preventDefault();
        runCommand('next');
      }
      return;

    case PHASES.COMPLETE:
      if (key === 'Enter') {
        event.preventDefault();
        runCommand('start');
      }
      return;

    case PHASES.PLAYING: {
      if (key.toLowerCase() === 'r') {
        event.preventDefault();
        runCommand('rewind');
        return;
      }

      const action = KEY_ACTIONS.get(key);
      if (action) {
        event.preventDefault();
        runAction(action);
      }
      return;
    }

    default:
      return;
  }
});

render();
