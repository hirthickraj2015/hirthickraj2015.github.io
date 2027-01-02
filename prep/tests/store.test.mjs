// The sync layer against an in-memory GitHub.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const data = new Map();
let failWrite = null;
globalThis.localStorage = {
  get length() { return data.size; },
  key: (i) => [...data.keys()][i] ?? null,
  getItem: (k) => (data.has(k) ? data.get(k) : null),
  setItem: (k, v) => { if (failWrite === k || failWrite === 'all') throw new Error('quota'); data.set(k, String(v)); },
  removeItem: (k) => data.delete(k),
};
globalThis.location = { hostname: 'app.test', origin: 'https://app.test' };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

let onGet = () => ({ status: 200, body: [] });
let onPut = () => 200;
let puts = 0;
globalThis.fetch = async (url, { method }) => {
  const reply = (status, body) => ({ ok: status < 300, status, headers: new Map(), json: async () => body });
  if (method === 'GET') {
    const out = onGet(url);
    return reply(out.status ?? 200, out.body ?? []);
  }
  puts += 1;
  return reply(onPut(), {});
};

const { store } = await import('../store.js');
const pending = () => store.pending;

beforeEach(() => {
  store.disconnect();
  data.clear();
  data.set('prep.token', '"t"');
  failWrite = null;
  onGet = () => ({ status: 200, body: [] });
  onPut = () => 200;
  puts = 0;
});

test('F7: a token without write access says so and keeps the event', async () => {
  onPut = () => 403;
  store.add('note', { text: 'a' });
  await store.push();
  assert.equal(store.status, 'readonly');
  assert.equal(pending(), 1);
});

test('F7: a server error is retried without anyone asking', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  onPut = () => (puts === 1 ? 500 : 200);
  store.add('note', { text: 'a' });
  await store.push();
  assert.equal(store.status, 'error');
  t.mock.timers.tick(2000);
  await store.push();
  assert.equal(pending(), 0);
  assert.equal(puts, 2);
});

test('F15: an event is never stored without its upload note', () => {
  failWrite = 'all';
  assert.throws(() => store.add('note', { text: 'a' }), /storage/);
  assert.equal(pending(), 0);
  for (const key of ['prep.unsynced', 'prep.events.own']) {
    failWrite = key;
    const before = pending();
    store.add('note', { text: key });
    assert.equal(pending(), before + 1);
    assert.ok(store.events().some((e) => e.text === key), 'kept under its own key');
  }
});

test('F16: a save that finishes after Disconnect writes nothing back', async () => {
  onPut = () => { store.disconnect(); return 200; };
  store.add('note', { text: 'a' });
  await store.push();
  assert.equal(data.get('prep.events.own'), undefined);
  assert.equal(data.get('prep.unsynced'), undefined);
  assert.equal(data.get('prep.token'), undefined);
});

test('the course and profile are parsed once, and replaced as soon as the stored text changes', () => {
  for (const [key, read] of [['prep.content', () => store.content], ['prep.profile', () => store.profile]]) {
    assert.equal(read(), null);
    data.set(key, '{"version":1}');
    const first = read();
    assert.deepEqual(first, { version: 1 });
    assert.equal(read(), first, 'same text, same object');
    data.set(key, '{"version":2}');
    assert.deepEqual(read(), { version: 2 });
    data.delete(key);
    assert.equal(read(), null);
  }
  data.set('prep.content', '{"version":3}');
  assert.ok(store.content);
  store.disconnect();
  assert.equal(store.content, null);
});

test('N6: a failed initial pull during connect keeps neither token nor content', async () => {
  store.disconnect();
  data.clear();
  onGet = (url) => {
    if (url.includes('/contents/content.json')) return { status: 200, body: { version: 2 } };
    if (url.includes('/contents/events')) return { status: 503, body: {} };
    return { status: 200, body: { pitch30: 'hi' } };
  };
  await assert.rejects(() => store.connect('github_pat_fresh'), { status: 503 });
  assert.equal(store.connected, false);
  assert.equal(store.content, null);
  assert.equal(data.get('prep.token'), undefined);
  assert.equal(data.get('prep.content'), undefined);
  assert.equal(data.get('prep.profile'), undefined);
  assert.equal(data.get('prep.events.remote'), undefined);

  onGet = (url) => {
    if (url.includes('/contents/content.json')) return { status: 200, body: { version: 2 } };
    if (url.includes('/contents/profile.json')) return { status: 200, body: { pitch30: 'ok' } };
    if (url.includes('/contents/events/d1.json')) return { status: 200, body: [{ id: 'e1', ts: '2026-12-28T09:00:00Z', day: '2026-12-28', type: 'note', text: 'x' }] };
    return { status: 200, body: [{ name: 'd1.json', sha: 's1' }] };
  };
  await store.connect('github_pat_fresh');
  assert.equal(store.connected, true);
  assert.deepEqual(store.content, { version: 2 });
  assert.deepEqual(store.profile, { pitch30: 'ok' });
  assert.equal(store.events().length, 1);
});

test('N11: disconnect clears prep.seen and empty prep.unsynced while keeping real unsynced events', async () => {
  data.set('prep.seen', '{"boss1":{"face":2}}');
  data.set('prep.draft.step1', '"wip"');
  store.add('note', { text: 'synced' });
  await store.push();
  assert.equal(pending(), 0);
  data.set('prep.unsynced', '[]');
  store.disconnect();
  for (const key of ['prep.token', 'prep.content', 'prep.profile', 'prep.events.remote', 'prep.events.own', 'prep.unsynced', 'prep.seen', 'prep.draft.step1']) {
    assert.equal(data.get(key), undefined, `${key} should be removed on clean disconnect`);
  }

  data.set('prep.token', '"t"');
  data.set('prep.seen', '{"boss1":{"face":3}}');
  onPut = () => 503;
  store.add('note', { text: 'offline' });
  await store.push();
  assert.equal(pending(), 1);
  store.disconnect();
  assert.equal(data.get('prep.seen'), undefined, 'prep.seen cleared even when unsynced events remain');
  assert.equal(pending(), 1, 'unsynced upload note preserved');
  assert.ok(data.get('prep.events.own'), 'unsynced events preserved');
});

/** navigator.locks in small: one holder at a time, the rest wait their turn. */
function fakeLocks() {
  const line = new Map();
  return { request(name, work) {
    const turn = (line.get(name) || Promise.resolve()).then(() => work());
    line.set(name, turn.catch(() => {}));
    return turn;
  } };
}

test('two tabs adding at the same moment both keep their event, and both are uploaded', async () => {
  const other = (await import('../store.js?tab=2')).store;
  navigator.locks = fakeLocks();
  const real = localStorage.getItem;
  let texts = [];
  try {
    for (const key of ['prep.unsynced', 'prep.events.own']) {
      // The other tab writes in the gap between this tab reading a shared key and writing it back.
      let cut = false;
      localStorage.getItem = (k) => {
        const value = real(k);
        if (k === key && !cut) { cut = true; other.add('note', { text: `other ${key}` }); }
        return value;
      };
      store.add('note', { text: `this ${key}` });
      await navigator.locks.request('prep-store', () => {});
      await navigator.locks.request('prep-store', () => {});
      texts.push(`other ${key}`, `this ${key}`);
      assert.ok(cut);
    }
    localStorage.getItem = real;
    assert.deepEqual(store.events().map((e) => e.text).sort(), [...texts].sort());
    assert.equal(pending(), 4);
    assert.deepEqual(JSON.parse(data.get('prep.unsynced')).length, 4);
    let sent = null;
    const plain = globalThis.fetch;
    globalThis.fetch = async (url, o) => { if (o.method === 'PUT') sent = JSON.parse(atob(JSON.parse(o.body).content)); return plain(url, o); };
    // One more arrives while the upload is on its way: it must still be waiting afterwards.
    onPut = () => { if (puts === 1) other.add('note', { text: 'late' }); return 200; };
    await store.push();
    globalThis.fetch = plain;
    assert.deepEqual(sent.map((e) => e.text).sort(), [...texts].sort());
    assert.deepEqual([pending(), store.events().length], [1, 5]);
  } finally {
    localStorage.getItem = real;
    store.disconnect(); other.disconnect();
    delete navigator.locks;
  }
});

test('damaged stored events are left out, never a crash', () => {
  store.add('note', { text: 'mine' });
  for (const bad of ['{"a.json":{}}', '{"a.json":null}', '{"a.json":{"events":"x"}}', '[]', 'null', '{bad']) {
    data.set('prep.events.remote', bad);
    assert.deepEqual(store.events().map((e) => e.text), ['mine'], bad);
  }
  data.set('prep.events.own', '{}'); data.set('prep.unsynced', '{}');
  assert.deepEqual(store.events(), []);
  assert.equal(pending(), 0);
});
