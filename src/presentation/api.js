/**
 * Echoes of Christmas — Optional Django Backend Client
 *
 * Connects the Vite frontend to the Django REST backend when `VITE_API_BASE_URL`
 * is configured. Never stores API keys in browser code and fails gracefully so
 * the game remains 100% playable offline with prewritten Santa dialogue.
 */

const SESSION_KEY = 'echoes-of-christmas-backend-session';

function finiteInt(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

/**
 * Build the read-only progress object accepted by the Django ProgressSnapshot
 * schema. It only reads the UI snapshot and never changes game state.
 */
export function buildProgressPayload(state = {}, now = Date.now()) {
  const platesActive = {};
  for (const plate of Array.isArray(state.plates) ? state.plates : []) {
    platesActive[String(plate.id)] = Boolean(plate.active);
  }
  const switchesLatched = {};
  for (const sw of Array.isArray(state.switches) ? state.switches : []) {
    switchesLatched[String(sw.id)] = Boolean(sw.latched);
  }
  const gatesOpen = {};
  for (const gate of Array.isArray(state.gates) ? state.gates : []) {
    gatesOpen[String(gate.id)] = Boolean(gate.open);
  }
  const echoes = Array.isArray(state.echoes) ? state.echoes : [];
  const recentMoves = (Array.isArray(state.recentMoves) ? state.recentMoves : [])
    .map((move) => String(move))
    .slice(-20);
  const recentMistakes = (Array.isArray(state.recentMistakes) ? state.recentMistakes : [])
    .map((mistake) => String(mistake))
    .slice(-10);
  const startedAt = finiteInt(state.levelStartedAt, 0);
  const elapsedSeconds = startedAt > 0
    ? Math.max(0, Math.min(86400, Math.floor((finiteInt(now, Date.now()) - startedAt) / 1000)))
    : 0;
  const player = state.player;
  const hasPlayerPosition = player
    && Number.isFinite(Number(player.x))
    && Number.isFinite(Number(player.y));

  return {
    turn: Math.max(0, finiteInt(state.turn, 0)),
    echo_count: echoes.length,
    melody_progress: Math.max(0, finiteInt(state.melodyProgress, 0)),
    attempts: Math.max(1, finiteInt(state.attempts, echoes.length + 1)),
    rewinds: Math.max(0, finiteInt(state.rewinds, 0)),
    mistakes: Math.max(0, finiteInt(state.mistakes, 0)),
    time_spent_seconds: elapsedSeconds,
    gates_open: gatesOpen,
    plates_active: platesActive,
    switches_latched: switchesLatched,
    player_position: hasPlayerPosition
      ? { x: Math.trunc(Number(player.x)), y: Math.trunc(Number(player.y)) }
      : null,
    recent_moves: recentMoves,
    recent_mistakes: recentMistakes,
  };
}

/**
 * Turn a backend ask response into a chat message. Only a real backend reply
 * keeps its provider name (for example "groq"). Errors fall back to local
 * hint text and are clearly marked as a local fallback.
 */
export function interpretSantaResponse(response, fallbackText) {
  const data = response && response.data;
  const text = data && typeof data.text === 'string' ? data.text.trim() : '';
  if (response && response.ok && text) {
    return {
      ok: true,
      text,
      provider: typeof data.provider === 'string' && data.provider.trim()
        ? data.provider.trim()
        : 'unknown',
      mood: typeof data.mood === 'string' ? data.mood : '',
      fallbackNotice: '',
    };
  }

  let fallbackNotice = 'Showing a local hint instead.';
  if (!response || response.unconfigured) {
    fallbackNotice = 'Santa’s AI server is not configured. Showing a local hint instead.';
  } else if (response.networkError) {
    fallbackNotice = 'Santa’s AI server could not be reached. Showing a local hint instead.';
  } else if (response.status) {
    fallbackNotice = `Santa’s AI server returned an error (${response.status}). Showing a local hint instead.`;
  }

  return {
    ok: false,
    text: String(fallbackText || ''),
    provider: 'local-fallback',
    mood: '',
    fallbackNotice,
  };
}

export function resolveApiBaseUrl(explicit) {
  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim().replace(/\/+$/, '');
  }
  try {
    const viteEnv = typeof import.meta !== 'undefined' ? import.meta.env : undefined;
    const raw = viteEnv?.VITE_API_BASE_URL;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim().replace(/\/+$/, '');
    }
  } catch { /* ignore */ }
  return '';
}

function loadSessionId() {
  try {
    return typeof window !== 'undefined' ? (window.localStorage?.getItem(SESSION_KEY) || '') : '';
  } catch {
    return '';
  }
}

function saveSessionId(id) {
  try {
    if (typeof window !== 'undefined' && id) {
      window.localStorage?.setItem(SESSION_KEY, id);
    }
  } catch { /* ignore */ }
}

export function createBackendClient(options = {}) {
  const baseUrl = resolveApiBaseUrl(options.baseUrl);
  const fetchImpl = options.fetch || (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
  // The server LLM timeout is 8 seconds. Leave room for session lookup and
  // slow Groq replies so the browser does not abort a valid answer early.
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 20000;
  let sessionId = loadSessionId();

  function isConfigured() {
    return Boolean(baseUrl && fetchImpl);
  }

  async function request(path, { method = 'GET', body } = {}) {
    if (!isConfigured()) return { ok: false, unconfigured: true, data: null };
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const resp = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller?.signal,
      });
      const data = await resp.json().catch(() => null);
      return { ok: resp.ok, status: resp.status, data };
    } catch {
      return { ok: false, networkError: true, data: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function ensureSession(guidanceMode = 'normal') {
    if (!isConfigured()) return '';
    if (sessionId) return sessionId;
    const res = await request('/api/sessions/', {
      method: 'POST',
      body: { guidance_mode: guidanceMode },
    });
    if (res.ok && res.data?.id) {
      sessionId = String(res.data.id);
      saveSessionId(sessionId);
      return sessionId;
    }
    return '';
  }

  async function askSanta({ levelId, question, guidanceMode = 'normal', progress = {} }) {
    if (!isConfigured()) return { ok: false, unconfigured: true, data: null };
    const sid = await ensureSession(guidanceMode);
    return request('/api/santa/ask/', {
      method: 'POST',
      body: {
        session_id: sid || null,
        level_id: levelId || 'first-echo',
        question: String(question || '').trim(),
        guidance_mode: guidanceMode,
        progress,
      },
    });
  }

  async function requestHint({ levelId, guidanceMode = 'normal', progress = {} }) {
    if (!isConfigured()) return { ok: false, unconfigured: true, data: null };
    const sid = await ensureSession(guidanceMode);
    return request('/api/santa/hint/', {
      method: 'POST',
      body: {
        session_id: sid || null,
        level_id: levelId || 'first-echo',
        guidance_mode: guidanceMode,
        progress,
      },
    });
  }

  async function syncProgress(payload) {
    if (!isConfigured()) return { ok: false, unconfigured: true };
    const sid = await ensureSession();
    if (!sid) return { ok: false };
    return request(`/api/sessions/${sid}/progress/`, {
      method: 'PUT',
      body: payload,
    });
  }

  async function healthCheck() {
    return request('/api/health/');
  }

  return {
    isConfigured,
    getSessionId: () => sessionId,
    ensureSession,
    askSanta,
    requestHint,
    syncProgress,
    healthCheck,
  };
}
