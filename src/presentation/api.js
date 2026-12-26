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
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : 15000;
  const voiceTimeoutMs = Number(options.voiceTimeoutMs) > 0 ? Number(options.voiceTimeoutMs) : 30000;
  let sessionId = loadSessionId();

  function isConfigured() {
    // In a browser, an empty base URL means same-origin `/api/...` (Vite dev proxy
    // or a reverse proxy), which is the zero-config local setup.
    return Boolean(fetchImpl && (baseUrl || typeof window !== 'undefined'));
  }

  function apiUrl(path) {
    return `${baseUrl}${path}`;
  }

  async function request(path, { method = 'GET', body, signal } = {}) {
    if (!isConfigured()) return { ok: false, unconfigured: true, data: null };
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const onExternalAbort = () => {
      try { controller?.abort(); } catch { /* ignore */ }
    };
    if (signal && controller) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    try {
      const resp = await fetchImpl(apiUrl(path), {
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
      if (signal) signal.removeEventListener('abort', onExternalAbort);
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

  function getDialogueUrl() {
    return isConfigured() ? apiUrl('/api/santa/dialogue/') : '';
  }

  function getVoiceUrl() {
    return isConfigured() ? apiUrl('/api/santa/voice/') : '';
  }

  /**
   * Synthesize Santa's line with the server-side natural TTS provider.
   * Returns { ok, blob, provider, cached } or an honest failure message.
   * Never pretends audio succeeded when the provider failed.
   */
  async function synthesizeVoice({ text, mood = 'warm', clipKey = '', signal } = {}) {
    if (!isConfigured()) {
      return { ok: false, unconfigured: true, message: 'Voice service is not configured; subtitles are shown.' };
    }
    const line = String(text || '').trim();
    if (!line) return { ok: false, message: 'Nothing to speak.' };
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), voiceTimeoutMs) : null;
    const onExternalAbort = () => {
      try { controller?.abort(); } catch { /* ignore */ }
    };
    if (signal && controller) {
      if (signal.aborted) return { ok: false, aborted: true, message: 'Voice request cancelled.' };
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
    try {
      const resp = await fetchImpl(apiUrl('/api/santa/voice/'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: line.slice(0, 400), mood, clip_key: String(clipKey || '').slice(0, 128) }),
        signal: controller?.signal,
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => null);
        return {
          ok: false,
          status: resp.status,
          provider: data?.provider || 'unavailable',
          message: data?.message || 'Santa\'s natural voice is unavailable right now. Subtitles are shown instead.',
        };
      }
      const blob = await resp.blob();
      if (!blob || blob.size === 0) {
        return { ok: false, provider: 'unavailable', message: 'The voice service returned empty audio. Subtitles are shown instead.' };
      }
      return {
        ok: true,
        blob,
        provider: resp.headers?.get?.('X-Santa-TTS-Provider') || 'server-tts',
        cached: resp.headers?.get?.('X-Santa-TTS-Cached') === '1',
      };
    } catch (err) {
      if (signal?.aborted || err?.name === 'AbortError') {
        return { ok: false, aborted: true, message: 'Voice request cancelled.' };
      }
      return { ok: false, networkError: true, message: 'Could not reach Santa\'s voice service. Subtitles are shown instead.' };
    } finally {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    isConfigured,
    getBaseUrl: () => baseUrl,
    getSessionId: () => sessionId,
    ensureSession,
    askSanta,
    requestHint,
    syncProgress,
    healthCheck,
    getDialogueUrl,
    getVoiceUrl,
    synthesizeVoice,
  };
}
