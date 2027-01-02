// The Roadmap: where everything stands. The path of bosses, the map of what you understand, and the library.
import { allSteps, diffDays, milestones, shortDay, stepMissions } from './engine.js';
import { PR_STATES, album, paperShelf, prFromLink, prRows, problemNote } from './logic.js';
import { btn, h, link } from './dom.js';
import { local } from './store.js';
import { A } from './art.js';
import { bar, bossName, count, hoursMinutes, kindOf, mark, nb, rich, status, statusWord } from './look.js';
import { openLabel } from './play.js';
import { bossArt, go, or, sheet, title } from './shell.js';

const opened = new Set();
let watch = null;

/** A <details> that remembers how the reader left it across redraws. */
export function fold(key, open, attrs, summary, ...body) {
  const is = opened.has(`+${key}`) || (open && !opened.has(`-${key}`));
  return h('details', { ...attrs, 'data-key': `fold-${key}`, open: is, ontoggle: (e) => {
    opened.delete(`+${key}`); opened.delete(`-${key}`);
    if (e.target.open !== !!open) opened.add(`${e.target.open ? '+' : '-'}${key}`);
  } }, h('summary', { 'data-key': `sum-${key}` }, summary), body);
}
/** A share of the course in words: small ones keep one decimal, so a step never reads "0%". */
const share = (w) => (w >= 10 ? `${Math.round(w)}%` : w >= .1 ? `${Math.round(w * 10) / 10}%` : 'under 0.1%');
const weight = (x) => x.weight > 0 && `${share(x.weight)} of the course time`;
const level = (x) => x.importance?.level;
const join = (...list) => list.filter(Boolean).join(', ');

// ---------- one step ----------
/** Lines a tired evening skipped. They stay visible, and nobody has to fill them in. */
const skippedLines = (app, id) => app.events().filter((e) => e.type === 'block_done' && e.lineSkipped && String(e.ref).startsWith(`${id}#`)).length;

function stepRow(app, s, raw) {
  const state = app.plan().state, done = state.stepDone.get(s.id), here = s.status === 'now', added = !!state.settings[`add:${s.id}`], skipped = skippedLines(app, s.id);
  const slip = state.stickers.get(s.id);
  return h('li', { class: `step is-${s.status}`, 'data-here': here, 'aria-current': here ? 'step' : null },
    fold(`st-${s.id}`, false, {}, [status(s.status),
      h('span', { class: 's-t' }, s.no && h('span', { class: 's-no' }, `${s.no}. `), s.title, here && [' ', h('span', { class: 'here-tag' }, 'You are here')], s.status === 'next' && [' ', h('span', { class: 'next-tag' }, 'Next')]),
      h('span', { class: 's-m' }, join(kindOf(s), hoursMinutes(s.minutes), s.optional && (added ? 'optional, added' : 'optional')))],
    h('div', { class: 's-body' },
      s.deliverable && h('p', {}, h('b', {}, 'You make: '), rich(s.deliverable)),
      (weight(s) || level(s)) && h('p', { class: 'help' }, `${join(level(s), weight(s))}.${s.importance?.why ? ` ${s.importance.why}` : ''}`),
      here && s.blocksDone > 0 && h('p', { class: 'help' }, `${s.blocksDone} of ${s.blocks} parts done.`),
      done?.proof && h('p', { class: 'help' }, `Proof: ${done.proof}`),
      done?.explain && h('p', { class: 'help' }, `From memory: ${done.explain}`),
      done && raw?.check && h('details', {}, h('summary', {}, 'Check your answer'), h('p', {}, rich(raw.check))),
      skipped > 0 && h('p', { class: 'help' }, `${count(skipped, 'short line')} skipped. That is fine.`),
      h('div', { class: 'row' },
        raw?.resource?.url && link(raw.resource.url, openLabel(raw.resource, s.kind), { class: 'or' }),
        raw?.visual && or('See how it works', () => app.open({ name: 'picture', visual: raw.visual }), { 'aria-label': `See how it works: ${s.title}` }),
        !done && or('Prove this step', () => app.open({ name: 'prove', mission: { ...stepMissions(raw).at(-1), week: raw.week } }), { 'aria-label': `Prove ${s.title}` }),
        done && done.day && or(slip ? 'Move its sticker' : 'Place its sticker', () => app.open({ name: 'album', actId: raw.act, fresh: s.id }), { 'aria-label': `Sticker for ${s.title}` }),
        done && or('Undo the proof', () => { app.add('step_undo', { ref: s.id }); app.render(); }, { 'aria-label': `Undo the proof: ${s.title}` }),
        s.optional && !done && or(added ? 'Take it off my plan' : 'Add it to my plan', () => { app.add('setting', { key: `add:${s.id}`, value: !added }); app.render(); }, { 'data-key': `q-${s.id}` })))));
}

// ---------- one boss ----------
function stageBlock(app, act, w, raw, quest) {
  return fold(`w-${act.id}-${w.num}`, w.status === 'now', { class: `stage-fold is-${w.status}` },
    [status(w.status), h('span', { class: 'g-t' }, `Stage ${w.num}: ${w.title}`), h('span', { class: 'count' }, `${w.done} of ${w.total}`)],
    h('ol', { class: 'step-list' }, w.steps.map((s) => stepRow(app, s, raw.get(s.id)))),
    quest && h('div', { class: 'quest-row' }, !quest.fight
      ? h('p', { class: 'help' }, quest.won ? `Mini-quest won: ${quest.title}` : `Mini-quest: ${quest.title}. It is won when every step here is proved.`)
      : or(`Fight: ${quest.fight.name || quest.title}${quest.won ? ', won' : `, ${quest.met} of ${quest.total} proved`}`, () => app.open({ name: 'quest', questId: quest.id }))));
}

function bossRow(app, act, raw) {
  const boss = app.bosses().find((b) => b.actId === act.id), state = app.plan().state, now = act.status === 'now', page = album(app.content, state, act.id);
  const name = bossName(act), met = act.fight?.met || 0, goals = act.fight?.total || 0;
  const saved = state.settings[`hook:${boss.id}`], hook = [saved, boss.hook].find((x) => x && !/\b[XYZ]\b/.test(x));
  const waiting = act.counted === false && !act.started, after = app.content.acts.find((a) => a.id === act.id)?.after;
  return h('li', { class: `cut boss is-${act.status}` },
    fold(act.id, now, {}, [
      h('span', { class: 'mini' }, bossArt(boss, { shape: act.status === 'later', label: '' })),
      h('span', { class: 'b-who' },
        h('span', { class: 'b-name' }, `${act.num}. ${name}`),
        h('span', { class: 'b-line' }, h('span', { class: `tag is-${act.status}` }, act.fight?.beaten ? 'Beaten' : act.fight?.open ? 'Fight is open' : statusWord(act.status)),
          h('span', { class: 'help' }, join(weight(act), level(act), act.counted === false && 'counts on its own'))),
        bar(act.pct, act.partial || 0, ''),
        h('span', { class: 'b-nums' }, `${act.done} of ${act.total} steps`, h('span', { class: 'hours' }, act.hoursLeft > 0 ? nb(`about ${act.hoursLeft} h of work left`) : '')))],
    h('div', { class: 'b-body' },
      waiting && h('div', {}, h('p', { class: 'help' }, 'This boss comes after the main course. It has its own bar and never changes the course total.'),
        or('Start this boss', () => { app.add('setting', { key: `start:${act.id}`, value: true }); app.render(); })),
      act.weeks.map((w) => stageBlock(app, act, w, raw, w.quest)),
      fold(`fight-${act.id}`, !!act.fight?.open && !act.fight?.beaten, { class: 'stage-fold' },
        [status(act.fight?.beaten ? 'done' : act.fight?.open ? 'now' : 'later'), h('span', { class: 'g-t' }, 'The fight'), h('span', { class: 'count' }, `${met} of ${goals}`)],
        h('p', { class: 'help' }, act.fight?.beaten ? 'Beaten.' : act.fight?.open ? 'Open now.' : act.fight?.opensAfter ? `Opens after “${act.fight.opensAfter.title}”.` : 'Opens when every step is proved.'),
        h('ul', { class: 'goal-list' }, boss.criteria.map((c) => h('li', {}, status(c.met ? 'done' : 'open'), h('span', {}, c.label)))),
        act.fight?.open && !act.fight?.beaten && or('Go to the fight', () => app.open({ name: 'boss' })),
        act.fight?.beaten && or('See the trophy', () => app.open({ name: 'hit', label: `${name} is beaten.`, boss, falling: 0, still: true }))),
      after && act.fight?.beaten && h('div', { class: 'quest-row' }, h('p', {}, h('b', {}, `${after.title}. `), after.text)),
      h('div', { class: 'row' },
        or(`Sticker album, ${page.earned} of ${page.total}`, () => app.open({ name: 'album', actId: act.id }), { 'aria-label': `Sticker album of ${name}` })),
      (boss.brief || boss.shipFirst || hook || act.importance?.why) && fold(`about-${act.id}`, false, {}, 'About this boss',
        h('div', { class: 's-body' }, boss.brief && h('p', {}, boss.brief), act.importance?.why && h('p', {}, h('b', {}, `${act.importance.level}: `), act.importance.why),
          boss.shipFirst && h('p', {}, h('b', {}, 'Ship first: '), boss.shipFirst), hook && h('p', {}, h('b', {}, 'What you can say after: '), hook))))));
}

// ---------- jump to the marked step ----------
function jump() {
  const at = () => document.querySelector('[data-here]');
  const button = go('Jump to where I am', () => {
    const el = at(); if (!el) return;
    for (let d = el.parentElement.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    el.scrollIntoView({ block: 'center', behavior: A.reduced() ? 'auto' : 'smooth' });
    el.querySelector('summary').focus({ preventScroll: true });
  }, { class: 'btn go jump', hidden: true });
  watch?.disconnect();
  queueMicrotask(() => { const el = at(); if (!el) return; button.hidden = false;
    watch = new IntersectionObserver(([e]) => { button.hidden = e.isIntersecting; }, { rootMargin: '-64px 0px -60px 0px', threshold: .9 }); watch.observe(el); });
  return h('div', { class: 'jump-line' }, button);
}

// ---------- the two views ----------
const views = (app, now) => app.progress().skills?.length > 0 && h('nav', { class: 'views', 'aria-label': 'Roadmap views' },
  [['roadmap', 'The path'], ['skills', 'What you understand']].map(([id, label]) => h('a', { href: `#${id}`, 'aria-current': now === id ? 'page' : null }, label)));

function total(app) {
  const { overall } = app.progress();
  return h('div', { class: 'total' }, h('p', { class: 'big-count' }, h('b', {}, `${overall.done} of ${overall.total}`), ' steps proved', h('span', { class: 'pct' }, `${overall.pct}% of the work`)),
    bar(overall.pct, 0, `${overall.pct}% of the course work proved`, 'big'),
    h('p', { class: 'help hours' }, overall.hoursLeft > 0 ? nb(`About ${overall.hoursLeft} h of work left`) : 'The main course is finished.'));
}

/** The course changed: said for one week after it is first seen on this device. */
function redrawn(app) {
  if (!app.content.bossMap) return false;
  const since = local.get('prep.redrawn'); if (!since) local.set('prep.redrawn', app.today);
  return !since || diffDays(since, app.today) < 7;
}

export function roadmapView(app) {
  const p = app.progress(), raw = new Map(allSteps(app.content).map((s) => [s.id, s]));
  return sheet(app, [
    title('Roadmap'), total(app),
    redrawn(app) && h('p', { class: 'help' }, 'The bosses were redrawn. Everything you proved is still here.'),
    views(app, 'roadmap'),
    h('ol', { class: 'bosses' }, p.acts.map((a) => bossRow(app, a, raw))),
    h('section', { class: 'library' }, h('h2', {}, 'Library'), papers(app), coding(app), openSource(app), outside(app), earlier(app)),
    p.here?.stepId && jump(),
  ], { cls: 'p-road' });
}

// ---------- what you understand ----------
/* Depth is the shape: a big cut piece you build, a round one you measure, a folded slip you read about. */
const SHAPE = { build: [[50, 2], [72, 12], [95, 20], [92, 48], [99, 74], [76, 88], [52, 98], [27, 90], [4, 80], [9, 52], [2, 26], [26, 14]], measure: A.oval(50, 50, 39, 39, 0, 14), read: [[20, 24], [66, 20], [82, 36], [80, 78], [22, 81]] };
const DEPTH = { build: 'Build it yourself', measure: 'Measure it', read: 'Read about it' };
let uid = 0;
function blob(s, here) {
  const d = A.P(A.jit(SHAPE[s.depth] || SHAPE.read, 5, s.id.length * 7 + s.name.length)), f = s.total ? s.done / s.total : 0, id = `bl${uid += 1}`, full = f >= 1;
  return mark('-4 -4 108 108', `<clipPath id="${id}"><path d="${d}"/></clipPath><path class="b0" d="${d}"/>${f > 0 ? `<g clip-path="url(#${id})"><path class="b1" d="M-5 ${100 - f * 100}Q25 ${94 - f * 100} 50 ${100 - f * 100}T105 ${100 - f * 100}V110H-5Z"/></g>` : ''}<path class="b2${f ? '' : ' none'}" d="${d}"/>${full ? '<path class="b3" d="M30 52l14 14l27-31"/>' : ''}${here ? '<path class="b4" d="M34 -2h32l-16 22z"/>' : ''}`, 'blob');
}
/** Skills hang on ropes, in the order they are met. Every row reads left to right, like a line of text. */
let watching = [];
function trail(app, list, hereId, act) {
  const ol = h('ol', { class: 'trail' }, list.map((s) => h('li', { 'aria-current': hereId === s.id ? 'step' : null },
    h('button', { type: 'button', class: `skill is-${s.status}`, 'data-key': `sk-${s.id}`, onclick: () => app.open({ name: 'skill', id: s.id }) },
      blob(s, hereId === s.id), h('span', { class: 'k-n' }, s.name),
      h('span', { class: 'sr' }, `. ${DEPTH[s.depth] || ''}. ${s.done} of ${s.total} steps proved.`),
      hereId === s.id && h('span', { class: 'k-h' }, 'You are here')))));
  const box = h('div', { class: 'trail-box' }, ol);
  const lay = () => {
    const w = box.clientWidth; if (!w) return;
    const cols = Math.max(2, Math.min(list.length, Math.floor(w / (w < 500 ? 104 : 132)))), cw = w / cols, pts = [];
    ol.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    [...ol.children].forEach((li, i) => { const r = Math.floor(i / cols), c = i % cols; li.style.gridRow = r + 1; li.style.gridColumn = c + 1; });
    [...ol.children].forEach((li) => { const b = li.querySelector('.blob'), q = b.getBoundingClientRect(), o = box.getBoundingClientRect(); pts.push([q.x - o.x + q.width / 2, q.y - o.y + q.height / 2]); });
    box.querySelector('.rope')?.remove();
    if (pts.length < 2) return;
    const mid = (r) => pts[r * cols][1]; // a new row comes in from the edge, as the last one went out
    const stop = list.findIndex((s) => !s.done), last = (stop < 0 ? list.length : stop) - 1, path = (a) => a.map((q, i) => { if (!i) return `M${q}`; const v = a[i - 1], down = i % cols === 0; return down ? `L${w} ${v[1]}M0 ${mid(i / cols)}L${q}` : `Q${(q[0] + v[0]) / 2} ${(q[1] + v[1]) / 2 + 9} ${q}`; }).join('');
    box.prepend(A.svg(`0 0 ${w} ${box.clientHeight}`, `<path class="r0" d="${path(pts)}"/>${last > 0 ? `<path class="r1" d="${path(pts.slice(0, last + 1))}"/>` : ''}`, { class: 'rope' }));
  };
  const size = new ResizeObserver(lay); size.observe(box); watching.push(size);
  return h('section', { class: 'cut ground', 'aria-label': `Skills from ${bossName(act)}` }, h('div', { class: 'top' }, h('h2', {}, `${act.num}. ${bossName(act)}`), h('span', { class: 'count' }, `${list.filter((s) => s.total > 0 && s.done >= s.total).length} of ${list.length} understood`)), box);
}

export function skillsView(app) {
  watching.forEach((o) => o.disconnect()); watching = [];
  const p = app.progress(), list = p.skills || [], open = (s) => s.done < s.total;
  const order = p.acts.flatMap((a) => a.weeks.flatMap((w) => w.steps.map((s) => s.id))), from = Math.max(0, order.indexOf(p.here?.stepId));
  // Where you are: the skill of this step, or else the first one a coming step will teach.
  const here = list.find((s) => s.here && open(s)) || order.slice(from).map((id) => list.find((s) => open(s) && s.steps.includes(id))).find(Boolean);
  // Along the rope in the order the steps come, not the order of the file.
  const at = new Map(order.map((id, i) => [id, i])), met = (s) => Math.min(...s.steps.map((id) => at.get(id) ?? 1e9), 1e9);
  const known = list.filter((s) => s.total > 0 && s.done >= s.total).length;
  return sheet(app, [
    title('What you understand'),
    h('p', { class: 'lead' }, known ? `${known} of ${count(list.length, 'idea')} proved by your own work. The rest fill in step by step.` : `${count(list.length, 'idea')}. Each one fills in as you prove its steps.`),
    views(app, 'skills'),
    h('ul', { class: 'legend' }, Object.entries(DEPTH).map(([k, v]) => h('li', {}, mark('-4 -4 108 108', `<path class="b2" d="${A.P(SHAPE[k])}"/>`, 'blob'), v))),
    p.acts.map((a) => [a, list.filter((s) => s.actId === a.id).sort((x, y) => met(x) - met(y))]).filter(([, l]) => l.length).map(([a, l]) => trail(app, l, here?.id, a)),
  ], { cls: 'p-skills' });
}

/** One skill: what it is in plain words, its picture, and the steps that prove it. */
export function skillView(app, view) {
  const p = app.progress(), s = p.skills?.find((x) => x.id === view.id);
  if (!s) { queueMicrotask(() => app.close()); return h('div'); } // the course changed under it
  const steps = new Map(p.acts.flatMap((a) => a.weeks.flatMap((w) => w.steps.map((x) => [x.id, { ...x, boss: bossName(a) }]))));
  return sheet(app, [
    title(s.name), h('p', { class: 'lead' }, s.plain),
    h('p', { class: 'help' }, `${DEPTH[s.depth]}.${s.level ? ` ${s.level}${s.why ? `: ${s.why}` : '.'}` : ''}`),
    s.visual && pictureBox(s.visual),
    h('section', { class: 'cut' }, h('div', { class: 'top' }, h('h2', {}, 'Proved by'), h('span', { class: 'count' }, `${s.done} of ${s.total}`)),
      h('ul', { class: 'goal-list' }, s.steps.map((id) => steps.get(id)).filter(Boolean).map((x) => h('li', {}, status(x.status), h('span', {}, x.title, h('span', { class: 'help' }, ` ${x.boss}`)))))),
  ], { back: 'Back', cls: 'p-skill' });
}

// ---------- pictures ----------
let styled = null;
const styles = () => (styled ||= new Promise((done, fail) => { document.head.append(h('link', { rel: 'stylesheet', href: 'visuals.css', onload: done, onerror: () => { styled = null; fail(new Error('styles')); } })); }));
/** The drawing for one idea. Its code and styles are loaded the first time one is opened. */
function pictureBox(id, heading = null) {
  const box = h('div', { class: 'cut picture' }, h('p', { class: 'help', role: 'status' }, 'Loading the picture'));
  Promise.all([import('./visuals.js'), styles()]).then(([v]) => {
    const el = v.has(id) && v.visual(id, { reduced: A.reduced() });
    if (!el) throw new Error('missing');
    if (heading) heading.textContent = v.title?.(id) || heading.textContent;
    box.replaceChildren(el);
  }).catch(() => { box.replaceChildren(h('p', { class: 'help' }, 'This picture could not be loaded. Check your connection and open it again.')); });
  return box;
}
export function pictureView(app, view) {
  const heading = title('How it works');
  return sheet(app, [heading, pictureBox(view.visual, heading)], { back: 'Back', cls: 'p-picture' });
}

// ---------- library ----------
function papers(app) {
  const plan = app.plan(), list = paperShelf(app.content, plan.state, app.today, plan.week);
  return list.length > 0 && fold('papers', false, { class: 'lib' }, [h('span', {}, 'Papers'), h('span', { class: 'count' }, `${list.filter((p) => p.done).length} of ${list.length} read`)],
    h('ul', { class: 'lib-list' }, list.map((p) => h('li', {}, p.mission ? or(p.title, () => app.start(p.mission)) : link(p.url, p.title, { class: 'link-hit' }),
      h('span', { class: 'help' }, p.done ? 'done' : join(hoursMinutes(p.minutes), p.mustRead && p.unlocked && 'must read', p.note))))));
}
function coding(app) {
  const all = app.content.dsa || [], state = app.plan().state, groups = Map.groupBy ? Map.groupBy(all, (p) => p.pattern) : all.reduce((m, p) => m.set(p.pattern, [...(m.get(p.pattern) || []), p]), new Map());
  const solved = (p) => (state.dsa.get(p.id) || []).some((a) => a.result !== 'failed');
  return all.length > 0 && fold('dsa', false, { class: 'lib' }, [h('span', {}, 'Coding problems'), h('span', { class: 'count' }, `${all.filter(solved).length} of ${all.length} solved`)],
    h('p', { class: 'help' }, 'Your plan brings one a day. You can also pick any of them now.'),
    [...groups].map(([pattern, list]) => { const done = list.filter(solved).length, name = pattern.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/^Dp (\d)d/, 'DP $1D');
      return fold(`dsa-${pattern}`, false, { class: 'lib in' }, [h('span', {}, name), h('span', { class: 'count' }, `${done} of ${list.length}`)],
        h('ul', { class: 'lib-list' }, list.map((p) => h('li', {}, or(p.title, () => app.startDsa(p)), h('span', { class: 'help' }, problemNote(p, state, app.today)))))); }));
}
function openSource(app) {
  const state = app.plan().state, rows = prRows(state), merged = rows.filter((p) => p.state === 'merged').length;
  const clear = () => { url.removeAttribute('aria-invalid'); error.textContent = ''; };
  const url = h('input', { id: 'pr-url', type: 'url', autocomplete: 'off', placeholder: 'https://github.com/owner/repo/pull/1', oninput: clear }), name = h('input', { id: 'pr-title', type: 'text', autocomplete: 'off' }), error = h('p', { class: 'need', role: 'alert' });
  return fold('oss', false, { class: 'lib' }, [h('span', {}, 'Open source pull requests'), h('span', { class: 'count' }, `${merged} of ${rows.length} merged`)],
    rows.length > 0 && h('ul', { class: 'oss-list' }, rows.map((p) => h('li', {}, h('div', {}, link(p.url, p.title, { class: 'link-hit' }), h('span', { class: 'help' }, ` ${p.repo} #${p.number}`)),
      h('select', { 'aria-label': `State of ${p.title}`, 'data-key': `pr-${p.ref}`, onchange: (e) => { app.add('pr', { ref: p.ref, repo: p.repo, number: p.number, title: p.title, url: p.url, state: e.target.value }); app.render(); } },
        PR_STATES.map((s) => h('option', { value: s, selected: s === p.state }, s)))))),
    h('form', { class: 'stack', novalidate: true, onsubmit: (e) => { e.preventDefault();
      const fields = prFromLink(url.value, name.value, state);
      if (!fields) { error.textContent = 'Paste a full GitHub pull request link.'; url.setAttribute('aria-invalid', 'true'); url.focus(); return; }
      url.value = ''; name.value = ''; app.add('pr', fields); app.render(); } },
    h('label', { for: 'pr-url' }, 'Add a pull request link'), url, h('label', { for: 'pr-title' }, 'Title (optional)'), name, error, btn('Save pull request', null, 'pick', { type: 'submit' })));
}
/** Real dates set by other people. Optional, and only here. */
function outside(app) {
  const list = milestones(app.content, app.plan().state).filter((m) => m.outside);
  return list.length > 0 && fold('dates', false, { class: 'lib' }, [h('span', {}, 'Outside dates, optional'), h('span', { class: 'count' }, `${list.length}`)],
    h('ul', { class: 'lib-list' }, list.map((m) => h('li', {}, m.url ? link(m.url, m.title, { class: 'link-hit' }) : h('b', {}, m.title), h('span', { class: 'help' }, `${join(shortDay(m.date), m.on && 'done')}${m.why ? `. ${m.why}` : ''}`),
      or(m.on ? 'Mark as not done' : 'Mark as done', () => { app.add('milestone', { ref: m.id, on: !m.on }); app.render(); }, { 'aria-label': `${m.on ? 'Mark as not done' : 'Mark as done'}: ${m.title}` })))));
}
/** Work from the older course that no boss needs now. It stays as done. */
function earlier(app) {
  const state = app.plan().state, list = (app.content.retired || []).filter((s) => state.stepDone.has(s.id));
  return list.length > 0 && fold('earlier', false, { class: 'lib' }, [h('span', {}, 'Earlier work, kept'), h('span', { class: 'count' }, `${list.length}`)], h('ul', { class: 'goal-list' }, list.map((s) => h('li', {}, status('done'), h('span', {}, s.title)))));
}
