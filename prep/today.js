import { planDay, recallRound } from './engine.js';
import { mixLine } from './logic.js';
import { btn, h } from './dom.js';
import { local } from './store.js';
import { anatomy, artNum, bar, bossName, clockIn, count, daily, hoursMinutes, kindOf, pieces, rich, shortTitle, startLabel, status } from './look.js';
import { elapsed } from './play.js';
import { creatureScene } from './scene.js';
import { go, or, patch, sheet, title } from './shell.js';

const TIMES = [[15, '15 min'], [60, '1 h'], [120, '2 h']];
let changing = false;
export const resetTodayUi = () => { changing = false; };

/** The creature today. What was finished since it was last drawn here drops off now. */
export function beast(app, boss, { sleep = false } = {}) {
  const body = anatomy(app, boss);
  const scene = creatureScene(body, { ...daily(app, boss), sleep });
  const seen = local.get('prep.seen', {}), was = seen[boss.id];
  local.set('prep.seen', { ...seen, [boss.id]: { face: body.face, steps: body.steps.map((s) => [s.done ? 1 : 0, s.cut]) } });
  scene.play = () => (was && !sleep ? scene.since(was) : null);
  return scene;
}

/** Which boss, which stage, which step, and how full the bar is. Every number comes from progress(). */
export function whereCard(app, { linked = true } = {}) {
  const { here, overall, acts } = app.progress(), act = acts.find((a) => a.id === here?.actId);
  if (!act) return null;
  const name = `Boss ${here.actNum} of ${here.acts}: ${bossName(act)}`;
  return h('section', { class: 'cut where-card', 'aria-label': 'Where you are' },
    h('p', { class: 'w-boss' }, linked ? h('a', { href: '#roadmap' }, name) : name),
    here.fight ? linked && h('p', {}, or('The fight is open. Start now, or tomorrow.', () => app.open({ name: 'boss' }))) : h('p', { class: 'w-step' }, `Stage ${here.week} of ${here.weeks}, step ${here.stepNo} of ${here.steps}`),
    bar(act.pct, here.partial, `This boss: ${act.done} of ${act.total} steps proved`, 'big'),
    h('p', { class: 'w-all' }, bar(overall.pct, 0, 'Whole course', 'thin'), h('span', {}, act.counted === false ? `Main course: ${overall.done} of ${overall.total} steps. This boss counts on its own.` : `${overall.done} of ${overall.total} steps in the whole course`)));
}

function timeForm(app, plan) {
  const usual = app.usualMinutes(), now = plan.minutes, list = [...TIMES.filter(([m]) => m !== usual), [usual, `Usual, ${hoursMinutes(usual)}`]];
  const known = list.some(([m]) => m === now);
  const own = h('input', { id: 'own-time', type: 'number', min: 15, max: 720, step: 5, inputmode: 'numeric', value: known ? '' : now,
    oninput: () => { own.removeAttribute('aria-invalid'); error.textContent = ''; form.querySelectorAll('[name=time]').forEach((r) => { r.checked = false; }); } });
  const error = h('p', { class: 'need', role: 'alert' });
  const form = h('form', { class: 'plan', id: 'plan', novalidate: true, onsubmit: (e) => {
    e.preventDefault();
    const n = Number(own.value) || Number(new FormData(form).get('time'));
    if (!(n >= 15 && n <= 720)) { error.textContent = 'Pick at least 15 minutes, at most 12 hours.'; own.setAttribute('aria-invalid', 'true'); own.focus(); return; }
    changing = false; app.add('day_plan', { minutes: n }); app.render(true);
  } },
  h('fieldset', {}, h('legend', {}, 'Time today, breaks included'), h('div', { class: 'choices' }, list.map(([m, label]) =>
    h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'time', value: m, checked: known && m === now, onchange: () => { own.value = ''; } }), h('span', {}, label))))),
  h('div', { class: 'own' }, h('label', { for: 'own-time' }, 'Or type minutes'), own), error,
  h('div', { class: 'row' }, btn('Use this time', null, 'or', { type: 'submit' }), or('Keep it as it is', () => { changing = false; app.render(); })));
  return form;
}

/** The first half of a long day is finished, and the second is not empty. */
const second = (plan) => { const rows = plan.list || [], one = rows.filter((r) => (r.half || 1) === 1); return plan.halves && one.length > 0 && one.length < rows.length && one.every((r) => r.status === 'done'); };
/** Would this day end after 22:30? */
const lateEnd = (plan) => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + plan.finishIn > 22 * 60 + 30; };

/** Today's rows. They only show: the one button is above. */
function checklist(app, plan, resume) {
  const num = artNum(app.boss()), rows = plan.list || [], half = (n) => rows.filter((r) => (r.half || 1) === n);
  const now = resume && rows.find((r) => r.status !== 'done' && (r.missions?.includes(resume.id) || (r.stepId && r.stepId === resume.stepId)));
  const row = (r) => {
    const state = r.status === 'done' ? 'done' : (now ? r === now : r.status === 'now') ? 'now' : 'open';
    const pips = r.pips?.length > 1 && r.pips, done = pips && pips.filter((x) => x.done).length;
    return h('li', { class: `item is-${state}` }, status(state), h('span', { class: 'i-t' }, r.title),
      pips && pieces(num, pips, `${done} of ${pips.length} parts done. `),
      h('span', { class: 'i-m' }, r.minutes > 0 && hoursMinutes(r.minutes)));
  };
  if (second(plan)) return [h('details', { class: 'past' }, h('summary', {}, `First half done, ${count(half(1).length, 'thing')}`), h('ul', { class: 'items' }, half(1).map(row))), h('ul', { class: 'items' }, half(2).map(row))];
  return plan.halves && half(2).length
    ? [h('ul', { class: 'items' }, half(1).map(row)), h('h3', {}, 'After a long break'), h('ul', { class: 'items' }, half(2).map(row))]
    : h('ul', { class: 'items' }, rows.map(row));
}

const fightLine = (app, boss) => boss.open && !boss.beaten && h('p', { class: 'fight-line' },
  or('The fight is open. Start now, or tomorrow.', () => app.open({ name: 'boss' })));

/** The end of the day. Also a sheet of its own, for stopping early. What was not done is never mentioned. */
export function doneView(app) {
  const held = app.timer(), started = held ? Math.floor(elapsed(held) / 60000) : 0;
  const plan = app.plan(), boss = app.boss(), p = app.progress(), did = (plan.list || []).filter((r) => r.doneMinutes > 0 || r.status === 'done'), next = p.next[0];
  const act = p.acts.find((a) => a.id === p.here?.actId), mine = new Set((act?.weeks || []).flatMap((w) => w.steps).filter((s) => !s.optional).map((s) => s.id));
  const proved = new Set(app.events().filter((e) => e.day === app.today && e.type === 'step_done' && mine.has(e.ref) && plan.state.stepDone.has(e.ref)).map((e) => e.ref)).size;
  const args = { events: app.events(), content: app.content, profile: app.profile, today: app.today };
  const more = plan.done && new Date().getHours() * 60 + new Date().getMinutes() < 22 * 60 + 30 && planDay({ ...args, extra: true }).queue.length > 0;
  return sheet(app, [
    title(did.length || started ? 'Done for today' : 'Nothing more today'),
    started > 0 && h('p', { class: 'started' }, h('b', {}, `${shortTitle(held.mission)}: `), `${held.mission.parts > 1 ? `part ${held.mission.part} ` : ''}started, ${hoursMinutes(started)}. Your time is kept.`),
    did.length > 0 && h('section', { class: 'cut' }, h('h2', {}, `${hoursMinutes(p.today.doneMinutes)} done`),
      h('ul', { class: 'items' }, did.map((d) => h('li', { class: 'item is-done' }, status('done'), h('span', { class: 'i-t' }, d.title), h('span', { class: 'i-m' }, (d.doneMinutes || d.minutes) > 0 && hoursMinutes(d.doneMinutes || d.minutes)))))),
    act && h('section', { class: 'cut' }, h('h2', {}, bossName(act)),
      h('p', {}, proved ? `From ${act.done - proved} to ${act.done} of ${act.total} steps today.` : `${act.done} of ${act.total} steps proved.`),
      bar(act.pct, act.partial || 0, `${act.done} of ${act.total} steps proved`, 'big'), fightLine(app, boss)),
    plan.state.notes.length > 0 && h('section', { class: 'cut' }, h('h2', {}, 'You parked these'), h('ul', { class: 'plain' }, plan.state.notes.map((t) => h('li', {}, t)))),
    (p.here?.stepTitle || next) && h('p', {}, h('b', {}, 'Next time: '), p.here?.stepTitle || next.title),
    h('div', { class: 'row' }, plan.queue.length > 0 ? or('Back to today', () => app.close()) : more && or('One more', () => app.oneMore())),
  ], { side: patch(beast(app, boss, { sleep: true })), cls: 'p-done' });
}

export function todayView(app) {
  const plan = app.plan(), boss = app.boss(), p = app.progress(), held = app.held(), resume = app.timer()?.mission;
  const first = resume || plan.queue[0];
  if (!first) return doneView(app);
  const scene = beast(app, boss), cards = first.kind === 'cards';
  // A day of 15 minutes keeps its word: an open block comes back as the part that fits.
  const left = held && Math.max(1, Math.ceil(held.mission.minutes - held.spent / 60000)), start = () => app.start(first);
  const round = cards ? recallRound({ cards: first.refs.map(app.card).filter(Boolean), forms: app.content.forms, today: app.today, state: plan.state }) : [];
  const touch = matchMedia('(max-width: 899px) and (pointer: coarse)').matches;
  const choice = resume ? null : touch ? plan.orTouch : plan.or, other = choice?.minutes <= plan.minutes ? choice : null;
  const late = lateEnd(plan) && plan.minutes > 60, hour = Math.ceil((p.today.doneMinutes + 60) / 5) * 5;
  const last = first.lastTime;
  const view = sheet(app, [
    whereCard(app),
    patch(scene, { 'aria-hidden': 'true' }),
    h('section', { class: 'cut now-card' },
      title(shortTitle(first)),
      cards ? h('p', {}, `${count(round.length, 'question')}, no notes. Say it, then check.`)
        : first.do ? h('p', { class: 'task' }, rich(first.do)) : first.endWith ? h('p', {}, h('b', {}, 'End with: '), rich(first.endWith)) : first.kind !== 'boss' && first.deliverable && first.kind !== 'learn' && h('p', { class: 'clip' }, h('b', {}, 'End with: '), rich(first.deliverable)),
      last && h('p', { class: 'last' }, h('b', {}, 'Last time you wrote: '), last),
      h('div', { class: 'do' }, go(held ? `Carry on, ${left}\u00a0min` : startLabel(first), start),
        other && or(`or: ${shortTitle(other)}, ${hoursMinutes(other.minutes)}`, () => app.start(other))),
      h('div', { class: 'row quiet' },
        plan.minutes > 15 && or('Only 15 minutes', () => { app.add('day_plan', { minutes: 15, more: true }); app.render(true); }),
        or('Stop for today', () => app.open({ name: 'done' })),
        !changing && or('Change time', () => { changing = true; app.render(); document.querySelector('#plan input')?.focus(); })),
      changing && timeForm(app, plan)),
    h('section', { class: 'list-card' },
      h('div', { class: 'top' }, h('h2', {}, !plan.halves ? 'Today' : second(plan) ? 'Today, second half' : 'Today, first half'), h('span', { class: 'count' }, [p.today.doneMinutes > 0 && `${hoursMinutes(p.today.doneMinutes)} done`, `${hoursMinutes(plan.plannedMinutes)} planned`].filter(Boolean).join(', '))),
      checklist(app, plan, resume),
      h('p', { class: 'help' }, `Finish about ${clockIn(plan.finishIn)} if you start now, breaks included.`,
        mixLine(plan) && ` ${mixLine(plan)}`),
      late && h('div', { class: 'row quiet' }, or('That is late. Make it 1 hour', () => { app.add('day_plan', { minutes: hour }); app.render(true); })),
    ),
    p.next.length > 0 && h('section', { class: 'next-card' }, h('h2', {}, 'After today'),
      h('ol', { class: 'plain' }, p.next.map((s) => h('li', {}, h('b', {}, s.title), h('span', { class: 'help' }, `${kindOf(s)}, ${hoursMinutes(s.minutes)}`))))),
  ], { cls: 'p-day' });
  queueMicrotask(() => scene.play());
  return view;
}
