import { nextMilestone, planDay, recallRound } from './engine.js';
import { bossLine, climbed, doneSummary, questLine, soonLine } from './logic.js';
import { btn, h } from './dom.js';
import { local } from './store.js';
import { anatomy, bossName, daily, errand, facts, hoursMinutes, kindOf, minutes, rich, shortTitle, time } from './look.js';
import { creatureScene } from './scene.js';
import { acts, go, or, split, title } from './shell.js';

const TIMES = [15, 60, 120, 240];
const ENERGY = [['Low', 'low'], ['OK', 'ok'], ['High', 'high']];
let changing = false;
export const resetTodayUi = () => { changing = false; };

/** The creature today. What was finished since it was last drawn here drops off now. */
export function beast(app, boss, { sleep = false } = {}) {
  const body = anatomy(app, boss), day = daily(app, boss), it = errand(app, boss, day.place);
  if (it?.ref) it.index = Math.max(0, body.steps.findIndex((s) => s.id === it.ref));
  const scene = creatureScene(body, { ...day, errand: it, sleep });
  const seen = local.get('prep.seen', {}), was = seen[boss.id];
  local.set('prep.seen', { ...seen, [boss.id]: { face: body.face, steps: body.steps.map((s) => [s.done ? 1 : 0, s.cut]) } });
  scene.play = () => (was && !sleep ? scene.since(was) : null);
  return { scene, it };
}

function dayLine(app, plan) {
  const left = plan.queue.reduce((n, m) => n + m.minutes, 0), n = plan.queue.length;
  if (!changing) {
    return h('p', { class: 'day' }, h('span', {}, `Today: ${n}\u00a0${n === 1 ? 'block' : 'blocks'}, ${hoursMinutes(left)}`),
      or('Change', () => { changing = true; app.render(); document.getElementById('plan')?.focus(); }, { 'aria-label': 'Change time or energy for today' }));
  }
  const now = plan.minutes, near = TIMES.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a));
  const choice = (name, value, label, on) => h('label', { class: 'choice' }, h('input', { type: 'radio', name, value, checked: on }), h('span', {}, label));
  return h('form', { class: 'plan', id: 'plan', tabindex: -1, onsubmit: (e) => {
    e.preventDefault(); const f = new FormData(e.currentTarget); changing = false;
    app.add('day_plan', { minutes: Number(f.get('time')), energy: f.get('energy') }); app.render(true);
  } },
  h('fieldset', {}, h('legend', {}, 'Time today'), h('div', { class: 'choices' }, TIMES.map((t) => choice('time', t, hoursMinutes(t), t === near)))),
  h('fieldset', {}, h('legend', {}, 'Energy'), h('div', { class: 'choices' }, ENERGY.map(([l, v]) => choice('energy', v, l, v === (plan.energy || 'ok'))))),
  btn('Use this plan', null, 'pick', { type: 'submit' }));
}

/** The end of the day. Also a sheet of its own, for stopping early. */
export function doneView(app) {
  const plan = app.plan(), boss = app.boss();
  const { built, tomorrow, canDoMore } = doneSummary({ events: app.events(), content: app.content, profile: app.profile, today: app.today, titles: app.titles() });
  const extraQueue = canDoMore ? planDay({ events: app.events(), content: app.content, profile: app.profile, today: app.today, extra: true }).queue : [];
  const pairedRead = extraQueue[0]?.kind === 'learn' || extraQueue[0]?.kind === 'paper';
  const { scene } = beast(app, boss, { sleep: true });
  return split(app, scene, [
    title(built.length ? 'Stop here. You are done.' : 'Nothing queued today'),
    h('p', { class: 'lead' }, built.length ? 'It is asleep. Nothing grows back overnight.' : 'It is asleep. You can be too.'),
    built.length > 0 && h('section', {}, h('h2', {}, 'Done today'), h('ul', { class: 'plain' }, built.map((t) => h('li', {}, t)))),
    plan.state.notes.length > 0 && h('section', {}, h('h2', {}, 'You parked these'), h('ul', { class: 'plain' }, plan.state.notes.map((t) => h('li', {}, t)))),
    tomorrow && h('section', {}, h('h2', {}, 'Tomorrow starts with'), h('p', {}, `${shortTitle(tomorrow)}. ${facts(tomorrow)}.`)),
    boss.open && !boss.beaten && h('p', {}, or(`The fight is open: ${boss.criteria.filter((c) => c.met).length} of ${boss.criteria.length} proved`, () => app.open({ name: 'boss' }))),
    h('div', { class: 'acts' }, h('div', { class: 'row' },
      plan.queue.length > 0 ? or('Back to today', () => app.close())
        : canDoMore && or(pairedRead ? 'One more (read + try), then stop' : 'One more, then stop', () => { app.oneMore(); }))),
  ], { mode: 'night', cls: 'p-today' });
}

export function todayView(app) {
  const plan = app.plan(), boss = app.boss(), resume = app.timer()?.mission;
  const queue = resume ? [resume, ...plan.queue.filter((m) => m.id !== resume.id)] : plan.queue;
  if (!queue.length) return doneView(app);
  const [first, ...rest] = queue, { scene, it } = beast(app, boss), cards = first.kind === 'cards';
  const round = cards && recallRound({ cards: first.refs.map(app.card).filter(Boolean), forms: app.content.forms, today: app.today, state: plan.state });
  const soon = nextMilestone(app.content, plan.state, app.today), start = () => app.start(first);
  const subject = (m) => m.stepId || m.paperId || m.questId || m.topicId || m.id;
  const other = resume ? null : [plan.alternative, plan.design, ...rest].find((m) =>
    m && subject(m) !== subject(first) && shortTitle(m) !== shortTitle(first)
    && m.kind !== 'prove' && !((m.kind === 'try' || m.kind === 'paper-try') && m.part > 1));
  const later = rest.filter((m) => m.id !== other?.id);
  const count = climbed(plan.state).length;
  return split(app, scene, [
    h('p', { class: 'where' }, h('a', { href: '#journey' }, bossName(boss)), h('span', {}, bossLine(boss))),
    title(cards ? `${round.length === 1 ? 'One question' : `${round.length} questions`} from memory` : shortTitle(first)),
    time(Math.min(1, first.minutes / 50), cards ? 'about 90 seconds' : first.small ? minutes(first.minutes) : facts(first)),
    cards ? h('button', { type: 'button', class: 'card', onclick: start }, h('span', { class: 'q' }, rich(round[0].front)))
      : (first.scope || first.why) && h('p', {}, rich(first.scope || first.why)),
    acts(go(resume ? 'Carry on' : cards ? 'Answer this one' : first.kind === 'boss' ? 'Go to the fight' : `Start: ${kindOf(first).toLowerCase()}, ${minutes(first.minutes)}`, start),
      other && or(`or: ${shortTitle(other)}, ${minutes(other.minutes)}`, () => app.start(other))),
    it && h('p', { class: 'errand' }, it.text),
    later.length > 0 && h('section', { class: 'after' }, h('h2', {}, 'After that'), h('ol', {}, later.slice(0, 3).map((m) => h('li', {}, h('b', {}, shortTitle(m)), h('span', {}, facts(m))))),
      later.length > 3 && h('p', { class: 'help' }, `and ${later.length - 3} more`)),
    h('div', { class: 'foot' }, dayLine(app, plan), count > 0 && h('p', {}, `${count} done already.`),
      boss.open && first.kind !== 'boss' && h('p', {}, or(`The fight is open: ${boss.criteria.filter((c) => c.met).length} of ${boss.criteria.length} proved`, () => app.open({ name: 'boss' }))),
      plan.quest && h('p', {}, or(plan.quest.won ? 'This week’s quest is won' : questLine(plan.quest), () => app.open({ name: 'quest', questId: plan.quest.id }))),
      soon && h('p', {}, soonLine(soon))),
  ], { cls: 'p-today' });
}
