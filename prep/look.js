// Shared look: the act's colours, small cut-paper marks, and what the scenes need to know about the course.
import { A } from './art.js';
import { DK, PAL } from './creatures.js';
import { art } from './stickers.js';
import { h } from './dom.js';
import { addDays, dayRng, diffDays, planDay, shortDay, stepMissions } from './engine.js';
import { vary } from './logic.js';

export { shortDay };

// ---------- colour ----------
const NIGHT = [null, '#4A2A55', '#7F2C3A', '#1C4A6E', '#6A2450', '#063F46', '#3F5212', '#14256F'];
const ROOT = document.documentElement;
const dark = () => (ROOT.dataset.theme ? ROOT.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
let worn = [1, 'day'];
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
/* The calm paper for lists and reading: the same in every act. Only the bar and the creature's patch wear the act. */
const CALM = { day: { g: '#E8E5EE', paper: '#FFFFFF', ink: '#25102B', soft: '#5A4C64', line: '#857890', track: '#DCD6E3' },
  lamp: { g: '#1E1330', paper: '#2F2246', ink: '#FFF6E4', soft: '#CDBFD8', line: '#9C8DAE', track: '#4A3B63' } };
/** Creatures and palettes exist for 1 to 7. A course may have any number of bosses, or name the creature it wants. */
export const artNum = (b) => { const c = Number(b?.creature); return c >= 1 && c <= 7 ? c : (((Number(b?.num) || 1) - 1) % 7) + 1; };
/** Dress the page for an act. mode: 'calm' (paper), 'day', 'focus' (the quieter tint) or 'night' (the closing scene). */
export function wear(num, mode = 'day') {
  worn = [num, mode];
  const p = PAL[num] || PAL[1];
  const lamps = mode === 'night' || dark();
  ROOT.dataset.mode = mode;
  if (mode === 'calm') {
    const c = CALM[lamps ? 'lamp' : 'day'];
    // The fill must stand out from the card and from its own track, whatever the act's papers are.
    const bar = [p.a, p.b, p.c, p.e, p.g].find((x) => [c.paper, c.track, c.g].every((y) => contrast(x, y) >= 3)) || c.ink;
    for (const [k, v] of Object.entries({ a: p.a, b: p.b, c: p.c, d: p.d, e: p.e, page: p.quiet, patch: lamps ? NIGHT[num] : p.g, bar,
      btn: lamps ? p.lamp : '#25102B', bt: lamps ? DK : '#FFF4D6', ...c })) ROOT.style.setProperty(`--${k}`, v);
    return;
  }
  const set = lamps ? { g: NIGHT[num] || NIGHT[1], ink: '#FFF6E4', btn: p.lamp, bt: DK }
    : { g: mode === 'focus' ? p.quiet : p.g, ink: p.ink, btn: p.btn, bt: p.bt };
  // The time strip and the bar lie straight on the act's ground here: the act's colour if it can be seen, else the ink.
  const track = light(set.ink) > .5 ? '#4A3B63' : '#DCD6E3', seen = (...on) => [p.a, p.b, p.c, p.d, p.e].find((x) => on.every((y) => contrast(x, y) >= 3)) || set.ink;
  for (const [k, v] of Object.entries({ a: p.a, b: p.b, c: p.c, d: p.d, e: p.e, page: lamps ? '#5B3D66' : p.quiet, track, bar: seen(track), time: seen(set.g), ...set })) ROOT.style.setProperty(`--${k}`, v);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => wear(...worn));
new MutationObserver(() => wear(...worn)).observe(ROOT, { attributeFilter: ['data-theme'] });

// ---------- words ----------
export const nb = (s) => String(s).replace(/(\d) (min|h|days?|blocks?|weeks?)\b/g, '$1\u00a0$2');
export const minutes = (m) => nb(`${m} min`);
export const hoursMinutes = (m) => nb(m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
/** "Finish about 22:40" */
export const clockIn = (m) => { const d = new Date(Date.now() + m * 60000); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const count = (n, one, many = `${one}s`) => nb(`${n} ${n === 1 ? one : many}`);
export const inDays = (n) => (n <= 1 ? 'tomorrow' : nb(`in ${n} days`));
/** Course text with `code` marked. Everything stays a text node. */
export const rich = (text) => String(text ?? '').split(/(```[^]*?```|`[^`]+`)/).filter(Boolean).map((t) => (t.startsWith('```')
  ? h('pre', { tabindex: 0 }, t.slice(3, -3).replace(/^\w*\n/, '')) : t.startsWith('`') ? h('code', {}, t.slice(1, -1)) : t));

const KIND = { learn: 'Lesson', try: 'Try', build: 'Build', recall: 'Recall', prove: 'Prove', dsa: 'Coding', cards: 'Cards', drill: 'Interview question',
  boss: 'Boss fight', quest: 'Mini-quest', paper: 'Paper', 'paper-try': 'Paper', design: 'Design practice', comeback: 'Warm up', interview: 'Interview practice' };
export const kindOf = (m) => KIND[m.kind] || 'Work';
export const bossName = (b) => String(typeof b === 'string' ? b : b?.name || '').replace(/^[^:]+:\s*/, '');
export const firstSentence = (s) => (String(s ?? '').trim().match(/^[\s\S]*?[.!?](?=\s|$)|^[\s\S]+/) || [''])[0].trim();
/** "Build, part 2 of 5, 25 min" */
export const facts = (m) => nb([kindOf(m), m.parts > 1 && !m.small && `part ${m.part} of ${m.parts}`, `${m.minutes} min`].filter(Boolean).join(', '));
export const shortTitle = (m) => (m.kind === 'cards' ? 'Questions from memory'
  : m.kind === 'boss' ? String(m.title || '').replace(/^(Claim the win over )[^:]+:\s*/, '$1')
    : m.kind === 'dsa' && m.problem ? `${m.retry ? 'Solve again: ' : ''}${m.problem}`
      : m.stepTitle || m.title);
const START = { learn: 'Start reading', try: 'Start trying it', build: 'Start building', recall: 'Start recalling', prove: 'Write the proof', dsa: 'Start coding',
  cards: 'Start the questions', drill: 'Answer it', paper: 'Start reading', 'paper-try': 'Start trying it', design: 'Start designing', interview: 'Start practising' };
/** The one button: what you will do, and for how long. */
export const startLabel = (m) => (m.kind === 'boss' ? 'Go to the fight' : nb(`${START[m.kind] || 'Start'}, ${m.minutes} min`));
export function nextLabel(m) {
  if (m.kind === 'dsa') return nb(`Next: coding, ${m.minutes} min`);
  if (m.kind === 'cards') return nb(`Next: questions from memory, ${m.minutes} min`);
  if (m.kind === 'prove') return nb(`Next: prove ${shortTitle(m)}, ${m.minutes} min`);
  if (m.stepTitle && !m.small) {
    const k = m.kind === 'learn' ? 'Read' : kindOf(m), lead = new RegExp(`^${k}\\b`, 'i').test(m.stepTitle) ? '' : `${k.toLowerCase()} `;
    return nb(`Next: ${lead}${m.stepTitle}${m.parts > 1 ? ` (${m.part} of ${m.parts})` : ''}, ${m.minutes} min`);
  }
  return nb(`Next: ${shortTitle(m)}, ${m.minutes} min`);
}

// ---------- cut-paper marks ----------
export const mark = (box, drawing, cls = '') => A.svg(box, drawing, { class: cls });
export const sharpness = (days) => (days >= 21 ? 4 : days >= 7 ? 3 : days >= 3 ? 2 : days >= 1 ? 1 : 0);
/** Scissors that grow with the days a card is remembered, and dull when it is due. */
export function tool(days, dull) {
  const l = sharpness(days), L = 14 + l * 4.2, w = 7 - l * 1.2, c = dull ? '#B9A98A' : '#FFFFFF';
  return mark('0 0 40 40', `<g transform="rotate(8 20 24)">${[-1, 1].map((s) => `<g transform="rotate(${s * (dull ? 6 : 17)} 20 25)"><path d="M${20 - w / 2} 26L${20 - (l > 2 ? 0 : w / 2)} ${26 - L}L${20 + w / 2} ${26 - L + (l > 2 ? 6 : 0)}V26Z" fill="${c}" stroke="${DK}" stroke-width="2" stroke-linejoin="round"/><circle cx="20" cy="33" r="4.4" fill="none" stroke="${PAL[1].a}" stroke-width="3.4"/></g>`).join('')}<circle cx="20" cy="25" r="1.8" fill="${DK}"/></g>`, 'tool');
}
/** A strip of paper cut to the time that is left. */
export function strip(f) {
  const w = 150 * Math.max(0, Math.min(1, f));
  return A.svg('0 0 150 30', `<path d="M1 3H149V27H1Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="4 4" opacity=".7"/>${w > 5 ? `<path d="M0 2L${w} 1L${w - 4} 9L${w + 2} 16L${w - 3} 23L${w} 29L0 28Z" fill="var(--time, var(--a))"/>` : ''}`, { class: 'strip', preserveAspectRatio: 'none' });
}
export const time = (f, words) => h('p', { class: 'time' }, h('span', { class: 'shape' }, strip(f)), h('strong', {}, nb(words)));
export const pip = (g, now) => mark('0 0 26 26', g === 'clean' ? `<ellipse cx="13" cy="21" rx="9" ry="4.5" fill="#FFF4D6" stroke="${DK}" stroke-width="2"/>`
  : g ? `<path d="M8 25V9q0-6 5-6t5 6V25z" fill="var(--e)" stroke="${DK}" stroke-width="2"/><path d="M4 9l16-3l2 10l-16 3z" fill="#FFF4D6" stroke="${DK}" stroke-width="2"/>`
    : `<path d="M8 25V9q0-6 5-6t5 6V25z" fill="${now ? 'var(--e)' : 'none'}" stroke="var(--ink)" stroke-width="2.4"/>`);
/** Done, now, next, later: a shape and a word, never only a colour. */
const STATUS = { done: ['Done', '<path d="M4 12.500l5.500 5.500L20 6.500" fill="none" stroke="currentColor" stroke-width="4"/>'],
  now: ['Now', '<path d="M5 3.500L20 12L5 20.500Z" fill="currentColor"/>'],
  next: ['Next', '<path d="M12 4l8 8l-8 8l-8-8z" fill="none" stroke="currentColor" stroke-width="2.800"/>'],
  later: ['Later', '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2.200"/>'] };
STATUS.open = ['Open', STATUS.later[1]];
export const statusWord = (s) => STATUS[s]?.[0] || '';
export const status = (s, { words = false } = {}) => h('span', { class: `status is-${s}` }, mark('0 0 24 24', STATUS[s][1]), h('span', { class: words ? '' : 'sr' }, `${STATUS[s][0]}${words ? '' : ': '}`));
/** One bar everywhere: proved work, then the finished blocks of the step in hand as a lighter part. */
export const bar = (pct, part = 0, label = '', cls = '') => h('div', { class: `bar ${cls}`, role: 'img', 'aria-label': label },
  h('i', { style: { width: `${Math.min(100, pct)}%` } }), part > 0 && h('i', { class: 'part', style: { width: `${Math.min(100 - pct, part)}%` } }));
/** The blocks of a step as this creature's stickers: an outline while open, in colour when done. */
export const pieces = (num, list, label) => h('span', { class: 'pieces', role: 'img', 'aria-label': label }, list.map((p, i) => {
  const d = p.prove ? art(num, 'quest', 0, '') : art(num, 'step', i);
  return mark('-74 -74 148 148', p.done ? d : `<g class="o1">${d}</g><g class="o2">${d}</g>`, p.done ? 'on' : p.now ? 'now' : '');
}));
/** Blocks of a step, or steps of a week, as a row of paper pieces. */
export const run = (done, total, label) => h('div', { class: 'run', role: 'img', 'aria-label': label },
  Array.from({ length: total }, (_, i) => h('i', { class: i < done ? 'on' : i === done ? 'next' : '' })));

// ---------- the course, as the drawings need it ----------
/**
 * The first creature has 25 parts that come off one by one. A boss with fewer or more steps shares them out:
 * a part is gone when every step that owns it is proved.
 */
const PARTS = 25;
export function fit(num, steps) {
  const n = steps.length;
  if (num !== 1 || n === PARTS || !n) return steps;
  return Array.from({ length: PARTS }, (_, j) => {
    const own = steps.filter((_s, i) => Math.floor((i * PARTS) / n) === j), set = own.length ? own : [steps[Math.floor((j * n) / PARTS)]];
    return { ...set[0], ids: set.map((s) => s.id), done: set.every((s) => s.done), k: set.reduce((t, s) => t + s.k, 0), cut: set.reduce((t, s) => t + (s.done ? s.k : s.cut), 0) };
  });
}
/** Every core step of the boss in order, with its blocks, and where the work stands now. */
export function anatomy(app, boss) {
  const { state, queue } = app.plan(), num = artNum(boss);
  const byId = new Map(app.content.weeks.flatMap((w) => w.steps.map((s) => [s.id, s])));
  const all = (boss.stages || []).flatMap((s) => s.core).map((c) => {
    const work = byId.has(c.id) ? stepMissions(byId.get(c.id)).filter((m) => m.kind !== 'prove') : [];
    return { id: c.id, title: c.title, done: !!c.done, k: work.length + 1, cut: work.filter((m) => state.blocksDone.has(m.id)).length };
  });
  const wanted = queue.map((m) => m.stepId).find((id) => id && all.some((s) => s.id === id && !s.done));
  const steps = fit(num, all), at = steps.findIndex((s) => (wanted ? (s.ids || [s.id]).includes(wanted) : !s.done));
  const stages = boss.stages?.length || 1;
  return { num, steps, at, face: Math.min(5, 1 + Math.floor((boss.stage || 0) * 5 / stages)), beaten: boss.beaten };
}
/** What changes from day to day. The same on every device, never a prize. */
export function daily(app, boss) {
  const t = app.today;
  return { mood: vary(t, `mood${boss.id}`, 4), place: vary(t, `place${boss.id}`, 3), lean: (vary(t, 'pose', 5) - 2) * .9,
    weather: vary(t, 'weather', 6), sight: vary(t, 'sight', 9) };
}
export const tomorrow = (app) => planDay({ events: app.events(), content: app.content, profile: app.profile, today: addDays(app.today, 1) }).queue;
/** Days, hours on the clock and proofs for one boss, from the log. */
export function tally(app, boss) {
  const ids = new Set(boss.stages.flatMap((s) => s.core.map((c) => c.id)));
  const mine = app.events().filter((e) => [...ids].some((id) => e.ref === id || String(e.ref).startsWith(`${id}#`)));
  const days = mine.map((e) => e.day).filter(Boolean).sort();
  return { steps: ids.size, days: days.length ? diffDays(days[0], days.at(-1)) + 1 : 0,
    hours: Math.round(mine.reduce((n, e) => n + (e.type === 'block_done' ? e.minutes || 0 : 0), 0) / 60) };
}
/** A fixed shuffle for one card on one day. */
export function shuffled(list, day, salt) {
  const r = dayRng(day, salt), out = list.map((v, i) => ({ v, i, k: r() })).sort((a, b) => a.k - b.k);
  if (out.every((x, i) => x.i === i) && out.length > 1) out.push(out.shift());
  return out;
}
