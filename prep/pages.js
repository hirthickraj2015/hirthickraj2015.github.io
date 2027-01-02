// Sticker album, Interview, Settings and Connect.
import { allSteps, designMission, drillList, shortDay } from './engine.js';
import { SYNC_LABELS, album, connectError, prRows, todaySlot } from './logic.js';
import { btn, h, link } from './dom.js';
import { local, store } from './store.js';
import { anatomy, artNum, bossName, daily, firstSentence, hoursMinutes, time } from './look.js';
import { fold } from './roadmap.js';
import { albumScene, creatureScene } from './scene.js';
import { acts, go, or, patch, sheet, split, title } from './shell.js';

let addingApp = false;

// ---------- sticker album sheet ----------
const SLOT_KIND = { step: 'Step', quest: 'Mini-quest', paper: 'Paper' };

export function albumView(app, view) {
  const list = app.bosses(), plan = app.plan();
  const boss = list.find((b) => b.actId === view.actId) || app.boss();
  const idx = list.findIndex((b) => b.id === boss.id);
  const prev = list[idx - 1], next = list[idx + 1];
  const body = anatomy(app, boss), page = album(app.content, plan.state, boss.actId);
  const today = todaySlot(page, plan.queue);
  const earned = page.slots.filter((s) => s.earned), waiting = page.slots.filter((s) => !s.earned);
  const holding = view.fresh && earned.find((s) => s.ref === view.fresh) ? view.fresh : null;
  const scene = albumScene(body, page, { fresh: holding, today, mood: daily(app, boss).mood });

  if (holding) {
    const slot = earned.find((s) => s.ref === holding);
    const say = h('p', { class: 'lead', role: 'status' }, 'Drag the sticker anywhere on this page, or drop it into its home spot.');
    const stickBtn = go('Stick it down', () => put());
    const cancelBtn = or('Cancel', () => { view.fresh = null; app.render(true); });
    const put = async (x, y) => {
      say.textContent = 'Placing sticker on the page…';
      stickBtn.disabled = true; stickBtn.textContent = 'Placing…';
      cancelBtn.disabled = true;
      const at = await scene.place(x, y);
      if (!at || !stickBtn.isConnected) return; // the page was left meanwhile
      view.fresh = null;
      app.add('sticker', { ref: holding, ...at });
      app.render(true);
    };
    scene.drag((x, y) => { put(x, y); });
    const quote = firstSentence(slot.explain);
    return split(app, scene, [
      title(slot.title),
      say,
      quote && h('blockquote', {}, quote, h('cite', {}, 'Your explanation')),
      acts(stickBtn, cancelBtn),
    ], { back: 'Back', act: artNum(boss), cls: 'p-album' });
  }

  const unplaced = earned.find((s) => !s.sticker && s.day);
  return split(app, scene, [
    title(`${bossName(boss)} album`),
    h('p', { class: 'lead' }, `Page ${boss.num} of ${list.length}`),
    time(page.total ? page.earned / page.total : 0, `${page.earned} of ${page.total} stickers, mini-quests included`),
    today && h('p', { class: 'help' }, `Highlighted empty spot: ${page.slots.find((s) => s.ref === today)?.title}.`),
    earned.length > 0 && h('section', {},
      h('h2', {}, `Earned on this page (${earned.length})`),
      earned.map((s) => fold(`al-${s.ref}`, false, { class: 'lib-fold' },
        [h('span', {}, s.title), h('span', { class: 'count' }, SLOT_KIND[s.kind] || 'Proof')],
        s.proof && h('p', { class: 'help' }, `Proof: ${s.proof}`),
        s.explain && h('p', { class: 'help' }, s.explain),
        or(s.sticker ? 'Move sticker on page' : 'Place sticker on page', () => { view.fresh = s.ref; app.render(true); })))),
    waiting.length > 0 && fold(`al-wait-${boss.actId}`, false, { class: 'lib-fold' },
      [h('span', {}, 'Still to earn'), h('span', { class: 'count' }, `${waiting.length}`)],
      h('ul', { class: 'plain' }, waiting.map((s) => h('li', {},
        h('span', {}, s.title),
        h('span', { class: 'help' }, `${SLOT_KIND[s.kind] || 'Step'}${s.optional ? ', optional' : ''}`))))),
    acts(
      unplaced
        ? go(`Place “${unplaced.title}”`, () => { view.fresh = unplaced.ref; app.render(true); })
        : go('Back to the roadmap', () => app.close()),
      prev && or(`Page ${prev.num}: ${bossName(prev)}`, () => app.open({ name: 'album', actId: prev.actId })),
      next && or(`Page ${next.num}: ${bossName(next)}`, () => app.open({ name: 'album', actId: next.actId })),
    ),
  ], { back: unplaced ? 'Back' : null, act: artNum(boss), play: false, cls: 'p-long p-album' });
}

// ---------- interview ----------
const STAGES = ['Applied', 'Screen', 'Interview', 'Task', 'Offer', 'Closed'];

function designTopics(app, state) {
  const list = app.content.designTopics || [];
  if (!list.length) return null;
  const doneCount = list.filter((t) => state.designDays.has(`design:${t.id}`)).length;
  return h('section', {},
    h('div', { class: 'top' }, h('h2', {}, 'System design'), h('span', { class: 'count' }, `${doneCount} of ${list.length} practised`)),
    h('p', { class: 'help' }, '45 minutes each. Write your design first, then compare.'),
    h('ul', { class: 'lib-list' }, list.map((t) => {
      const ref = `design:${t.id}`;
      const last = state.designDays.get(ref);
      const saved = state.stories.get(ref);
      return h('li', {},
        or(t.title, () => app.start(designMission(t))),
        h('span', { class: 'help' }, last ? `practised ${shortDay(last)}` : '45\u00a0min, not practised yet'),
        saved?.text && fold(`des-${t.id}`, false, { class: 'saved-note' }, 'Last answer', h('p', { class: 'help' }, saved.text)));
    })));
}

function mergedPrs(state) {
  const list = prRows(state).filter((p) => p.state === 'merged');
  if (!list.length) return null;
  return h('section', {},
    h('h2', {}, `Merged pull requests (${list.length})`),
    h('ul', { class: 'plain' }, list.map((p) => h('li', {},
      link(p.url, p.title, { class: 'link-hit' }),
      h('span', { class: 'help' }, `${p.repo} #${p.number}`)))));
}

function applicationsSection(app, state) {
  const company = h('input', { id: 'company', type: 'text', autocomplete: 'off', oninput: () => { company.removeAttribute('aria-invalid'); error.textContent = ''; } });
  const role = h('input', { id: 'role', type: 'text', autocomplete: 'off', oninput: () => { role.removeAttribute('aria-invalid'); error.textContent = ''; } });
  const stage = h('select', { id: 'stage' }, STAGES.map((s) => h('option', {}, s)));
  const error = h('p', { class: 'need', role: 'alert' });
  const entries = [...state.applied.values()].reverse();

  return h('section', {},
    h('div', { class: 'top' }, h('h2', {}, 'Applications'), entries.length > 0 && h('span', { class: 'count' }, `${entries.length}`)),
    entries.length > 0 && h('ul', { class: 'oss-list' }, entries.map((a) => h('li', {},
      h('div', {}, h('b', {}, a.company), h('span', { class: 'help' }, ` ${a.role}`)),
      h('select', { 'aria-label': `Stage for ${a.company}`, 'data-key': `app-${a.company}-${a.role}`,
        onchange: (e) => { app.add('applied', { company: a.company, role: a.role, stage: e.target.value }); app.render(); } },
      STAGES.map((s) => h('option', { selected: s === a.stage }, s)))))),
    !addingApp
      ? h('div', { class: 'row' }, or('Add application', () => { addingApp = true; app.render(); document.getElementById('company')?.focus(); }))
      : h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
        e.preventDefault();
        if (!company.value.trim()) { error.textContent = 'Enter the company name.'; company.setAttribute('aria-invalid', 'true'); company.focus(); return; }
        if (!role.value.trim()) { error.textContent = 'Enter the role.'; role.setAttribute('aria-invalid', 'true'); role.focus(); return; }
        app.add('applied', { company: company.value.trim(), role: role.value.trim(), stage: stage.value });
        addingApp = false;
        app.render();
      } },
      h('label', { for: 'company' }, 'Company'), company,
      h('label', { for: 'role' }, 'Role'), role,
      h('label', { for: 'stage' }, 'Stage'), stage,
      error,
      h('div', { class: 'pair' },
        btn('Save application', null, 'pick', { type: 'submit' }),
        btn('Cancel', () => { addingApp = false; app.render(); }, 'pick'))));
}

export function interviewView(app) {
  const p = app.profile, state = app.plan().state;
  const last = app.bosses().at(-1);
  const side = patch(creatureScene(anatomy(app, last), daily(app, last)));
  const apps = applicationsSection(app, state);

  if (!p) {
    return sheet(app, [
      title('Interview'),
      h('p', { class: 'lead' }, 'Your interview profile is not in prep-data yet. Add profile.json and sync.'),
      designTopics(app, state),
      apps,
    ], { side, act: artNum(last), cls: 'p-interview' });
  }

  const allDrills = drillList(p);
  const due = allDrills.filter((d) => { const r = state.reviews.get(d.ref); return r && r.due <= app.today; }).length;
  const unseen = allDrills.filter((d) => !state.reviews.has(d.ref)).length;
  const openStories = (p.questions || []).filter((q) => !state.stories.has(q.id)).length;
  const steps = new Map(allSteps(app.content).map((s) => [s.id, s]));
  const riskOrder = { high: 0, med: 1 };
  // One gap at a time: the first that still has a step to do. The rest wait in a fold.
  const closed = (g) => { const ids = (g.fixStepIds || []).filter((id) => steps.has(id)); return ids.length > 0 && ids.every((id) => state.stepDone.has(id)); };
  const gaps = [...(p.gaps || [])].sort((a, b) => closed(a) - closed(b) || (riskOrder[a.risk] ?? 2) - (riskOrder[b.risk] ?? 2));
  const gapRow = (g, i) => fold(`g-${g.gap}`, false, { class: 'lib-fold' }, [h('span', {}, g.gap), closed(g) && h('span', { class: 'count' }, 'closed')],
    h('p', {}, g.why), h('ul', { class: 'plain' }, (g.fixStepIds || []).filter((id) => steps.has(id)).map((id) =>
      h('li', {}, `${state.stepDone.has(id) ? '✓ Closed' : 'To do'}: ${steps.get(id).title}`))));
  const myStories = [...state.stories].filter(([id]) => !String(id).startsWith('design:'));

  return sheet(app, [
    title('Interview'),
    h('p', { class: 'lead' }, due > 0
      ? `${due} ${due === 1 ? 'answer is' : 'answers are'} due back today${unseen ? `, ${unseen} new` : ''}.`
      : `${unseen} ${unseen === 1 ? 'question' : 'questions'} ready to drill.`),
    acts(
      go(due > 0 ? `Drill me (${due} due)` : 'Drill me', () => app.open({ name: 'drill', seen: new Set() })),
      or(openStories > 0 ? `Tell a story (${openStories} left)` : 'Tell a story', () => app.open({ name: 'story', passed: new Set() })),
    ),
    p.pitch30 && h('section', {},
      h('h2', {}, 'Your 30 seconds'),
      h('div', { class: 'paper' }, p.pitch30),
      p.pitch2min && fold('pitch', false, {}, 'Two-minute version', h('p', {}, p.pitch2min))),
    (p.strengths || []).length > 0 && fold('strengths', false, { class: 'lib' }, [h('span', {}, 'Strengths'), h('span', { class: 'count' }, `${p.strengths.length}`)],
      p.strengths.map((s, i) => fold(`s${i}`, false, { class: 'lib-fold' }, s.claim, h('p', {}, s.evidence)))),
    gaps.length > 0 && h('section', {}, h('h2', {}, 'One gap to close'), gapRow(gaps[0], 0),
      gaps.length > 1 && fold('gaps', false, { class: 'lib' }, [h('span', {}, 'The other gaps'), h('span', { class: 'count' }, `${gaps.length - 1}`)], gaps.slice(1).map((g, i) => gapRow(g, i + 1)))),
    ((p.stories || []).length > 0 || myStories.length > 0) && h('section', {},
      h('h2', {}, 'Stories'),
      (p.stories || []).map((s) => fold(s.id, false, { class: 'lib-fold' }, s.title,
        h('dl', { class: 'brief' }, [['Situation', s.situation], ['Task', s.task], ['Action', s.action], ['Result', s.result]]
          .filter(([, v]) => v).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
        s.missing?.length > 0 && h('p', { class: 'help' }, `Still to add: ${s.missing.join('; ')}`))),
      myStories.map(([id, s]) => fold(`my-${id}`, false, { class: 'lib-fold' },
        (p.questions || []).find((q) => q.id === id)?.q || 'Saved story', h('p', {}, s.text)))),
    (p.employers || []).length > 0 && h('section', {},
      h('h2', {}, 'Employers'),
      p.employers.map((e, i) => fold(`e${i}`, false, { class: 'lib-fold' }, e.name,
        h('dl', { class: 'brief' }, [['Roles', [].concat(e.roles || []).join(', ')], ['Format', e.format], ['Fit', e.fitNote],
          ['Way in', e.lead], ['Evidence', e.evidence], ['Checked', e.checked]].filter(([, v]) => v)
          .map(([k, v]) => [h('dt', {}, k), h('dd', {}, /^https:\/\/\S+$/.test(v) ? link(v, v, { class: 'link-hit' }) : v)]))))),
    designTopics(app, state),
    mergedPrs(state),
    apps,
  ], { side, act: artNum(last), cls: 'p-interview' });
}

// ---------- settings ----------
export const syncLabel = (status) => SYNC_LABELS[status];
let confirmingLeave = false;
export const resetPagesUi = () => { addingApp = false; confirmingLeave = false; };

export function settingsView(app) {
  const state = app.plan().state, boss = app.boss();
  const scene = creatureScene(anatomy(app, boss), { ...daily(app, boss), still: true });
  const given = state.settings, clear = () => { note.textContent = ''; error.textContent = ''; [week, rest, share].forEach((x) => x.removeAttribute('aria-invalid')); };
  const number = (id, value, min, max, step) => h('input', { id, type: 'number', min, max, step, inputmode: 'decimal', value, oninput: clear });
  const week = number('weekday', (given.weekdayMinutes || 210) / 60, .25, 12, .25), rest = number('weekend', (given.weekendMinutes || 360) / 60, .25, 12, .25);
  const share = h('select', { id: 'share', onchange: clear }, [[.9, 'Short breaks: 90% work'], [.8, 'Normal breaks: 80% work'], [.7, 'Long breaks: 70% work']].map(([v, l]) => h('option', { value: v, selected: v === (Number(given.workShare) || .8) }, l)));
  const theme = h('select', { id: 'theme', onchange: (e) => {
    app.add('setting', { key: 'theme', value: e.target.value }); app.theme(e.target.value);
  } }, [['system', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) =>
    h('option', { value: v, selected: v === (local.get('prep.theme') || 'system') }, l)));
  const note = h('p', { class: 'help', role: 'status' });
  const error = h('p', { class: 'need', role: 'alert' });

  return sheet(app, [
    title('Settings'),
    h('form', { id: 'hours-form', class: 'stack cut', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const wrong = [week, rest].find((x) => !(Number(x.value) >= .25 && Number(x.value) <= 12));
      if (wrong) { error.textContent = 'Pick between 15 minutes (0.25) and 12 hours.'; wrong.setAttribute('aria-invalid', 'true'); wrong.focus(); return; }
      for (const [key, value, was] of [['weekdayMinutes', Math.round(week.value * 60), given.weekdayMinutes || 210], ['weekendMinutes', Math.round(rest.value * 60), given.weekendMinutes || 360], ['workShare', Number(share.value), Number(given.workShare) || .8]]) if (value !== was) app.add('setting', { key, value });
      note.textContent = `Saved. ${hoursMinutes(Math.round(week.value * 60))} on a weekday, ${hoursMinutes(Math.round(rest.value * 60))} on a weekend day.`;
    } },
    h('h2', {}, 'Time for a day'),
    h('p', { class: 'help' }, 'Hours at the desk, breaks included. You can change any single day on Today.'),
    h('div', { class: 'two' }, h('div', {}, h('label', { for: 'weekday' }, 'Weekday, hours'), week), h('div', {}, h('label', { for: 'weekend' }, 'Weekend day, hours'), rest)),
    h('label', { for: 'share' }, 'Breaks'), share,
    error, note,
    h('div', {}, btn('Save time', null, 'go', { type: 'submit' }))),
    h('div', { class: 'stack' },
    h('label', { for: 'theme' }, 'Theme'),
    theme),
    h('section', {},
      h('h2', {}, 'Sync'),
      h('p', { 'data-sync': '' }, syncLabel(store.status)),
      store.pending > 0 && h('p', { class: 'help' }, `${store.pending} ${store.pending === 1 ? 'change' : 'changes'} waiting on this device.`)),
    confirmingLeave && h('div', { class: 'paper' },
      h('p', {}, store.pending
        ? `${store.pending} ${store.pending === 1 ? 'change has' : 'changes have'} not synced yet. Unsynced events stay on this device until you reconnect.`
        : 'Removes the saved token and cached course copy from this device.'),
      h('div', { class: 'pair', style: { 'margin-top': '10px' } },
        btn('Yes, disconnect', () => { confirmingLeave = false; app.disconnect(); }, 'pick'),
        btn('Keep connected', () => { confirmingLeave = false; app.render(); }, 'pick'))),
    h('div', { class: 'row' },
      or('Sync now', async () => { note.textContent = 'Syncing…'; await app.sync(); note.textContent = syncLabel(store.status); }),
      or('Export data (.json)', () => {
        const blob = new Blob([JSON.stringify({ events: app.events(), content: app.content, profile: app.profile }, null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `prep-export-${app.today}.json` });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
      !confirmingLeave && or('Disconnect this device', () => { confirmingLeave = true; app.render(); }),
    ),
  ], { side: patch(scene), cls: 'p-settings' });
}

// ---------- connect & reconnect ----------
export function connectView(app, { reconnect = false, readonly = false } = {}) {
  const hasCourse = !!app.content;
  const boss = hasCourse ? app.boss() : { num: 1 };
  const body = hasCourse ? anatomy(app, boss) : { num: 1, at: -1, beaten: false, face: 1, steps: [] };
  const scene = creatureScene(body, hasCourse ? daily(app, boss) : { mood: 0 });
  const error = h('p', { class: 'need', role: 'alert' });
  const token = h('input', { id: 'token', type: 'password', autocomplete: 'off', spellcheck: 'false',
    placeholder: 'github_pat_...', 'aria-describedby': 'token-help',
    oninput: () => { token.removeAttribute('aria-invalid'); error.textContent = ''; } });
  const submit = btn(reconnect ? 'Reconnect' : 'Connect', null, 'go', { type: 'submit' });

  return split(app, scene, [
    title(reconnect ? 'Reconnect this device' : 'Connect this device'),
    h('p', { class: 'lead' }, reconnect
      ? (readonly
        ? 'GitHub could not save with this token: it needs write access. Set Contents to read and write. Nothing you did is lost.'
        : 'GitHub refused this token. Paste a new one to sync again. Nothing you did is lost.')
      : 'Your course and progress live in your private repository. Connect once on this device.'),
    h('ol', { class: 'goals' },
      h('li', {}, 'Create a fine-grained token on GitHub.'),
      h('li', {}, 'Under Repository access, choose only prep-data and set Contents to Read and write.'),
      h('li', {}, 'Paste the token below. It stays on this device.')),
    link('https://github.com/settings/personal-access-tokens/new', 'Open GitHub token settings', { class: 'btn open' }),
    h('form', { class: 'stack', novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const value = token.value.trim();
      if (!value) {
        error.textContent = 'Paste the token first.';
        token.setAttribute('aria-invalid', 'true');
        token.focus();
        return;
      }
      submit.disabled = true; error.textContent = '';
      try {
        await app.connect(value);
      } catch (err) {
        error.textContent = connectError(err.status);
        token.setAttribute('aria-invalid', 'true');
        submit.disabled = false;
        token.focus();
      }
    } },
    h('label', { for: 'token' }, 'GitHub token'),
    token,
    h('p', { id: 'token-help', class: 'help' }, 'Starts with github_pat_'),
    error,
    acts(submit, reconnect && or('Keep working offline', () => app.later()))),
  ], { act: artNum(boss), play: false, cls: 'p-connect' });
}
