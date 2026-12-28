// Journey, sticker album, Interview, Settings and Connect.
import { allSteps, designMission, drillList, forecast, quests, shortDay, stepMissions } from './engine.js';
import { PR_STATES, SYNC_LABELS, album, bossLine, connectError, journeyPath, paperShelf, papersLine, prFromLink, prRows, problemNote, todaySlot } from './logic.js';
import { btn, duration, h, link } from './dom.js';
import { local, store } from './store.js';
import { anatomy, bossName, daily, firstSentence, hoursMinutes, rich, time } from './look.js';
import { openLabel } from './play.js';
import { albumScene, creatureScene, routeScene } from './scene.js';
import { acts, bossArt, go, or, split, title } from './shell.js';

const opened = new Set();
let addingApp = false;
let liveApp = null;
matchMedia('(min-width: 900px)').addEventListener('change', () => {
  if (document.body.dataset.view === 'journey') liveApp?.render();
});

/** A <details> that remembers how the reader left it across redraws. */
function fold(key, open, attrs, summary, ...body) {
  const is = opened.has(`+${key}`) || (open && !opened.has(`-${key}`));
  return h('details', { ...attrs, 'data-key': `fold-${key}`, open: is, ontoggle: (e) => {
    opened.delete(`+${key}`); opened.delete(`-${key}`);
    if (e.target.open !== !!open) opened.add(`${e.target.open ? '+' : '-'}${key}`);
  } }, h('summary', {}, summary), body);
}

// ---------- journey ----------
function stepRow(app, state, step) {
  const done = state.stepDone.get(step.id);
  const optional = step.core === false;
  const added = !!state.settings[`add:${step.id}`];
  const prove = () => {
    const mission = stepMissions(step).at(-1);
    app.open({ name: 'prove', mission: { ...mission, week: step.week } });
  };
  const meta = [
    hoursMinutes(step.minutes || 25),
    optional && 'optional',
    optional && !done && added && 'in queue',
    done && (done.proof ? `Proof: ${done.proof}` : 'Proved'),
  ].filter(Boolean).join(' · ');

  return h('li', { class: done ? 'step-row done' : 'step-row' },
    h('button', { type: 'button', class: 'tick', 'data-key': `tick-${step.id}`, 'aria-pressed': String(!!done),
      'aria-label': done ? `Undo: ${step.title}` : `Prove: ${step.title}`,
      onclick: () => { if (done) { app.add('step_undo', { ref: step.id }); app.render(); } else prove(); } },
    h('span', { 'aria-hidden': 'true' }, done ? '✓' : '')),
    fold(`st-${step.id}`, false, { class: 'step-fold' },
      [h('span', { class: 'st-t' }, step.title), h('span', { class: 'st-m' }, meta)],
      h('div', { class: 'step-body' },
        (step.deliverable || step.scope) && h('p', { class: 'help' }, rich(step.deliverable || step.scope)),
        done?.proof && h('p', { class: 'help' }, `Proof: ${done.proof}`),
        done?.explain && h('p', { class: 'help' }, `From memory: ${done.explain}`),
        h('div', { class: 'row' },
          step.resource?.url && link(step.resource.url, openLabel(step.resource, step.kind), { class: 'or' }),
          !done && or('Prove step', prove, { 'aria-label': `Prove ${step.title}` }),
          optional && !done && or(added ? 'Remove from queue' : 'Add to queue', () => {
            app.add('setting', { key: `add:${step.id}`, value: !added }); app.render();
          }, { 'data-key': `q-${step.id}` })))));
}

function questRow(app, state, week) {
  const quest = quests(app.content, state).find((q) => q.week === week.pos);
  if (!quest) return null;
  return h('p', { class: 'quest-row' },
    or(`Mini-quest: ${quest.title}`, () => app.open({ name: 'quest', questId: quest.id })),
    h('span', { class: 'help' }, quest.won ? ' — won' : ` — ${quest.met} of ${quest.total} proved`));
}

const DATE_KIND = { apply: 'Apply', publish: 'Publish', oss: 'Open source', goal: 'Milestone' };

function marker(app, m) {
  const late = !m.on && m.date < app.today;
  return h('li', { class: m.on ? 'step-row mark-row done' : 'step-row mark-row' },
    h('button', { type: 'button', class: 'tick', 'data-key': `tick-${m.id}`, 'aria-pressed': String(m.on),
      'aria-label': `${m.on ? 'Undo' : 'Mark done'}: ${m.title}`,
      onclick: () => { app.add('milestone', { ref: m.id, on: !m.on }); app.render(); } },
    h('span', { 'aria-hidden': 'true' }, m.on ? '✓' : '')),
    h('div', { class: 'mark-body' },
      h('p', { class: 'mark-t' }, m.url ? link(m.url, m.title, { class: 'link-hit' }) : m.title),
      h('p', { class: 'help' }, `${DATE_KIND[m.kind] || 'Milestone'} · ${shortDay(m.date)}${late ? ' · date passed' : ''}${m.why ? ` — ${m.why}` : ''}`)));
}

function bossBlock(app, plan, boss, current) {
  const weeks = app.content.weeks.map((w, i) => ({ ...w, pos: i + 1 })).filter((w) => w.act === boss.actId);
  const steps = allSteps(app.content);
  const page = album(app.content, plan.state, boss.actId);
  const future = !boss.beaten && !current;
  const sub = boss.beaten
    ? `Trophy won · ${page.earned} of ${page.total} stickers`
    : current
      ? `${bossLine(boss)} Falls around ${shortDay(boss.date)}.`
      : `Falls around ${shortDay(boss.date)} · ${duration(boss.hoursLeft)} of work`;
  const metGoals = boss.criteria.filter((c) => c.met).length;
  const cleanName = bossName(boss);
  const savedHook = plan.state.settings[`hook:${boss.id}`];
  const hookText = savedHook && !/\b[XYZ]\b/.test(savedHook)
    ? savedHook
    : (!/\b[XYZ]\b/.test(boss.hook || '') ? boss.hook : '');

  return h('li', { class: `boss-stop${current ? ' is-here' : boss.beaten ? ' is-trophy' : ' is-future'}` },
    fold(boss.id, current, { class: 'boss-fold' },
      [
        h('span', { class: 'mini' }, bossArt(boss, { shape: future, label: future ? `${cleanName}, not reached yet` : boss.beaten ? `${cleanName}, trophy` : cleanName })),
        h('span', { class: 'who' },
          h('span', { class: 'who-line' },
            h('span', { class: 'b-name' }, cleanName),
            current && h('span', { class: 'here-tag' }, 'You are here'),
            boss.beaten && h('span', { class: 'trophy-tag' }, 'Trophy')),
          h('span', { class: 'help' }, sub)),
      ],
      h('div', { class: 'boss-body' },
        (boss.brief || boss.shipFirst || hookText) && fold(`about-${boss.id}`, false, { class: 'about-fold' },
          'About this boss',
          h('div', { class: 'about-body' },
            boss.brief && h('p', {}, boss.brief),
            boss.shipFirst && h('p', {}, h('b', {}, 'Ship first: '), boss.shipFirst),
            hookText && h('p', { class: 'help' }, `What you can say after: ${hookText}`))),
        h('div', { class: 'row' },
          or(`Sticker album (${page.earned} of ${page.total})`, () => app.open({ name: 'album', actId: boss.actId })),
          boss.beaten && or('View trophy', () => app.open({ name: 'hit', label: `${cleanName} is beaten.`, boss, falling: 0, still: true })),
          boss.open && !boss.beaten && or(`Go to the fight (${metGoals} of ${boss.criteria.length} proved)`, () => app.open({ name: 'boss' }))),
        weeks.map((w) => {
          const core = w.steps.filter((s) => s.core !== false);
          const doneCount = core.filter((s) => plan.state.stepDone.has(s.id)).length;
          return fold(`w${w.num}`, current && w.pos === plan.week, { class: 'week-fold' },
            [h('span', { class: 'w-name' }, `Week ${w.pos}: ${w.theme}`), h('span', { class: 'count' }, `${doneCount} of ${core.length}`)],
            h('ul', { class: 'step-list' }, steps.filter((s) => s.week === w.pos).map((s) => stepRow(app, plan.state, s))),
            questRow(app, plan.state, w));
        }),
        h('section', {},
          h('h3', {}, `To beat it (${metGoals} of ${boss.criteria.length} proved)`),
          h('ol', { class: 'stages' }, boss.criteria.map((c) => h('li', { class: c.met ? 'on' : '' }, c.label)))))));
}

function papersSection(app, plan) {
  const list = paperShelf(app.content, plan.state, app.today, plan.week);
  if (!list.length) return null;
  const done = list.filter((p) => p.done).length;
  return fold('papers', false, { class: 'lib-fold' },
    [h('span', {}, 'Papers'), h('span', { class: 'count' }, `${done} of ${list.length}`)],
    h('ul', { class: 'lib-list' }, list.map((p) => {
      const note = p.done ? 'done' : `${p.minutes}\u00a0min${p.mustRead && p.unlocked ? ', must read' : ''}, ${p.note}`;
      return h('li', {},
        p.mission
          ? or(p.title, () => app.start(p.mission))
          : link(p.url, p.title, { class: 'link-hit' }),
        h('span', { class: 'help' }, note));
    })));
}

function puzzlesSection(app, state) {
  const all = app.content.dsa || [];
  if (!all.length) return null;
  const groups = new Map();
  for (const p of all) {
    if (!groups.has(p.pattern)) groups.set(p.pattern, []);
    groups.get(p.pattern).push(p);
  }
  const solved = (p) => (state.dsa.get(p.id) || []).some((a) => a.result !== 'failed');
  const totalSolved = all.filter(solved).length;
  return h('section', { class: 'puzzles' },
    h('div', { class: 'top' }, h('h2', {}, 'Coding problems'), h('span', { class: 'count' }, `${totalSolved} of ${all.length} solved`)),
    h('p', { class: 'help' }, 'One new problem a day in your plan. Pick any problem below to solve without AI now.'),
    [...groups].map(([pattern, list]) => {
      const done = list.filter(solved).length;
      const name = pattern.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/^Dp (\d)d/, 'DP $1D');
      return fold(`dsa-${pattern}`, false, { class: 'lib-fold' },
        [
          h('span', { class: 'pat-name' }, name),
          h('span', { class: 'pat-right' },
            h('span', { class: 'pat-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${(done / list.length) * 100}%` } })),
            h('span', { class: 'count' }, `${done} of ${list.length}`)),
        ],
        h('ul', { class: 'lib-list' }, list.map((p) => h('li', {},
          or(p.title, () => app.startDsa(p)),
          h('span', { class: 'help' }, problemNote(p, state, app.today))))));
    }));
}

function openSource(app, state) {
  const rows = prRows(state);
  const merged = rows.filter((p) => p.state === 'merged').length;
  const urlInput = h('input', { id: 'pr-url', type: 'url', autocomplete: 'off', placeholder: 'https://github.com/owner/repo/pull/1',
    oninput: () => { urlInput.removeAttribute('aria-invalid'); error.textContent = ''; } });
  const titleInput = h('input', { id: 'pr-title', type: 'text', autocomplete: 'off' });
  const error = h('p', { class: 'need', role: 'alert' });
  return fold('oss', false, { class: 'lib-fold' },
    [h('span', {}, 'Open source pull requests'), h('span', { class: 'count' }, `${merged} merged of ${rows.length}`)],
    rows.length > 0 && h('ul', { class: 'oss-list' }, rows.map((p) => h('li', {},
      h('div', {}, link(p.url, p.title, { class: 'link-hit' }), h('span', { class: 'help' }, `${p.repo} #${p.number}`)),
      h('select', { 'aria-label': `State of ${p.title}`, 'data-key': `pr-${p.ref}`, onchange: (e) => {
        app.add('pr', { ref: p.ref, repo: p.repo, number: p.number, title: p.title, url: p.url, state: e.target.value }); app.render();
      } }, PR_STATES.map((s) => h('option', { value: s, selected: s === p.state }, s)))))),
    h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const fields = prFromLink(urlInput.value, titleInput.value, state);
      if (!fields) {
        error.textContent = 'Paste a full GitHub pull request link.';
        urlInput.setAttribute('aria-invalid', 'true');
        urlInput.focus();
        return;
      }
      urlInput.value = ''; titleInput.value = '';
      app.add('pr', fields); app.render();
    } },
    h('label', { for: 'pr-url' }, 'Add a pull request link'), urlInput,
    h('label', { for: 'pr-title' }, 'Title (optional)'), titleInput,
    error,
    btn('Save pull request', null, 'pick', { type: 'submit' })));
}

export function journeyView(app) {
  liveApp = app;
  const plan = app.plan();
  const fc = forecast(app.content, plan.state, app.today);
  const list = app.bosses();
  const current = app.boss();
  const nowIdx = Math.max(0, list.findIndex((b) => b.id === current.id));
  const trophies = list.filter((b) => b.beaten);
  const scene = routeScene(
    list.map((b) => ({ num: b.num, beaten: b.beaten, body: anatomy(app, b) })),
    nowIdx,
    1 - current.health,
    daily(app, current),
  );

  const hrs = plan.state.settings.hoursPerWeek || app.content.hoursPerWeek;
  return split(app, scene, [
    title(fc.sentence.replace(/(\d+) (?=[A-Z])/g, '$1\u00a0')),
    h('p', { class: 'help' }, fc.measured
      ? 'Measured from your last three full weeks.'
      : `Based on ${hrs} ${hrs === 1 ? 'hour' : 'hours'} a week until three full weeks are logged.`),
    papersLine(fc) && h('p', { class: 'help' }, papersLine(fc)),
    trophies.length > 0 && h('p', { class: 'help' }, `${trophies.length} of ${list.length} bosses beaten and kept as trophies.`),
    h('ol', { class: 'path-list' },
      journeyPath(app.content, plan.state, list).map((x) => (x.type === 'milestone'
        ? marker(app, x.item) : bossBlock(app, plan, x.item, x.item.id === current.id))),
      h('li', { class: 'finish-row' }, `Target date: ${shortDay(fc.target)}`)),
    h('section', { class: 'library' },
      h('h2', {}, 'Library and open source'),
      papersSection(app, plan),
      openSource(app, plan.state)),
    puzzlesSection(app, plan.state),
  ], { play: false, cls: 'p-long p-journey' });
}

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
      if (!at) return;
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
    ], { back: 'Back', act: boss.num, cls: 'p-album' });
  }

  const unplaced = earned.find((s) => !s.sticker && s.day);
  return split(app, scene, [
    title(`${bossName(boss)} album`),
    h('p', { class: 'lead' }, `Page ${boss.num} of ${list.length}`),
    time(page.total ? page.earned / page.total : 0, `${page.earned} of ${page.total} stickers earned`),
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
        h('span', { class: 'help' }, `Week ${s.week} · ${SLOT_KIND[s.kind] || 'Step'}${s.optional ? ' · optional' : ''}`))))),
    acts(
      unplaced
        ? go(`Place “${unplaced.title}”`, () => { view.fresh = unplaced.ref; app.render(true); })
        : go('Back to journey', () => app.close()),
      prev && or(`Page ${prev.num}: ${bossName(prev)}`, () => app.open({ name: 'album', actId: prev.actId })),
      next && or(`Page ${next.num}: ${bossName(next)}`, () => app.open({ name: 'album', actId: next.actId })),
    ),
  ], { back: unplaced ? 'Back' : null, act: boss.num, play: false, cls: 'p-long p-album' });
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
  const b7 = app.bosses().find((b) => b.num === 7) || app.boss();
  const scene = creatureScene(anatomy(app, b7), daily(app, b7));
  const apps = applicationsSection(app, state);

  if (!p) {
    return split(app, scene, [
      title('Interview'),
      h('p', { class: 'lead' }, 'Your interview profile is not in prep-data yet. Add profile.json and sync.'),
      designTopics(app, state),
      apps,
    ], { act: 7, play: false, cls: 'p-today p-long p-interview' });
  }

  const allDrills = drillList(p);
  const due = allDrills.filter((d) => { const r = state.reviews.get(d.ref); return r && r.due <= app.today; }).length;
  const unseen = allDrills.filter((d) => !state.reviews.has(d.ref)).length;
  const openStories = (p.questions || []).filter((q) => !state.stories.has(q.id)).length;
  const steps = new Map(allSteps(app.content).map((s) => [s.id, s]));
  const riskOrder = { high: 0, med: 1 };
  const myStories = [...state.stories].filter(([id]) => !String(id).startsWith('design:'));

  return split(app, scene, [
    title('Interview'),
    h('p', { class: 'lead' }, due > 0
      ? `${due} ${due === 1 ? 'answer is' : 'answers are'} due back today${unseen ? `, ${unseen} new` : ''}.`
      : `0 answers due today · ${unseen} ${unseen === 1 ? 'question' : 'questions'} ready to drill.`),
    acts(
      go(due > 0 ? `Drill me (${due} due)` : 'Drill me', () => app.open({ name: 'drill', seen: new Set() })),
      or(openStories > 0 ? `Tell a story (${openStories} left)` : 'Tell a story', () => app.open({ name: 'story', passed: new Set() })),
    ),
    p.pitch30 && h('section', {},
      h('h2', {}, 'Your 30 seconds'),
      h('div', { class: 'paper' }, p.pitch30),
      p.pitch2min && fold('pitch', false, {}, 'Two-minute version', h('p', {}, p.pitch2min))),
    (p.strengths || []).length > 0 && h('section', {},
      h('h2', {}, 'Strengths'),
      p.strengths.map((s, i) => fold(`s${i}`, false, { class: 'lib-fold' }, s.claim, h('p', {}, s.evidence)))),
    (p.gaps || []).length > 0 && h('section', {},
      h('h2', {}, 'Gaps to close'),
      [...p.gaps].sort((a, b) => (riskOrder[a.risk] ?? 2) - (riskOrder[b.risk] ?? 2)).map((g, i) =>
        fold(`g${i}`, false, { class: 'lib-fold' },
          [h('span', {}, g.gap), g.risk === 'high' && h('span', { class: 'count' }, 'asked often')],
          h('p', {}, g.why),
          h('ul', { class: 'plain' }, (g.fixStepIds || []).filter((id) => steps.has(id)).map((id) =>
            h('li', {}, `${state.stepDone.has(id) ? '✓ Closed' : `Week ${steps.get(id).week}`}: ${steps.get(id).title}`)))))),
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
  ], { act: 7, play: false, cls: 'p-today p-long p-interview' });
}

// ---------- settings ----------
export const syncLabel = (status) => SYNC_LABELS[status];
let confirmingLeave = false;
export const resetPagesUi = () => { addingApp = false; confirmingLeave = false; };

export function settingsView(app) {
  const state = app.plan().state, boss = app.boss();
  const scene = creatureScene(anatomy(app, boss), { ...daily(app, boss), still: true });
  const hours = h('input', { id: 'hours', type: 'number', min: 1, max: 80, inputmode: 'numeric',
    value: state.settings.hoursPerWeek || app.content.hoursPerWeek || 20,
    oninput: () => { hours.removeAttribute('aria-invalid'); error.textContent = ''; note.textContent = ''; } });
  const theme = h('select', { id: 'theme', onchange: (e) => {
    app.add('setting', { key: 'theme', value: e.target.value }); app.theme(e.target.value);
  } }, [['system', 'Same as device'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) =>
    h('option', { value: v, selected: v === (local.get('prep.theme') || 'system') }, l)));
  const note = h('p', { class: 'help', role: 'status' });
  const error = h('p', { class: 'need', role: 'alert' });

  return split(app, scene, [
    title('Settings'),
    h('form', { id: 'hours-form', class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const n = Number(hours.value);
      if (!(n >= 1 && n <= 80)) {
        error.textContent = 'Pick between 1 and 80 hours.';
        hours.setAttribute('aria-invalid', 'true');
        hours.focus();
        return;
      }
      app.add('setting', { key: 'hoursPerWeek', value: n });
      note.textContent = 'Hours saved.';
    } },
    h('label', { for: 'hours' }, 'Hours a week'),
    hours,
    error,
    note,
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
    acts(
      btn('Save hours', null, 'go', { type: 'submit', form: 'hours-form' }),
      or('Sync now', async () => { note.textContent = 'Syncing…'; await app.sync(); note.textContent = syncLabel(store.status); }),
      or('Export data (.json)', () => {
        const blob = new Blob([JSON.stringify({ events: app.events(), content: app.content, profile: app.profile }, null, 2)], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `prep-export-${app.today}.json` });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }),
      !confirmingLeave && or('Disconnect this device', () => { confirmingLeave = true; app.render(); }),
    ),
  ], { play: false, cls: 'p-settings' });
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
  ], { act: boss.num || 1, play: false, cls: 'p-connect' });
}
