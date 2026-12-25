/**
 * Echoes of Christmas — Optional Django Backend Client
 *
 * Connects the Vite frontend to the Django REST backend when `VITE_API_BASE_URL`
 * is configured. Never stores API keys in browser code and fails gracefully so
 * the game remains 100% playable offline with prewritten Santa dialogue.
 */

const SESSION_KEY = 'echoes-of-christmas-backend-session';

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
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 6000;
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
