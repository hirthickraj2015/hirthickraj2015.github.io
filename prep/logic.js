// What the screens say and decide, with no DOM. A new design replaces the views and keeps this.
import { addDays, dayOf, diffDays, dsaMinutes, paperGapEnds, paperList, planDay, quests, retryOn, shortDay } from './engine.js';

export const SYNC_LABELS = { saved: 'Saved', saving: 'Saving', offline: 'Offline, will sync', auth: 'Needs reconnecting',
  readonly: 'Token needs write access', error: 'Could not reach GitHub, will retry' };

export const connectError = (status) => (status === 401 ? 'GitHub did not accept that token. Copy it again, or make a new one.'
  : status === 403 || status === 404 ? 'That token cannot read prep-data. Give it Contents access to that repository.'
    : 'Could not reach GitHub. Check your connection and try again.');

export function bossLine(boss) {
  if (boss.beaten) return 'Beaten.';
  if (boss.open) return boss.broken === boss.tiles ? 'Every step is proved. Claim the win.' : 'The fight is open.';
  return boss.opensAfter ? `The fight opens after step ${boss.opensAfter.no}: ${boss.opensAfter.title}.` : 'The fight opens when its steps are proved.';
}

/** The day's mix in words, only when it leans to one side. */
export function mixLine(plan) {
  const opens = plan.opensAfter ? `Building starts after ${plan.opensAfter.title}.` : '';
  if (plan.mostly === 'reading') return ['Mostly reading today.', opens].filter(Boolean).join(' ');
  return plan.mostly === 'building' ? 'Mostly building today.' : opens;
}

/** A stored timer that can be used, or null. */
export const soundTimer = (timer) => (timer?.mission?.id && timer.mission.kind && timer.mission.minutes > 0 ? timer : null);

/**
 * A timer left running on an earlier day is paused and put away. The time worked is kept, up to `seen` (the last
 * moment the app was open) and never more than the block. What ran overnight is not counted.
 */
export function restTimer(timer, today) {
  const t = soundTimer(timer);
  if (!t?.since || dayOf(new Date(t.since)) === today) return t;
  const spent = Number(t.spent) || 0, ran = Math.max(0, (Number(t.seen) || t.since) - t.since);
  return { ...t, spent: Math.max(spent, Math.min(spent + ran, t.mission.minutes * 60000)), since: null, minimized: true };
}

/** The timer to carry on with today. When the day only has room for part of the block, it asks for that part. */
export function fitTimer(timer, plan) {
  const t = soundTimer(timer), small = t && plan.queue.find((m) => m.id === t.mission.id && m.small);
  if (!small || t.mission.small) return t;
  const minutes = Math.ceil((Number(t.spent) || 0) / 60000) + small.minutes;
  return minutes >= t.mission.minutes ? t : { ...t, mission: { ...t.mission, minutes, small: true } };
}

const sentences = (text) => text.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim().split(/\s+/).length >= 2).length;

/** Why a proof cannot be saved yet, or null. */
export function proofProblem(proof, explain) {
  if (proof.trim().length < 8) return { field: 'proof', message: 'Add your proof: at least 8 characters.' };
  if (sentences(explain) < 2) return { field: 'explain', message: 'Explain it in at least two sentences.' };
  return null;
}

export function tutorPrompt(m) {
  return [
    'You are my tutor. Do not give me the answer. Ask me one question at a time and wait for my reply.',
    `I am working on: ${m.stepTitle || m.title}`,
    m.do && `This block: ${m.do}`,
    m.how && `How the course says to do it: ${m.how}`,
    m.endWith && m.kind !== 'prove' && `It ends with: ${m.endWith}`,
    m.scope && `What the step covers: ${m.scope}`,
    m.deliverable && `What I have to produce: ${m.deliverable}`,
    m.resource?.url && `The resource I am using: ${m.resource.url}`,
    'Start by asking where I am stuck.',
  ].filter(Boolean).join('\n');
}

/** What the "done for today" screen shows. `titles` maps an event ref to a name. */
export function doneSummary({ events, content, profile, today, titles }) {
  const built = [...new Set(events.filter((e) => e.day === today && ['block_done', 'step_done', 'dsa', 'paper_done', 'quest_done'].includes(e.type))
    .map((e) => titles(e.ref)).filter(Boolean))];
  const args = { events, content, profile };
  return {
    built,
    tomorrow: planDay({ ...args, today: addDays(today, 1) }).queue.find((m) => m.kind !== 'cards') || null,
    canDoMore: planDay({ ...args, today, extra: true }).queue.length > 0,
  };
}

export function problemNote(problem, state, today) {
  const last = (state.dsa.get(problem.id) || []).at(-1);
  if (last?.result === 'solo') return 'solved';
  const back = retryOn(state, problem.id);
  const when = back && (back <= today ? 'due again now' : `back on ${shortDay(back)}`);
  return [last && { hint: 'solved with a hint', failed: 'not yet' }[last.result], `${dsaMinutes(problem)} min`, when,
    !last && !problem.core && 'optional'].filter(Boolean).join(', ');
}

export const questLine = (quest) => `${quest.title}: ${quest.met} of ${quest.total}`;

const words = (text) => new Set((String(text).toLowerCase().match(/[a-z0-9]{4,}/g) || []));

/** A step proof to start a quest goal with: only when one step of the week clearly matches it. */
export function suggestProof(criterion, week, state) {
  const goal = words(criterion.label);
  const scored = week.steps.filter((s) => state.stepDone.get(s.id)?.proof)
    .map((s) => ({ proof: state.stepDone.get(s.id).proof, score: [...words(`${s.title} ${s.deliverable || ''}`)].filter((w) => goal.has(w)).length }))
    .sort((a, b) => b.score - a.score);
  return scored[0]?.score >= 2 && scored[0].score > (scored[1]?.score || 0) ? scored[0].proof : '';
}

/** The library's papers: state in words, and the mission to start when one may be started. */
export function paperShelf(content, state, today, week) {
  const list = paperList(content, state, week);
  const going = list.find((p) => p.started && !p.done);
  const wait = paperGapEnds(state, today);
  return list.map((p) => {
    const theme = content.weeks[p.unlockWeek - 1]?.theme;
    const note = p.done ? 'done'
      : p === going ? 'in progress'
        : !p.unlocked ? `${p.mustRead ? 'must read, ' : ''}opens in week ${p.unlockWeek}${theme ? `: ${theme}` : ''}`
          : going ? 'finish the paper in progress first'
            : wait ? `can start on ${shortDay(wait)}` : 'ready';
    return { ...p, note, minutes: p.open.reduce((n, m) => n + m.minutes, 0),
      mission: (p === going || note === 'ready') ? p.open[0] : null };
  });
}

/** What a design answer is compared against, after it has been given. */
export const DESIGN_CHECK = ['Who uses it, and the numbers: requests, data size, latency and cost you must hit',
  'The data flow from request to answer, and where state lives', 'The first bottleneck, and what you would change at ten times the load',
  'How it fails, how you notice, and what the user sees', 'How you measure that the answers are still good',
  'One trade-off you chose against, and why'];

export const PR_STATES = ['open', 'merged', 'closed'];

/** Open pull requests first, newest first within each state. */
export const prRows = (state) => [...state.prs.values()]
  .sort((a, b) => PR_STATES.indexOf(a.state) - PR_STATES.indexOf(b.state) || b.day.localeCompare(a.day));

/** The event fields for a pull request added by hand, or null if the link is not one. */
export function prFromLink(link, title, state) {
  const url = link.trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
  const found = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)$/.exec(url);
  if (!found) return null;
  const known = [...state.prs.values()].find((p) => p.url === url);
  return { ref: known?.ref || `${found[1]}#${found[2]}`, repo: found[1], number: Number(found[2]), url,
    title: title.trim() || known?.title || `${found[1]} #${found[2]}`, state: known?.state || 'open' };
}

// ---------- the same variety on every device ----------
// Seeded by the date and a name, never random: two devices show the same day, and nothing is a prize.
const hash = (text) => [...String(text)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
/** 0 to n-1. Walks through every value, and never gives the same one two days running when n > 1. */
export const vary = (today, salt, n) => (n > 0 ? (diffDays('2026-01-01', today) + hash(salt)) % n : 0);
export const pick = (today, salt, list) => list[vary(today, salt, list.length)];

/** True things a creature can be doing something about today. Choose one with `pick`. */
export function dayFacts({ content, state, today, plan }) {
  const due = [...state.cards.values()].filter((c) => c.due <= today);
  const subject = (card) => (card.deck === 'recall' ? String(card.front).replace(/^[^:]*:\s*/, '') : card.deck);
  const next = plan.queue.find((m) => m.stepTitle);
  return [
    due.length && { kind: 'card', subject: subject(pick(today, 'card', due)), count: due.length },
    next && { kind: next.paperId ? 'paper' : 'step', subject: next.stepTitle },
    plan.quest && !plan.quest.won && { kind: 'quest', subject: plan.quest.title, met: plan.quest.met, total: plan.quest.total },
  ].filter(Boolean);
}

// ---------- album and climb ----------
/** Every proof this boss's page can hold, earned or not. Refs are what `sticker` events point at. */
export function album(content, state, actId) {
  const act = content.acts.find((a) => a.id === actId);
  const slots = [];
  const add = (ref, kind, title, week, done, optional = false) => slots.push({ ref, kind, title, week, optional,
    earned: !!done, proof: done?.proof || '', explain: done?.explain || '', day: done?.day || null,
    sticker: state.stickers.get(ref) || null });
  const all = quests(content, state);
  content.weeks.forEach((w, i) => {
    if (w.act !== actId) return;
    for (const s of w.steps) {
      const done = state.stepDone.get(s.id);
      if (s.core !== false || done) add(s.id, 'step', s.title, i + 1, done, s.core === false);
    }
    const quest = all.find((q) => q.week === i + 1);
    if (quest) add(quest.id, 'quest', quest.title, i + 1, quest.won && { proof: quest.criteria.map((c) => c.proof).filter(Boolean).join('\n') });
  });
  const weeks = new Map(content.weeks.map((w, i) => [w.num, { at: i + 1, act: w.act }]));
  for (const p of content.papers || []) {
    const week = weeks.get(p.week);
    const done = state.papersDone.get(p.id);
    if (week?.act === actId && (p.mustRead || p.core || done)) add(`paper:${p.id}`, 'paper', p.title, week.at, done, !(p.mustRead || p.core));
  }
  // Work from before the course changed stays in the album of the boss it is filed under, else the first one.
  const first = [...content.acts].sort((a, b) => a.num - b.num)[0]?.id;
  const known = new Set(content.weeks.flatMap((w) => w.steps.map((s) => s.id)));
  for (const s of content.retired || []) {
    if (!known.has(s.id) && state.stepDone.has(s.id) && (s.act || first) === actId) add(s.id, 'step', s.title, null, state.stepDone.get(s.id), true);
  }
  return { actId, num: act?.num, slots, total: slots.length, earned: slots.filter((s) => s.earned).length,
    placed: slots.filter((s) => s.sticker).length };
}

/** The empty slot today's first real piece of work would fill, or null. */
export function todaySlot(page, queue) {
  for (const m of queue) {
    const ref = m.stepId || m.questId || (m.paperId && `paper:${m.paperId}`);
    const slot = ref && page.slots.find((s) => s.ref === ref && !s.earned);
    if (slot) return slot.ref;
  }
  return null;
}

/** Today's finished work, oldest first: what the climbing line has already covered. */
export const climbed = (state) => state.today.filter((e) => e.type === 'block_done' || e.type === 'dsa')
  .map((e) => ({ ref: e.ref, kind: e.type === 'dsa' ? 'dsa' : e.kind, minutes: e.minutes || 0 }));
