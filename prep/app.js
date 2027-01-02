import { allSteps, bosses, currentBoss, dayOf, derive, designMission, nextDsa, openMissions, paperMissions, planDay, progress, quests, stepMissions, usualMinutes } from './engine.js';
import { fitTimer, restTimer, soundTimer } from './logic.js';
import { A } from './art.js';
import { btn, h } from './dom.js';
import { local, store } from './store.js';
import { doneView, resetTodayUi, todayView } from './today.js';
import { cardsView } from './recall.js';
import { bossView, elapsed, focusView, hitView, proveView, stageView } from './play.js';
import { designView, drillView, questView, storyView } from './work.js';
import { artNum, bossName, wear } from './look.js';
import { albumView, connectView, interviewView, resetPagesUi, settingsView, syncLabel } from './pages.js';
import { pictureView, roadmapView, skillView, skillsView } from './roadmap.js';

const root = document.getElementById('app');
const PAGES = { today: todayView, roadmap: roadmapView, skills: skillsView, interview: interviewView, settings: settingsView };
const SHEETS = { focus: focusView, prove: (a, v) => proveView(a, v.mission), cards: cardsView, drill: drillView,
  story: storyView, boss: bossView, quest: questView, design: (a, v) => designView(a, v.mission), hit: hitView,
  stage: stageView, done: doneView, album: albumView, skill: skillView, picture: pictureView };
/** Old addresses still work. */
const pageOf = (hash) => { const name = hash.replace('#', '').replace('journey', 'roadmap'); return PAGES[name] ? name : 'today'; };

let page = 'today';
let sheet = null;
let extra = false;
let interval = null;
let memo = {};
let offlineOk = false;
let reconnecting = false;
let lastPull = 0;
let popping = 0;

const app = {
  get today() { return dayOf(new Date()); },
  get content() { return store.content; },
  get profile() { return store.profile; },
  events: () => (memo.events ||= store.events()),
  plan() {
    if (!memo.plan) {
      const args = { events: app.events(), content: app.content, profile: app.profile, today: app.today };
      memo.plan = planDay(args);
      if (extra && memo.plan.done) memo.plan = planDay({ ...args, extra: true });
    }
    return memo.plan;
  },
  /** The one place every number on a screen comes from. */
  progress: () => (memo.progress ||= progress(app.content, app.plan().state, app.today, app.plan())),
  usualMinutes: () => usualMinutes(app.content, app.plan().state, app.today),
  bosses: () => (memo.bosses ||= bosses(app.content, app.plan().state, app.today)),
  boss: () => currentBoss(app.bosses()),
  card: (id) => app.plan().state.cards.get(id) || app.content.cards?.find((c) => c.id === id),
  titles() {
    const map = new Map();
    for (const s of allSteps(app.content)) {
      map.set(s.id, s.title);
      for (const m of stepMissions(s)) map.set(m.id, s.title);
    }
    for (const s of app.content.retired || []) map.set(s.id, s.title);
    for (const p of app.content.dsa || []) map.set(p.id, p.title);
    for (const p of app.content.papers || []) for (const ref of [p.id, ...paperMissions(p).map((m) => m.id)]) map.set(ref, p.title);
    for (const t of app.content.designTopics || []) map.set(`design:${t.id}`, designMission(t).stepTitle);
    for (const w of app.content.weeks) if (w.quest) for (const ref of [w.quest.id, `quest:${w.quest.id}`]) map.set(ref, w.quest.title);
    return (ref) => map.get(ref);
  },
  add(type, fields) {
    try { store.add(type, fields); } catch (e) { notify(e.message); throw e; }
    memo = {};
  },

  // ---------- timer ----------
  timer() {
    const t = savedTimerOf();
    if (!t) return null;
    const state = app.plan().state;
    const m = t.mission;
    const finished = m.kind === 'dsa' ? (state.dsa.get(m.id) || []).length > (t.tries || 0)
      : m.kind === 'design' ? (state.designDays.get(m.id) === app.today && !t.again)
      : state.blocksDone.has(m.id) || state.stepDone.has(m.stepId);
    if (finished) { local.del('prep.timer'); return null; }
    return t;
  },
  /** The open block as today has room for it: on a short day, only the part that fits. Running time is counted first. */
  held() { const t = app.timer(); return t && fitTimer({ ...t, spent: worked(t), since: null }, app.plan()); },
  start(mission) {
    if (mission.kind === 'cards') return app.open({ name: 'cards', refs: mission.refs, index: 0 });
    if (mission.kind === 'drill') return app.open({ name: 'drill', ref: mission.id, single: true, seen: new Set() });
    if (mission.kind === 'boss') return app.open({ name: 'boss' });
    if (mission.kind === 'quest') return app.open({ name: 'quest', questId: mission.questId });
    if (mission.kind === 'prove') return app.open({ name: 'prove', mission });
    const cur = savedTimerOf();
    if (cur?.mission.id !== mission.id) {
      local.set('prep.timer', { mission, from: sheet?.from || page, minimized: false, spent: 0, since: Date.now(), day: app.today, again: app.plan().state.designDays.get(mission.id) === app.today, tries: app.plan().state.dsa.get(mission.id)?.length || 0 });
    } else if (cur.minimized) {
      local.set('prep.timer', { ...(app.held() || cur), minimized: false, since: Date.now(), day: app.today });
    }
    return app.open({ name: 'focus' });
  },
  startDsa(p) {
    const state = derive(app.events(), app.content, app.today);
    const mission = nextDsa({ ...app.content, dsa: [{ ...p, core: true, week: 0 }] },
      { ...state, today: [], dsa: new Map(), skipped: new Set() }, app.today, 99);
    app.start(mission);
  },
  toggle(button) {
    const t = app.timer();
    if (!t) return app.close();
    local.set('prep.timer', t.since ? { ...t, spent: elapsed(t), since: null } : { ...t, since: Date.now(), day: app.today });
    button.textContent = t.since ? 'Carry on' : 'Pause'; // no redraw: focus and typed text stay put
  },
  smaller() {
    const t = app.timer();
    if (!t) return app.close();
    const clean = t.mission.stepTitle || String(t.mission.title || '').replace(/^10 minutes of |^[^:]+:\s*/, '');
    local.set('prep.timer', { ...t, mission: { ...t.mission, minutes: Math.min(10, t.mission.minutes), small: true, title: `10 minutes of ${clean}` }, earlier: (t.earlier || 0) + Math.round(worked(t) / 60000), spent: 0, since: Date.now() });
    app.render(true);
  },
  swap(mission) {
    app.add('skip', { ref: mission.id, reason: 'swap' });
    local.del('prep.timer');
    app.close();
  },

  // ---------- finishing ----------
  /** `line` is the one line a try or a checkpoint asks for; `lineSkipped` when it was left for later. */
  finishBlock({ line = '', lineSkipped = false } = {}) {
    const t = app.timer();
    if (!t) return app.close(); // finished in another tab
    const { mission } = t;
    local.del('prep.timer');
    const before = app.boss();
    // The 10 minute version counts the time really spent and leaves the rest of the block open.
    const minutes = mission.small ? Math.max(1, Math.min(mission.minutes, Math.round(elapsed(t) / 60000))) + (t.earlier || 0) : mission.minutes;
    app.add('block_done', { ref: mission.id, minutes, kind: mission.kind, ...(line && { line }), ...(lineSkipped && { lineSkipped }) });
    const step = mission.stepId && allSteps(app.content).find((s) => s.id === mission.stepId);
    const left = step ? openMissions(step, app.plan().state) : [];
    app.hit({ before, mission, minutes, label: mission.small ? 'Good start.' : 'Block done.',
      next: left.length === 1 && left[0].kind === 'prove' ? { ...left[0], week: step.week, why: step.why } : null });
  },
  finishDsa(result, minutes) {
    const t = app.timer();
    if (!t) return app.close();
    const { mission } = t;
    local.del('prep.timer');
    const before = app.boss();
    app.add('dsa', { ref: mission.id, result, minutes });
    app.hit({ before, mission, minutes: mission.minutes, label: result === 'failed' ? 'Logged. It comes back in a few days.' : 'Problem solved.' });
  },
  /** Words to find again: "Next time, start with..." */
  nextTime(mission, text) { app.add('setting', { key: 'next', value: { text, stepId: mission.stepId || null, day: app.today } }); },
  /** `card`: the learner asked to be asked again. */
  finishProof(mission, proof, explain, card = false) {
    const before = app.boss(), wonBefore = new Set(quests(app.content, app.plan().state).filter((q) => q.won).map((q) => q.id));
    if (mission.paperId) {
      local.del('prep.timer');
      app.add('block_done', { ref: mission.id, minutes: mission.minutes, kind: mission.kind });
      app.add('paper_done', { ref: mission.paperId, proof, explain });
      if (card) app.add('card_add', { ref: `recall.paper.${mission.paperId}`, front: `Explain the idea of this paper: ${mission.stepTitle}`, back: explain, deck: 'recall' });
      return app.hit({ before, mission, explain, minutes: mission.minutes, label: 'Paper done.', earned: `paper:${mission.paperId}` });
    }
    app.add('block_done', { ref: mission.id, minutes: mission.minutes, kind: 'prove' });
    app.add('step_done', { ref: mission.stepId, proof, explain });
    if (card) app.add('card_add', { ref: `recall.${mission.stepId}`, front: `Explain it from memory: ${mission.stepTitle}`, back: explain, deck: 'recall' });
    // A stage's quest is won by its steps. Written down once, so it stays won.
    const won = quests(app.content, app.plan().state).filter((q) => q.won && !wonBefore.has(q.id));
    for (const q of won) app.add('quest_done', { ref: q.id });
    app.hit({ before, mission, explain, minutes: mission.minutes, label: won.length ? `Proved, and the stage is finished.` : 'Proved.', earned: mission.stepId });
  },
  claim(boss, ref, proof) {
    if (app.bosses().find((b) => b.id === boss.id)?.criteria.find((c) => c.id === ref)?.met) return; // a second tap
    extra = false;
    app.add('criterion', { ref, on: true, proof });
    const now = app.bosses().find((b) => b.id === boss.id);
    if (now.beaten) app.open({ name: 'hit', label: `${bossName(now)} is beaten.`, boss: now, falling: 0 });
    else app.render(true);
  },
  finishDesign(mission, answer) {
    const before = app.boss();
    local.del('prep.timer');
    app.add('block_done', { ref: mission.id, minutes: mission.minutes, kind: 'design' });
    app.add('story', { ref: mission.id, text: answer });
    app.hit({ before, mission, minutes: mission.minutes, falling: 0, label: 'Design practised.' });
  },
  claimQuest(questId, ref, proof) {
    if (quests(app.content, app.plan().state).find((q) => q.id === questId)?.criteria.find((c) => c.id === ref)?.met) return;
    extra = false;
    app.add('criterion', { ref, on: true, proof });
    const quest = quests(app.content, app.plan().state).find((q) => q.id === questId);
    if (quest.met === quest.total) {
      const before = app.boss();
      app.add('quest_done', { ref: questId });
      app.hit({ before, minutes: 5, label: `${quest.fight?.name || quest.title}: won`, earned: questId });
    } else app.render(true);
  },
  // Put (or move) a proof's sticker in its album. x and y are fractions of the page, rot is degrees.
  place(ref, { x, y, rot = 0 }) {
    app.add('sticker', { ref, x, y, rot });
    app.render();
  },
  hit({ before, mission = null, explain = '', minutes, label, next = null, falling, earned = null }) {
    extra = false; // "One more" was one mission
    memo = {};
    const boss = before && app.bosses().find((b) => b.id === before.id);
    const fell = boss ? Math.max(0, boss.broken - before.broken) : 0;
    app.open({ name: 'hit', label, next, boss, falling: falling ?? fell, damage: minutes, earned, before, mission, explain });
  },

  /** A round that shows its own result is over: "One more" was one mission. */
  settle() { extra = false; memo = {}; },

  // ---------- navigation ----------
  /** A sheet is one step in the browser's history, so Back closes it. A picture lies on top of what was open. */
  open(view) {
    resetTodayUi(); resetPagesUi();
    if (view.name === 'done') putDown(true);
    const on = view.name === 'picture' && sheet ? sheet : null, opener = sheet && !on ? sheet.opener : whereNow();
    if (!sheet || on) history.pushState({ sheet: on ? 2 : 1 }, '');
    sheet = { from: sheet?.from || page, ...view, on, opener };
    app.render(true);
  },
  close() {
    if (history.state?.sheet) { popping += 1; history.back(); }
    shut();
  },
  go(name) {
    putDown();
    resetTodayUi(); resetPagesUi();
    page = pageOf(name);
    if (sheet && history.state?.sheet) history.replaceState(null, '', `#${page}`);
    sheet = null; extra = false;
    if (location.hash === `#${page}` || (page === 'today' && !location.hash)) app.render(true);
    else location.hash = page;
  },
  oneMore() { extra = true; memo = {}; app.render(true); },
  every(fn) { clearInterval(interval); interval = setInterval(fn, 500); },
  theme(value) {
    local.set('prep.theme', value);
    if (value === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = value;
  },
  async connect(token) {
    await store.connect(token);
    offlineOk = false;
    reconnecting = false;
    lastPull = Date.now();
    memo = {};
    app.render(true);
  },
  disconnect() {
    resetTodayUi(); resetPagesUi();
    store.disconnect();
    sheet = null; page = 'today'; memo = {};
    history.replaceState(null, '', location.pathname);
    app.render(true);
  },
  later() { offlineOk = true; reconnecting = false; app.render(true); },
  reconnect() { offlineOk = false; reconnecting = true; app.render(true); },
  async sync() {
    await store.push();
    await refresh(true);
  },

  render(focus = false) {
    memo = {};
    clearInterval(interval);
    const content = store.content;
    if (!store.connected) return mount(connectView(app), null, focus);
    if (reconnecting || (store.status === 'auth' && !offlineOk)) {
      return mount(connectView(app, { reconnect: true, readonly: store.status === 'readonly' }), null, focus);
    }
    if (!content) return mount(h('div', { class: 'page' }, h('h1', {}, 'Loading your course'),
      h('p', {}, 'If this stays, check your connection and reload.')), null, focus);
    if (!content.acts?.length || !content.weeks?.length) return mount(h('div', { class: 'page' }, h('h1', { tabindex: -1 }, 'This course is empty'),
      h('p', {}, 'The course file has no bosses yet. Nothing you did is lost.'), btn('Look again', () => app.sync(), 'go')), null, focus);
    const theme = app.plan().state.settings.theme;
    if (theme && theme !== local.get('prep.theme')) app.theme(theme);
    let view = sheet ? SHEETS[sheet.name] : PAGES[page];
    if (sheet?.name === 'focus' && !app.timer()) { sheet = null; view = PAGES[page]; }
    return mount(view(app, sheet), sheet ? sheet.name : page, focus);
  },
};

/** What is saved for the block in hand, or null. A broken record is thrown away. */
function savedTimerOf() {
  const t = local.get('prep.timer');
  if (t && !soundTimer(t)) { local.del('prep.timer'); return null; }
  return t;
}
/** Writes down that the block is still being worked on, so a closed tab does not lose the time. */
function stamp() { const t = savedTimerOf(); if (t?.since) local.set('prep.timer', { ...t, seen: Date.now() }); }
setInterval(stamp, 15000);
window.addEventListener('pagehide', stamp);
/** Time worked on a block: a clock left running never counts for more than the block itself. */
const worked = (t) => Math.min(elapsed(t), t.mission.minutes * 60000);
/** Leaving the block: it waits on Today. Stopping for the day also stops the clock and keeps the time. */
function putDown(stop = false) {
  const t = savedTimerOf();
  if (!t) return;
  if (stop) local.set('prep.timer', { ...t, spent: worked(t), since: null, minimized: true });
  else if (sheet?.name === 'focus' || sheet?.on?.name === 'focus') local.set('prep.timer', { ...t, minimized: true });
}
/** The control in hand and the scroll, to come back to when a sheet closes. */
function whereNow() {
  const at = document.activeElement, held = root.contains(at) && at !== root;
  return { y: window.scrollY, key: held ? keyOf(at) : null, nth: held ? controls().filter((el) => keyOf(el) === keyOf(at)).indexOf(at) : 0 };
}
/** Close the sheet on top and show what was under it, where it was left. */
function shut() {
  const was = sheet;
  if (was?.name === 'focus') putDown();
  sheet = was?.on || null;
  if (!sheet && was) page = was.from;
  app.render(true);
  const back = was?.opener, el = back?.key && controls().filter((c) => keyOf(c) === back.key)[back.nth];
  if (!el) return;
  el.focus({ preventScroll: true });
  window.scrollTo(0, back.y);
  requestAnimationFrame(() => window.scrollTo(0, back.y)); // once more when the skills path has its height
}

const keyOf = (el) => el.dataset.key || el.id || el.getAttribute('aria-label') || `${el.tagName}:${el.textContent}`;
const controls = () => [...root.querySelectorAll('a, button, input, select, textarea, summary')];

function remember() {
  const at = document.activeElement;
  const held = root.contains(at) && at !== root;
  return {
    key: held ? keyOf(at) : null,
    nth: held ? controls().filter((el) => keyOf(el) === keyOf(at)).indexOf(at) : 0,
    caret: held && typeof at.selectionStart === 'number' ? [at.selectionStart, at.selectionEnd] : null,
    typed: [...root.querySelectorAll('input[id]:not([type=checkbox]), textarea[id]')]
      .filter((el) => el.value !== el.defaultValue).map((el) => [el.id, el.value]),
  };
}

function restore({ key, nth, caret, typed }) {
  for (const [id, value] of typed) {
    const el = document.getElementById(id);
    if (el) el.value = value;
  }
  if (!key) return;
  const el = controls().filter((c) => keyOf(c) === key)[nth] || root.querySelector('h1');
  el?.focus({ preventScroll: true });
  if (caret && el?.setSelectionRange) el.setSelectionRange(...caret);
}

// Tabs work from inside a sheet too, where the address may not change.
const tab = (id, label, attrs = {}) => h('a', { href: `#${id}`, 'aria-current': (sheet?.from || page).replace('skills', 'roadmap') === id ? 'page' : null, ...attrs,
  onclick: (e) => { if (!e.metaKey && !e.ctrlKey && sheet) { e.preventDefault(); app.go(id); } } }, label);

function mount(view, name, focus) {
  const scroll = window.scrollY;
  const kept = !focus && document.body.dataset.view === (name || 'connect') ? remember() : null;
  document.body.dataset.view = name || 'connect';
  syncState(store.status);
  // A view may ask for an act's colours and a mode: data-wear="7 night". Without a number it wears the current boss.
  const [act, mode] = (view.dataset.wear || ' day').split(' ');
  wear(Number(act) || (name && store.content?.acts?.length ? artNum(app.boss()) : 1), mode);
  root.replaceChildren(...[
    name && h('header', {},
      h('nav', { 'aria-label': 'Main' }, tab('today', 'Today'), tab('roadmap', 'Roadmap'), tab('interview', 'Interview'),
        tab('settings', gear(), { class: 'gear', 'aria-label': 'Settings' })),
      h('p', { class: 'sync' }, store.status !== 'auth' && h('span', { role: 'status', 'data-sync': '' }, syncLabel(store.status)),
        ['auth', 'readonly'].includes(store.status) && btn('Reconnect', () => app.reconnect(), 'or'))),
    h('main', {}, view),
  ].filter(Boolean));
  if (focus) { window.scrollTo(0, 0); if (!root.contains(document.activeElement)) root.querySelector('h1')?.focus({ preventScroll: true }); }
  else { if (kept) restore(kept); window.scrollTo(0, scroll); }
}
const syncState = (status) => { document.body.dataset.net = status; };

const gear = () => A.svg('0 0 24 24', '<path d="M4 7h9M19 7h1M4 17h1M11 17h9M16 3.500v7M8 13.500v7" stroke="currentColor" stroke-width="2.6" fill="none"/>');

function notify(message) {
  document.getElementById('notice').textContent = message;
}

const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

async function refresh(force = false) {
  if (!store.connected || (!force && Date.now() - lastPull < 5 * 60000)) return;
  lastPull = Date.now();
  try { await store.pull(); } catch { lastPull = 0; }
}

store.onChange(({ type, status }) => {
  if (type === 'status') {
    syncState(status);
    document.querySelectorAll('[data-sync]').forEach((el) => { el.textContent = syncLabel(status); });
    if ((status === 'auth' || status === 'readonly') && !sheet && !typing()) app.render();
    return;
  }
  // New data from another device: redraw, but never under someone's hands.
  if (!sheet && !typing()) app.render(document.body.dataset.view === 'connect');
});

window.addEventListener('popstate', () => {
  if (popping) { popping -= 1; if (!sheet && pageOf(location.hash) !== page) history.replaceState(null, '', `#${page}`); return; }
  if (!sheet) { if (history.state?.sheet) history.replaceState(null, ''); return; } // forward into a closed sheet
  if ((history.state?.sheet || 0) < (sheet.on ? 2 : 1)) { resetTodayUi(); resetPagesUi(); shut(); }
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !sheet || typing()) return;
  root.querySelector('.way button')?.click();
});
window.addEventListener('hashchange', () => {
  if (!sheet && page === pageOf(location.hash) && document.body.dataset.view === page) return; // already shown
  putDown();
  resetTodayUi(); resetPagesUi();
  page = pageOf(location.hash);
  sheet = null; extra = false;
  if (store.connected) app.render(true);
});
window.addEventListener('online', () => { syncState(store.status); store.push(); refresh(true); });
window.addEventListener('offline', () => { syncState('offline'); document.querySelectorAll('[data-sync]').forEach((el) => { el.textContent = syncLabel('offline'); }); });
let shownDay = dayOf(new Date());
/** A page left open over midnight moves on by itself, but never under someone's hands. */
setInterval(() => {
  if (shownDay === app.today || sheet || typing()) return;
  shownDay = app.today; extra = false; restOldTimer(); app.render();
}, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { stamp(); store.push(); return; }
  if (shownDay !== app.today) { shownDay = app.today; extra = false; restOldTimer(); if (sheet?.name === 'focus') sheet = null; if (!sheet) app.render(true); }
  store.push();
  refresh();
});
window.addEventListener('storage', (e) => {
  if ((e.key === 'prep.token' || e.key === null) && !store.connected) { sheet = null; app.render(true); return; }
  if (e.key === 'prep.timer' && sheet?.name === 'focus' && !local.get('prep.timer')) { app.close(); return; }
  if (e.key?.startsWith('prep.events') && !sheet && !typing()) app.render();
});

page = pageOf(location.hash);
/** A timer from another day is paused and waits on Today. */
function restOldTimer() { const t = savedTimerOf(), rested = restTimer(t, app.today); if (t && rested !== t) { if (rested) local.set('prep.timer', rested); else local.del('prep.timer'); } return rested; }
const savedTimer = restOldTimer();
if (history.state?.sheet) history.replaceState(null, ''); // reloaded with a sheet open
if (savedTimer && !savedTimer.minimized && page === 'today' && store.connected && store.content) {
  sheet = { name: 'focus', from: savedTimer.from || page };
  history.pushState({ sheet: 1 }, '');
}
app.render();
refresh(true).then(() => store.push());

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
