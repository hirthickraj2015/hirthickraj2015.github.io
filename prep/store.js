// Local-first event log, synced to a private GitHub repository through the Contents API.
import { dayOf, mergeEvents } from './engine.js';

const REPO = 'hirthickraj2015/prep-data';
const BRANCH = 'main';
const K = {
  token: 'prep.token', device: 'prep.device', own: 'prep.events.own', unsynced: 'prep.unsynced',
  fresh: 'prep.events.new.', remote: 'prep.events.remote', content: 'prep.content', profile: 'prep.profile',
};

export const local = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  del(key) { localStorage.removeItem(key); },
  keys() {
    if (typeof localStorage.length === 'number') {
      return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter(Boolean);
    }
    return Object.keys(localStorage);
  },
};

// The course is large and read on every screen, so it is parsed once per stored text. Keying on the
// text itself means a new download, another tab or a disconnect shows up on the very next read.
const parsed = new Map();
function cached(key) {
  const raw = localStorage.getItem(key);
  let hit = parsed.get(key);
  if (!hit || hit.raw !== raw) parsed.set(key, hit = { raw, value: local.get(key) });
  return hit.value;
}

// ---------- two tabs ----------
// A new event gets a key of its own, so two tabs can never overwrite each other. Folding those keys into the
// long list rewrites shared keys, and so does everything else that does: always inside one lock.
const list = (key) => { const v = local.get(key, []); return Array.isArray(v) ? v : []; };
const freshKeys = () => local.keys().filter((k) => k.startsWith(K.fresh));
const fresh = () => freshKeys().map((k) => local.get(k)).filter((e) => e?.id);
const ownEvents = () => mergeEvents(list(K.own), fresh());
const waitingIds = () => [...new Set([...list(K.unsynced), ...fresh().map((e) => e.id)])];
/** Runs `work` at once where there are no locks; `work` itself never waits. */
const locked = (work) => (navigator.locks ? navigator.locks.request('prep-store', work) : work());

/** Call inside the lock. If the device is full, the events simply stay under their own keys. */
function fold() {
  const keys = freshKeys();
  if (!keys.length) return;
  if (!local.set(K.unsynced, waitingIds()) || !local.set(K.own, ownEvents())) return;
  const saved = new Set(list(K.own).map((e) => e.id));
  for (const key of keys) if (saved.has(key.slice(K.fresh.length))) local.del(key);
}

const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname);
function apiBase() {
  // Test override, honoured on localhost only and only for this origin.
  const override = isLocalHost && localStorage.getItem('prep.apiBase');
  return override ? new URL(override, location.origin).href.replace(/\/$/, '') : 'https://api.github.com';
}

export class ApiError extends Error {
  constructor(status) { super(`GitHub answered ${status}`); this.status = status; }
}

async function api(path, { token = local.get(K.token), method = 'GET', raw = false, body } = {}) {
  const res = await fetch(`${apiBase()}/repos/${REPO}/contents/${path}${method === 'GET' ? `?ref=${BRANCH}` : ''}`, {
    method,
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: {
      Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) {
    const error = new ApiError(res.status);
    error.limited = res.headers?.get('x-ratelimit-remaining') === '0';
    throw error;
  }
  return res.json();
}

const optional = async (promise, fallback) => {
  try { return await promise; } catch (e) { if (e.status === 404) return fallback; throw e; }
};

async function pullAll(token) {
  const [content, profile, listing] = await Promise.all([
    api('content.json', { token, raw: true }),
    optional(api('profile.json', { token, raw: true }), null),
    optional(api('events', { token }), []),
  ]);
  const cache = local.get(K.remote, {});
  const next = {};
  await Promise.all(listing.filter((f) => f.name.endsWith('.json')).map(async (f) => {
    next[f.name] = cache?.[f.name]?.sha === f.sha && Array.isArray(cache[f.name].events) ? cache[f.name]
      : { sha: f.sha, events: await api(`events/${encodeURIComponent(f.name)}`, { token, raw: true }) };
  }));
  return { content, profile, next };
}

function encode(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

let status = waitingIds().length ? 'offline' : 'saved';
let listener = () => {};
let timer = null;
let inFlight = null;
let generation = 0; // bumped on disconnect, so a save already under way writes nothing
const FIRST_RETRY = 2000;
let retryIn = FIRST_RETRY;

function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => store.push(), ms);
}

function setStatus(next) {
  status = next;
  listener({ type: 'status', status });
}

function deviceId() {
  let id = local.get(K.device);
  if (!id) { id = `d-${crypto.randomUUID().slice(0, 8)}`; local.set(K.device, id); }
  return id;
}

export const store = {
  onChange(fn) { listener = fn; },
  get status() { return status; },
  get connected() { return !!local.get(K.token); },
  get content() { return cached(K.content); },
  get profile() { return cached(K.profile); },
  get pending() { return waitingIds().length; },

  events() {
    return mergeEvents(Object.values(local.get(K.remote) || {}).flatMap((f) => (Array.isArray(f?.events) ? f.events : [])), ownEvents());
  },

  /** Saved on the device first; pushed a few seconds later. */
  add(type, fields = {}) {
    const now = new Date();
    const event = { ...fields, id: crypto.randomUUID(), ts: now.toISOString(), day: dayOf(now), type };
    // One write under a key nobody else uses: it is stored, and its key says it still has to be uploaded.
    if (!local.set(K.fresh + event.id, event)) throw new Error('This device is out of storage space.');
    locked(fold);
    if (status !== 'auth' && status !== 'readonly') setStatus(navigator.onLine ? 'saving' : 'offline');
    schedule(4000);
    return event;
  },

  async connect(token) {
    const mine = generation;
    const { content, profile, next } = await pullAll(token);
    if (mine !== generation) return;
    local.set(K.token, token);
    local.set(K.content, content);
    local.set(K.profile, profile);
    local.set(K.remote, next);
    setStatus(store.pending ? 'saving' : 'saved');
    listener({ type: 'data' });
    await store.push();
  },

  async pull() {
    if (!store.connected) return;
    const mine = generation;
    try {
      const { content, profile, next } = await pullAll(local.get(K.token));
      if (!store.connected || mine !== generation) return; // disconnected while we were loading
      local.set(K.content, content);
      local.set(K.profile, profile);
      local.set(K.remote, next);
      if (!store.pending) setStatus('saved');
      listener({ type: 'data' });
    } catch (e) {
      if (mine === generation) fail(e);
      throw e;
    }
  },

  push() {
    if (inFlight) return inFlight;
    const mine = generation;
    const run = () => pushOwn().catch((e) => {
      if (mine !== generation) return;
      fail(e);
      // A refused token needs a person. Anything else is tried again, waiting longer each time.
      if (status === 'auth' || status === 'readonly') return;
      schedule(retryIn);
      retryIn = Math.min(retryIn * 3, 5 * 60000);
    });
    inFlight = (navigator.locks ? navigator.locks.request('prep-push', run) : run())
      .finally(() => { inFlight = null; });
    return inFlight;
  },

  /** Removes the token and every personal cache. Unsynced events stay so nothing is lost. */
  disconnect() {
    generation += 1;
    clearTimeout(timer);
    for (const key of [K.token, K.content, K.profile, K.remote, 'prep.timer', 'prep.seen']) local.del(key);
    const clear = () => { if (!store.connected && !store.pending) { local.del(K.own); local.del(K.unsynced); } };
    clear();
    if (navigator.locks) locked(clear); // another tab may have been writing just then
    local.keys().filter((k) => k.startsWith('prep.draft.')).forEach((k) => local.del(k));
    parsed.clear();
    status = 'saved';
  },
};

function fail(e) {
  if (e.status === 401) setStatus('auth');
  else if (!navigator.onLine || e instanceof TypeError) setStatus('offline');
  else setStatus('error');
}

async function pushOwn() {
  await locked(fold);
  if (!store.connected || !store.pending) return;
  if (!navigator.onLine) { setStatus('offline'); return; }
  setStatus('saving');
  const mine = generation;
  const gone = () => mine !== generation;
  const path = `events/${deviceId()}.json`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    // Ask the folder first, so a device's first push does not log a 404.
    const listing = await optional(api('events'), []);
    if (gone()) return;
    const meta = listing.some((f) => f.path === path) ? await api(path) : null;
    let remote = [];
    if (meta) {
      // Files over 1 MB come back without content.
      remote = meta.encoding === 'base64' && meta.content ? JSON.parse(decode(meta.content)) : await api(path, { raw: true });
    }
    if (gone()) return;
    const all = mergeEvents(Array.isArray(remote) ? remote : [], ownEvents());
    try {
      await api(path, { method: 'PUT', body: {
        message: 'events', branch: BRANCH, content: encode(JSON.stringify(all)), sha: meta?.sha,
      } });
    } catch (e) {
      if (e.status === 409 || e.status === 422) continue;
      // 403 or 404 on writing means a token without write access (unless it is only a rate limit).
      if ((e.status === 403 && !e.limited) || e.status === 404) { if (!gone()) setStatus('readonly'); return; }
      throw e;
    }
    const sent = new Set(all.map((x) => x.id));
    if (gone()) {
      // Disconnected meanwhile. The upload landed, so only clear what was waiting for it.
      await locked(() => {
        if (store.connected || !waitingIds().every((id) => sent.has(id))) return;
        for (const key of [K.own, K.unsynced, ...freshKeys()]) local.del(key);
      });
      return;
    }
    await locked(() => {
      if (gone()) return;
      const kept = local.set(K.own, mergeEvents(all, ownEvents()));
      const left = list(K.unsynced).filter((id) => !sent.has(id));
      if (left.length) local.set(K.unsynced, left); else local.del(K.unsynced);
      if (kept) for (const key of freshKeys()) if (sent.has(key.slice(K.fresh.length))) local.del(key);
    });
    if (gone()) return;
    retryIn = FIRST_RETRY;
    if (store.pending) { schedule(4000); setStatus('saving'); } else setStatus('saved');
    return;
  }
  throw new ApiError(409);
}
