// Pure planner: no DOM, no storage, no clock. Every function takes the day it works for.

const PROVE_MIN = 10;
const DSA_FORECAST_MIN = 40;
const RECALL_PER_DAY = 5;
const DSA_MINUTES = { easy: 25, medium: 35, hard: 45 };
const RETRY_DAYS = [3, 10];
const CARD_CAP = 8;
const NEW_STARTER_PER_DAY = 2;
const QUEST_MIN = 5;
const QUEST_LATER_DAYS = 7;
const PAPER_READ_MIN = 20;
const PAPER_TRY_MIN = 25;
const PAPER_GAP_DAYS = 7;
const DESIGN_MIN = 45;
const DESIGN_FROM_ACT = 5;
const DESIGN_QUEUE_ACT = 7;
/** Days to spare before optional work is put in the queue by itself. */
const SPARE_FOR_PAPERS = 7;
const DESIGN_GAP_DAYS = 7;
/** A day with no time chosen: the weekly hours spread over seven days, the same figure the forecast uses. */
export const defaultMinutes = (content, state) =>
  Math.round(((Number(state.settings.hoursPerWeek) || content.hoursPerWeek || 20) * 60) / 70) * 10;

// ---------- days ----------
const pad = (n) => String(n).padStart(2, '0');
export const dayOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const utc = (day) => Date.parse(`${day}T00:00:00Z`);
// Remembered because long histories ask for the same dates thousands of times. A date sum never changes.
const sums = new Map();
export function addDays(day, n) {
  const key = `${day}|${n}`;
  let out = sums.get(key);
  if (out === undefined) {
    if (sums.size > 20000) sums.clear();
    out = new Date(utc(day) + n * 864e5).toISOString().slice(0, 10);
    sums.set(key, out);
  }
  return out;
}
export const diffDays = (from, to) => Math.round((utc(to) - utc(from)) / 864e5);
export const weekday = (day) => new Date(utc(day)).getUTCDay(); // 0 = Sunday
const monday = (day) => addDays(day, -((weekday(day) + 6) % 7));

// ---------- events ----------
// Same order as localeCompare, which is slow over thousands of events. Where the first difference is
// between two digits (almost always, in timestamps and ids) the character codes give the same answer.
function order(a, b) {
  if (a === b) return 0;
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    const x = a.charCodeAt(i), y = b.charCodeAt(i);
    if (x !== y) return x >= 48 && x <= 57 && y >= 48 && y <= 57 ? x - y : a.localeCompare(b);
  }
  return a.localeCompare(b);
}

export function mergeEvents(...lists) {
  const byId = new Map();
  for (const list of lists) {
    for (const e of list || []) if (e && e.id && e.type) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => order(String(a.ts), String(b.ts)) || order(String(a.id), String(b.id)));
}

const ACTIVE = new Set(['block_done', 'step_done', 'dsa', 'card_review', 'story', 'active_day', 'paper_done', 'quest_done']);

export function schedule(card, grade, day) {
  let { ef = 2.5, interval = 0, reps = 0 } = card;
  if (grade <= 1) { reps = 0; interval = 1; ef = Math.max(1.3, ef - 0.2); }
  else {
    if (grade === 2) { interval = Math.max(1, Math.round(interval * 1.2)); ef = Math.max(1.3, ef - 0.15); }
    else if (reps === 0) interval = grade === 4 ? 4 : 1;
    else if (reps === 1) interval = grade === 4 ? 6 : 3;
    else interval = Math.round(interval * ef * (grade === 4 ? 1.3 : 1));
    if (grade === 4) ef += 0.1;
    reps += 1;
  }
  return { ...card, ef, interval, reps, due: addDays(day, interval) };
}

export function derive(events, content, today, ctx = content && context(content), merged = mergeEvents(events)) {
  const s = {
    stepDone: new Map(), blocksDone: new Set(), blockMinutes: new Map(), criteria: new Map(), dsa: new Map(),
    cards: new Map(), milestones: new Map(), reviews: new Map(), skipped: new Set(), settings: {}, dayPlan: null,
    stories: new Map(), applied: new Map(), notes: [], activeDays: new Set(), today: [],
    work: [], reviewedToday: 0, newStarterToday: 0, firstDay: null,
    questsWon: new Set(), papersDone: new Map(), paperStarts: new Map(), postponed: new Map(), prs: new Map(), designDays: new Map(), stickers: new Map(),
  };
  const starter = new Map((content?.cards || []).map((c) => [c.id, c]));
  const planned = ctx?.planned() ?? new Map();
  for (const e of merged) {
    const day = e.day || String(e.ts).slice(0, 10);
    if (ACTIVE.has(e.type)) {
      s.activeDays.add(day);
      if (!s.firstDay || day < s.firstDay) s.firstDay = day;
    }
    if (day === today) s.today.push(e);
    switch (e.type) {
      case 'day_plan': if (day === today) s.dayPlan = { minutes: e.minutes, energy: e.energy }; break;
      case 'block_done': {
        // A short session counts its real minutes and leaves the rest of the block open.
        const sum = (s.blockMinutes.get(e.ref) || 0) + (e.minutes || 0);
        s.blockMinutes.set(e.ref, sum);
        if (e.minutes == null || sum >= (planned.get(e.ref) ?? 0)) s.blocksDone.add(e.ref);
        // Papers and design practice are not course work, so they must not make the course look faster.
        if (!/^(paper|design):/.test(e.ref)) s.work.push({ day, minutes: e.minutes || 0 });
        const paper = /^paper:(.+)#(read|try)$/.exec(e.ref);
        if (paper && !s.paperStarts.has(paper[1])) s.paperStarts.set(paper[1], day);
        if (String(e.ref).startsWith('design:')) s.designDays.set(e.ref, day);
        break;
      }
      case 'quest_done': s.questsWon.add(e.ref); break;
      // Where a proof's sticker was put in the album. Placing it again moves it.
      case 'sticker': s.stickers.set(e.ref, { x: e.x, y: e.y, rot: e.rot || 0, day }); break;
      case 'pr': s.prs.set(e.ref, { ...s.prs.get(e.ref), ref: e.ref, repo: e.repo, number: e.number, title: e.title, url: e.url, state: e.state, day }); break;
      case 'paper_done': s.papersDone.set(e.ref, { proof: e.proof, explain: e.explain, day }); break;
      case 'step_done': s.stepDone.set(e.ref, { proof: e.proof, explain: e.explain, day }); break;
      case 'step_undo': s.stepDone.delete(e.ref); s.blocksDone.delete(`${e.ref}#prove`); s.blockMinutes.delete(`${e.ref}#prove`); break;
      case 'criterion': s.criteria.set(e.ref, { on: !!e.on, proof: e.proof || '', imported: !!e.imported }); break;
      case 'dsa': {
        const list = s.dsa.get(e.ref) || [];
        list.push({ day, result: e.result, minutes: e.minutes || 0 });
        s.dsa.set(e.ref, list);
        s.work.push({ day, minutes: e.minutes || 0 });
        break;
      }
      case 'card_add':
        s.cards.set(e.ref, { id: e.ref, front: e.front, back: e.back, deck: e.deck, due: addDays(day, 1) });
        break;
      case 'card_import':
        s.cards.set(e.ref, { id: e.ref, front: e.front, back: e.back, deck: e.deck,
          ef: e.ef, interval: e.interval, reps: e.reps, due: e.due || day });
        break;
      case 'card_review': {
        // What the reader last said about it: kept on the card (or drill) next to its schedule.
        const said = { last: day, lastGrade: e.grade };
        const note = String(e.line || '').trim();
        if (note) said.line = note;
        if (String(e.ref).startsWith('drill:')) {
          s.reviews.set(e.ref, schedule(s.reviews.get(e.ref) || {}, e.grade, day));
          Object.assign(s.reviews.get(e.ref), said, { grade: e.grade });
          break;
        }
        let card = s.cards.get(e.ref);
        if (!card && starter.has(e.ref)) {
          card = { ...starter.get(e.ref) };
          if (day === today) s.newStarterToday += 1;
        }
        if (card) s.cards.set(e.ref, { ...schedule(card, e.grade, day), ...said });
        if (day === today) s.reviewedToday += 1;
        break;
      }
      case 'skip':
        if (day === today) s.skipped.add(e.ref);
        if (String(e.ref).startsWith('quest:')) s.postponed.set(e.ref, day);
        break;
      case 'story': s.stories.set(e.ref, { text: e.text, day }); break;
      case 'applied': s.applied.set(`${e.company}|${e.role}`, { company: e.company, role: e.role, stage: e.stage, day }); break;
      case 'setting':
        s.settings[e.key] = e.value;
        if (e.key === 'legacyActiveDays') {
          for (const d of [].concat(e.value || [])) {
            s.activeDays.add(d);
            if (!s.firstDay || d < s.firstDay) s.firstDay = d;
          }
        }
        break;
      case 'milestone': s.milestones.set(e.ref, !!e.on); break;
      case 'note': if (day === today) s.notes.push(e.text); break;
      default: break;
    }
  }
  return s;
}

/** How many days until the card returns if graded so today. */
export const previewDays = (card, grade, today) => diffDays(today, schedule(card || {}, grade, today).due);

// ---------- the same variety on every device ----------
/** A repeatable 0..1 generator for one day and one purpose. No randomness, so two devices agree. */
export function dayRng(day, salt) {
  let seed = [...`${day}|${salt}`].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => {
    seed = (seed + 0x6D2B79F5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- recall ----------
// A rewritten question is used only once it has been read and marked reviewed.
function ask(card, forms, today) {
  const own = (forms?.[card.id] || []).filter((f) => f.reviewed === true);
  const hard = own.filter((f) => f.hard);
  const easy = own.filter((f) => f.easy);
  const pool = (card.reps || 0) >= 3 && hard.length ? hard
    : card.lastGrade <= 2 && easy.length ? easy
      : [null, ...own.filter((f) => !f.hard)];
  const form = pool[Math.floor(dayRng(today, `form:${card.id}`)() * pool.length)];
  return { id: card.id, deck: card.deck, line: card.line || '', form: form?.form || 'plain',
    front: form?.q ?? card.front, back: form?.a ?? card.back, ...(form?.steps && { steps: form.steps }) };
}

/** Today's cards in the order to ask them: old next to new, and one deck not twice in a row when it can be helped. */
export function recallRound({ cards, forms, today, state }) {
  const rng = dayRng(today, 'round');
  const list = cards.map((c) => (typeof c === 'string' ? state.cards.get(c) : state?.cards.get(c.id) || c)).filter(Boolean)
    .map((c) => ({ card: c, key: rng() })).sort((a, b) => (a.card.reps || 0) - (b.card.reps || 0) || a.key - b.key).map((x) => x.card);
  const mixed = [];
  for (let i = 0; list.length; i += 1) {
    const old = i % 2 === 0;
    const order = old ? [...list.keys()].reverse() : [...list.keys()];
    const at = order.find((k) => list[k].deck !== mixed.at(-1)?.deck) ?? order[0];
    mixed.push(...list.splice(at, 1));
  }
  return mixed.map((card) => ask(card, forms, today));
}

// ---------- missions ----------
function cut(total, parts) {
  // Split into `parts` blocks in steps of 5 minutes; the last takes the remainder.
  const size = Math.max(5, Math.floor(total / parts / 5) * 5);
  const out = Array(parts - 1).fill(size);
  out.push(Math.max(5, total - size * (parts - 1)));
  return out;
}

function workBlocks(total) {
  const full = Math.floor(total / 25);
  const rest = total - full * 25;
  const out = Array(full).fill(25);
  if (!full) out.push(Math.max(5, total));
  else if (rest > 10) out.push(rest);
  else out[out.length - 1] += rest;
  return out;
}

const VERB = { build: 'Build', interview: 'Practise', recall: 'Recall from memory' };

export function stepMissions(step) {
  const total = step.minutes || 25;
  const base = { stepId: step.id, stepTitle: step.title, resource: step.resource };
  let blocks;
  if (step.kind === 'learn') {
    // Always read then try, so two reading blocks can never sit next to each other.
    let parts = 2 * Math.max(1, Math.round(total / 50));
    while (total / parts > 30) parts += 2;
    blocks = cut(total, parts).map((minutes, i) => (i % 2 === 0
      ? { ...base, kind: 'learn', minutes, title: `Read: ${step.title}`, scope: step.scope, skip: step.skip }
      : { ...base, kind: 'try', minutes, title: `Try it without looking: ${step.title}`,
        scope: 'Close the page. Type the examples from memory, or run one and break it on purpose.' }));
  } else {
    blocks = workBlocks(total).map((minutes) => ({ ...base, kind: step.kind || 'build', minutes,
      title: `${VERB[step.kind] || 'Build'}: ${step.title}`, scope: step.scope, skip: step.skip,
      deliverable: step.deliverable }));
  }
  blocks = blocks.map((m, i) => ({ ...m, id: `${step.id}#${i}`, part: i + 1, parts: blocks.length }));
  blocks.push({ ...base, id: `${step.id}#prove`, kind: 'prove', minutes: PROVE_MIN, title: `Prove it: ${step.title}`,
    deliverable: step.deliverable, scope: 'Paste your proof, then explain it from memory.' });
  return blocks;
}

export function openMissions(step, state, all) {
  if (state.stepDone.has(step.id)) return [];
  return (all || stepMissions(step)).filter((m) => !state.blocksDone.has(m.id) || m.kind === 'prove').map((m) => {
    const spent = m.kind === 'prove' ? 0 : state.blockMinutes.get(m.id) || 0;
    return spent ? { ...m, minutes: m.minutes - spent } : m;
  });
}

// ---------- course lookups ----------
// Course order is the order of content.weeks. A week's `num` is only an id; `week` here is its position.
export function allSteps(content) {
  return content.weeks.flatMap((w, i) => w.steps.map((step) => ({ ...step, week: i + 1, weekNum: w.num, act: w.act, why: w.why })));
}
const isCore = (x) => x.core !== false;
const dsaBroken = (p, state) => (state.dsa.get(p.id) || []).some((a) => a.result !== 'failed');

// ---------- mini-quests ----------
// The end of each week. Won when every goal has a proof line.
function questOf(week, position, state) {
  const quest = week.quest;
  if (!quest?.criteria?.length) return null;
  const criteria = quest.criteria.map((c) => {
    const got = state.criteria.get(c.id);
    // Goals ticked in the old tracker were done before proofs were asked. They stay done.
    const beforeProofs = !!got?.on && !!got.imported && !got.proof?.trim();
    return { ...c, on: !!got?.on, proof: got?.proof || '', beforeProofs, met: beforeProofs || (!!got?.on && !!got?.proof?.trim()) };
  });
  const met = criteria.filter((c) => c.met).length;
  const core = week.steps.filter(isCore);
  return {
    id: quest.id, title: quest.title, week: position, weekNum: week.num, act: week.act, criteria, met, total: criteria.length,
    ready: core.length > 0 && core.every((s) => state.stepDone.has(s.id)),
    // A recorded win stands unless a goal was unticked afterwards.
    won: met === criteria.length || (state.questsWon.has(quest.id) && criteria.every((c) => state.criteria.get(c.id)?.on !== false)),
  };
}
export const quests = (content, state) => content.weeks.map((w, i) => questOf(w, i + 1, state)).filter(Boolean);

const questMission = (q) => ({ id: `quest:${q.id}`, kind: 'quest', questId: q.id, minutes: QUEST_MIN, week: q.week,
  title: `Win the mini-quest: ${q.title}`, why: `Week ${q.week} is built. Add one proof line to each goal.` });

/** The oldest finished week whose quest is still open and was not put off lately. */
export function nextQuest(content, state, today) {
  // One a day: a backlog of finished weeks must not eat the day's work.
  if (state.today.some((e) => e.type === 'quest_done' || (e.type === 'block_done' && String(e.ref).startsWith('quest:')))) return null;
  const q = quests(content, state).find((x) => {
    const id = `quest:${x.id}`;
    const later = state.postponed.get(id);
    return x.ready && !x.won && !(later && diffDays(later, today) < QUEST_LATER_DAYS);
  });
  return q ? questMission(q) : null;
}

// ---------- papers ----------
export function paperMissions(p) {
  const base = { paperId: p.id, stepTitle: p.title, parts: 2, why: p.why, resource: { title: p.title, url: p.url } };
  return [
    { ...base, id: `paper:${p.id}#read`, kind: 'paper', part: 1, minutes: PAPER_READ_MIN, title: `Read the paper: ${p.title}`,
      scope: `Before you open it, turn this into one question and read to answer it: ${p.why}` },
    { ...base, id: `paper:${p.id}#try`, kind: 'paper-try', part: 2, minutes: PAPER_TRY_MIN, title: `Try the paper's idea: ${p.title}`,
      scope: 'Close the paper first.', deliverable: p.exercise },
  ];
}

/** Course work, not an extra: it is queued whatever the pace and counted in the forecast. */
const required = (p) => !!(p.core || p.mustRead);

const bare = (url) => String(url || '').replace(/\/+$/, '');

/** Every paper with where it stands. `week` is the course position reached. */
export function paperList(content, state, week) {
  const position = new Map(content.weeks.map((w, i) => [w.num, i + 1]));
  const read = new Set(content.weeks.flatMap((w) => w.steps)
    .filter((s) => state.stepDone.has(s.id) && s.resource).map((s) => bare(s.resource.url)));
  return (content.papers || []).map((p) => {
    const unlockWeek = position.get(p.week) ?? p.week;
    const done = state.papersDone.has(p.id) || state.blocksDone.has(`paper:${p.id}#try`);
    const open = done ? [] : paperMissions(p)
      .filter((m) => m.kind === 'paper-try' || (!read.has(bare(p.url)) && !state.blocksDone.has(m.id)))
      .map((m) => {
        const spent = state.blockMinutes.get(m.id) || 0;
        return spent ? { ...m, minutes: m.minutes - spent } : m;
      });
    return { ...p, unlockWeek, unlocked: unlockWeek <= week, done, started: state.paperStarts.get(p.id) || null, open };
  });
}

/**
 * The one paper for now: the one in progress, else the next unlocked one if none began in the last week,
 * must-reads first. `due` means it is queued whatever the pace: a must-read, or whatever holds one up.
 */
export function nextPaper(content, state, today, week) {
  const list = paperList(content, state, week);
  const free = (p) => p.open.length && !state.skipped.has(p.open[0].id);
  const going = list.filter((p) => p.started && !p.done).sort((a, b) => a.started.localeCompare(b.started))[0];
  const waiting = list.some((p) => required(p) && p.unlocked && !p.done);
  if (going) return free(going) ? { ...going, due: waiting } : null;
  if ([...state.paperStarts.values()].some((day) => diffDays(day, today) < PAPER_GAP_DAYS)) return null;
  const next = list.filter((p) => p.unlocked && !p.done && free(p))
    .sort((a, b) => required(b) - required(a) || a.unlockWeek - b.unlockWeek)[0];
  return next ? { ...next, due: required(next) } : null;
}

/** The first day another paper may be started, or null if today will do. */
export function paperGapEnds(state, today) {
  const last = [...state.paperStarts.values()].sort().pop();
  return last && diffDays(last, today) < PAPER_GAP_DAYS ? addDays(last, PAPER_GAP_DAYS) : null;
}

// ---------- system design practice ----------
export const designMission = (t) => ({ id: `design:${t.id}`, topicId: t.id, kind: 'design', minutes: DESIGN_MIN, stepTitle: t.title,
  title: `Design it: ${t.title}`, why: 'A design round is answered out loud, from nothing.',
  scope: 'Answer first, on paper, without looking anything up: requirements and numbers, then the design, then how it fails.' });

/** Topics never done first, in order; then the one done longest ago. */
export function nextDesign(content, state) {
  const day = (t) => state.designDays.get(`design:${t.id}`) || '';
  return [...(content.designTopics || [])].sort((a, b) => day(a).localeCompare(day(b)))[0] || null;
}

/** From act 5, one practice is offered when none was done in the last week. */
function weeklyDesign(content, state, today, week) {
  const act = content.acts.find((a) => a.id === content.weeks[week - 1]?.act);
  if (!act || act.num < DESIGN_FROM_ACT) return null;
  if ([...state.designDays.values()].some((d) => diffDays(d, today) < DESIGN_GAP_DAYS)) return null;
  const topic = nextDesign(content, state);
  // By the last acts it is interview practice and takes its place in the queue.
  return topic && !state.skipped.has(`design:${topic.id}`) ? { ...designMission(topic), queued: act.num >= DESIGN_QUEUE_ACT } : null;
}

/**
 * Everything worked out from the course (and then from one state) during a single call.
 * Built fresh by each caller and thrown away with it, so it can never go stale.
 */
function context(content) {
  const steps = allSteps(content);
  const full = new Map(), left = new Map(), acts = new Map();
  let state = null;
  const missions = (step) => {
    let out = full.get(step.id);
    if (!out) full.set(step.id, out = stepMissions(step));
    return out;
  };
  const open = (step) => {
    let out = left.get(step.id);
    if (!out) left.set(step.id, out = openMissions(step, state, missions(step)));
    return out;
  };
  // One entry per core mission of an act: the creature's tiles.
  const count = (act) => {
    const weeks = new Set(content.weeks.filter((w) => w.act === act.id).map((w) => w.num));
    let total = 0, waiting = 0, openMin = 0;
    for (const step of steps) {
      if (!weeks.has(step.weekNum) || !isCore(step)) continue;
      total += missions(step).length;
      for (const m of open(step)) { waiting += 1; openMin += m.minutes; }
    }
    for (const p of content.dsa || []) {
      if (!weeks.has(p.week) || !p.core) continue;
      total += 1;
      if (!dsaBroken(p, state)) { waiting += 1; openMin += DSA_FORECAST_MIN; }
    }
    // The mini-quest is one stage of the boss. Must-read papers are stages too.
    for (const q of quests(content, state)) {
      if (q.act !== act.id) continue;
      total += 1;
      if (!q.won) { waiting += 1; openMin += QUEST_MIN; }
    }
    // A paper belongs to the act that holds its week, the same way a coding problem does.
    for (const p of paperList(content, state, 0)) {
      if (!required(p) || !weeks.has(p.week)) continue;
      total += 1;
      if (!p.done) { waiting += 1; openMin += p.open.reduce((n, m) => n + m.minutes, 0); }
    }
    return { total, open: waiting, openMin };
  };
  return {
    steps, missions, open,
    planned: () => new Map([...steps.flatMap((st) => missions(st)), ...(content.papers || []).flatMap(paperMissions),
      ...(content.designTopics || []).map(designMission)]
      .map((m) => [m.id, m.minutes])),
    /** Call once, when the state is complete. */
    with(next) { state = next; left.clear(); acts.clear(); return this; },
    act(act) {
      let out = acts.get(act.id);
      if (!out) acts.set(act.id, out = count(act));
      return out;
    },
  };
}

// ---------- pace and forecast ----------
export function pace(content, state, today) {
  const hours = Number(state.settings.hoursPerWeek) || content.hoursPerWeek || 20;
  const fallback = Math.max(5, (hours * 60) / 7 - RECALL_PER_DAY);
  const thisMonday = monday(today);
  // Imported history has no minutes, so measuring starts with the first timed work.
  let firstTimed;
  for (const w of state.work) if (w.minutes > 0 && !(w.day >= firstTimed)) firstTimed = w.day;
  if (firstTimed && firstTimed <= addDays(thisMonday, -21)) {
    const totals = [1, 2, 3].map((i) => {
      const from = addDays(thisMonday, -7 * i);
      const to = addDays(from, 6);
      return state.work.filter((w) => w.day >= from && w.day <= to).reduce((n, w) => n + w.minutes, 0);
    }).sort((a, b) => a - b);
    if (totals[1] > 0) return { perDay: totals[1] / 7, measured: true };
  }
  return { perDay: fallback, measured: false };
}

export function forecast(content, state, today, ctx = context(content).with(state)) {
  const { perDay, measured } = pace(content, state, today);
  const target = content.target || '2027-07-01';
  const dateAfter = (minutes) => addDays(today, Math.ceil(minutes / perDay));
  let cumulative = 0;
  const bosses = [...content.acts].sort((a, b) => a.num - b.num).map((act) => {
    const m = ctx.act(act);
    cumulative += m.openMin;
    return { actId: act.id, date: dateAfter(cumulative), hoursLeft: Math.round(m.openMin / 60) };
  });
  const finish = dateAfter(cumulative);
  const spare = diffDays(finish, target);
  const out = { perDay, measured, remaining: cumulative, finish, spare, target, bosses, behindHours: 0, addPerDay: 0, drop: null };
  const open = quests(content, state).filter((q) => !q.won).length;
  // Optional papers stay out of the dates; this says what doing the rest of them would add.
  const must = paperList(content, state, 0).filter((p) => required(p) && !p.done);
  const mustMin = must.reduce((n, p) => n + p.open.reduce((k, m) => k + m.minutes, 0), 0);
  const extra = paperList(content, state, 0).filter((p) => !required(p) && !p.done);
  const paperMin = extra.reduce((n, p) => n + p.open.reduce((k, m) => k + m.minutes, 0), 0);
  out.papers = { left: extra.length, days: Math.ceil(paperMin / perDay) };
  if (cumulative === 0) {
    out.sentence = 'All the course work is done.';
  } else if (cumulative === open * QUEST_MIN + mustMin) {
    // Nothing of the course itself is left, so there is nothing to be behind on.
    const rest = [open && `${open} mini-${open === 1 ? 'quest' : 'quests'} to claim`,
      must.length && `${must.length} ${must.length === 1 ? 'paper' : 'papers'} to read`].filter(Boolean).join(' and ');
    out.sentence = `All the course work is done. ${rest}.`;
  } else if (spare >= 0) {
    out.sentence = `On pace: finish ${shortDay(finish)}, ${spare} ${spare === 1 ? 'day' : 'days'} spare.`;
  } else {
    const daysLeft = Math.max(1, diffDays(today, target));
    out.behindHours = Math.max(1, Math.round((cumulative - perDay * daysLeft) / 60));
    out.addPerDay = Math.max(5, Math.ceil((cumulative / daysLeft - perDay) / 5) * 5);
    // Only steps the course marks as safe to lose are ever suggested.
    const titles = new Map(ctx.steps.map((s) => [s.id, s.title]));
    out.drop = titles.get((content.cuts || []).find((id) => titles.has(id) && !state.stepDone.has(id))) || null;
    out.sentence = `${out.behindHours} h behind for ${shortDay(target)}: ${out.drop ? `drop “${out.drop}” or ` : ''}add ${out.addPerDay} min a day.`;
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDay = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

// ---------- bosses ----------
export function bosses(content, state, today, ctx = context(content).with(state)) {
  const fc = forecast(content, state, today, ctx);
  return [...content.acts].sort((a, b) => a.num - b.num).map((act, i) => {
    const boss = act.boss;
    const m = ctx.act(act);
    const mine = ctx.steps.filter((s) => s.act === act.id);
    const last = Math.max(...mine.map((s) => s.week));
    const before = mine.filter((s) => isCore(s) && s.week < last);
    const locked = before.filter((s) => !state.stepDone.has(s.id));
    const minutesToOpen = locked.reduce((n, s) => n + ctx.open(s).reduce((k, x) => k + x.minutes, 0), 0);
    // Work queued ahead of this act (earlier acts) comes first.
    const earlier = [...content.acts].filter((a) => a.num < act.num)
      .reduce((n, a) => n + ctx.act(a).openMin, 0);
    const criteria = (boss.criteria || []).map((c) => {
      const got = state.criteria.get(c.id);
      return { ...c, on: !!got?.on, proof: got?.proof || '', met: !!got?.on && !!got?.proof?.trim() };
    });
    const beaten = criteria.length > 0 && criteria.every((c) => c.met);
    // One stage per week of the act, in course order.
    const stages = content.weeks.map((w, at) => ({ w, at })).filter(({ w }) => w.act === act.id).map(({ w, at }) => {
      const core = w.steps.filter(isCore).map((s) => ({ id: s.id, title: s.title, done: state.stepDone.has(s.id) }));
      return { week: at + 1, title: w.theme, core, done: core.length > 0 && core.every((s) => s.done),
        questWon: questOf(w, at + 1, state)?.won ?? null };
    });
    return {
      stages, stage: stages.filter((s) => s.done).length, creature: act.creature,
      actId: act.id, num: act.num, title: act.title, id: boss.id, name: boss.name, brief: boss.brief, hook: boss.hook,
      week: boss.week, shipFirst: boss.shipFirst || '', criteria, beaten, open: locked.length === 0,
      tiles: m.total, broken: m.total - m.open, health: beaten ? 0 : m.total ? m.open / m.total : 0,
      opensInDays: locked.length ? Math.max(1, Math.ceil((earlier + minutesToOpen) / fc.perDay)) : 0,
      hoursToOpen: Math.ceil(minutesToOpen / 60), hoursLeft: Math.round(m.openMin / 60), date: fc.bosses[i].date,
    };
  });
}

export const currentBoss = (list) => list.find((b) => !b.beaten) || list[list.length - 1];

// ---------- milestones ----------
export const milestones = (content, state) => [...(content.milestones || [])]
  .sort((a, b) => a.date.localeCompare(b.date))
  .map((m) => ({ ...m, on: !!state.milestones.get(m.id) }));

/** The one worth a line on Today: the next unticked date within three weeks. */
export function nextMilestone(content, state, today) {
  const next = milestones(content, state).find((m) => !m.on && m.date >= today);
  return next && diffDays(today, next.date) <= 21 ? { ...next, days: diffDays(today, next.date) } : null;
}

// ---------- streak ----------
export function streak(state, today) {
  let day = state.activeDays.has(today) ? today : addDays(today, -1);
  let count = 0;
  let missed = [];
  while (state.firstDay && day >= state.firstDay) {
    if (state.activeDays.has(day)) count += 1;
    else {
      const week = addDays(day, 6);
      missed = missed.filter((d) => d <= week);
      missed.push(day);
      if (missed.length > 2) break;
    }
    day = addDays(day, -1);
  }
  const last = [...state.activeDays].filter((d) => d <= today).sort().pop() || null;
  const gap = last ? diffDays(last, today) : 0;
  return { count, last, gap, comeback: gap > 3 };
}

// ---------- today's queue ----------
export function daysAhead(content, state, today, ctx = context(content).with(state)) {
  const start = state.firstDay && state.firstDay < today ? state.firstDay : today;
  let total = 0, open = 0;
  for (const s of ctx.steps) {
    if (!isCore(s)) continue;
    total += ctx.missions(s).reduce((n, m) => n + m.minutes, 0);
    open += ctx.open(s).reduce((n, m) => n + m.minutes, 0);
  }
  const days = Math.max(1, diffDays(start, content.target || '2027-07-01'));
  return total ? (total - open - (total * diffDays(start, today)) / days) / (total / days) : 0;
}

export function dueCards(content, state, today) {
  const room = Math.max(0, CARD_CAP - state.reviewedToday);
  const due = [...state.cards.values()].filter((c) => c.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id)).slice(0, room);
  const fresh = Math.max(0, NEW_STARTER_PER_DAY - state.newStarterToday);
  const starters = (content.cards || []).filter((c) => !state.cards.has(c.id)).slice(0, Math.min(fresh, room - due.length));
  return [...due, ...starters];
}

function dsaMission(p, retry) {
  return { id: p.id, kind: 'dsa', minutes: dsaMinutes(p),
    title: `${retry ? 'Solve again' : 'Solve'} ${p.title} without AI`, why: p.why,
    scope: 'No AI for this one. Say your approach out loud before you type.',
    hint: p.hint, resource: { title: `Problem ${p.num}`, url: p.url }, pattern: p.pattern };
}

export const dsaMinutes = (p) => DSA_MINUTES[p.difficulty] || 30;

/** The day a problem that was not solved alone comes back, or null. */
export function retryOn(state, id) {
  const tries = state.dsa.get(id);
  const last = tries?.[tries.length - 1];
  if (!last || last.result === 'solo') return null;
  return addDays(last.day, RETRY_DAYS[Math.min(tries.length, RETRY_DAYS.length) - 1]);
}

export function nextDsa(content, state, today, week) {
  if (state.today.some((e) => e.type === 'dsa')) return null;
  // Ladder order, as listed. `p.week` is a week's num; it unlocks when the course reaches that week's position.
  const position = new Map(content.weeks.map((w, i) => [w.num, i + 1]));
  const list = content.dsa || [];
  const retry = list.find((p) => !state.skipped.has(p.id) && (retryOn(state, p.id) ?? '9999') <= today);
  if (retry) return dsaMission(retry, true);
  const fresh = list.find((p) => p.core && (position.get(p.week) ?? p.week) <= week && !state.dsa.has(p.id) && !state.skipped.has(p.id));
  return fresh ? dsaMission(fresh, false) : null;
}

export function drillList(profile) {
  const own = (profile?.drills || []).map((d) => ({ ...d, ref: `drill:${d.id}` }));
  const projects = (profile?.projects || []).flatMap((p, i) => (p.hardQuestions || []).map((q, j) => ({
    ref: `drill:p${i}.${j}`, topic: p.name, q: q.q, strongPoints: q.strongPoints, trap: q.trap })));
  return [...own, ...projects];
}

// Due weak answers first, then ones never tried, then the oldest.
export function nextDrill(profile, state, today, skip = new Set()) {
  const list = drillList(profile).filter((d) => !skip.has(d.ref) && !state.skipped.has(d.ref));
  const seen = (d) => state.reviews.get(d.ref);
  return list.find((d) => seen(d) && seen(d).due <= today && seen(d).grade < 3)
    || list.find((d) => !seen(d))
    || list.filter((d) => seen(d).last !== today).sort((a, b) => seen(a).due.localeCompare(seen(b).due))[0]
    || null;
}

const usualMinutes = (content, state) => state.dayPlan?.minutes || Number(state.settings.minutes) || defaultMinutes(content, state);

/** Today's remaining missions. `extra` ignores the time budget and returns the next thing anyway. */
export function planDay({ events, content, profile, today, minutes, energy, extra = false }) {
  const ctx = context(content);
  const merged = mergeEvents(events);
  const state = derive(merged, content, today, ctx, merged);
  ctx.with(state);
  const budget = minutes || usualMinutes(content, state);
  const level = energy || state.dayPlan?.energy || 'ok';
  const short = budget <= 15;

  const spent = state.today.reduce((n, e) => n + (e.type === 'block_done' || e.type === 'dsa' ? e.minutes || 0 : 0), 0)
    + (state.reviewedToday ? RECALL_PER_DAY : 0);
  const workedToday = state.today.some((e) => e.type === 'block_done' && e.kind !== 'comeback');
  let left = extra ? 1e9 : budget - spent;

  const steps = ctx.steps;
  const week = steps.find((s) => isCore(s) && !state.stepDone.has(s.id) && !s.from)?.week ?? content.weeks.length;
  const onCalendar = (s) => s.from && today >= s.from;
  const open = (s) => !state.stepDone.has(s.id) && !state.skipped.has(s.id)
    && !ctx.missions(s).some((m) => state.skipped.has(m.id));
  const ahead = daysAhead(content, state, today, ctx) >= 5;
  const added = steps.filter((s) => !isCore(s) && state.settings[`add:${s.id}`] && open(s));
  const bonus = !added.length && ahead ? steps.filter((s) => !isCore(s) && s.week <= week && open(s)).slice(0, 1) : [];
  const core = steps.filter((s) => isCore(s) && open(s) && !onCalendar(s));
  // Core first: a bonus step waits until this week's core is done.
  const after = core.filter((s) => s.week <= week).length;
  let line = [...added, ...core.slice(0, after), ...bonus, ...core.slice(after)];
  if (!line.length) line = steps.filter((s) => isCore(s) && open(s));

  const queue = [];
  const take = (m) => { queue.push(m); left -= m.minutes; };
  const withWhy = (step, m) => ({ ...m, why: step.why, week: step.week });
  const run = streak(state, today);

  if (run.comeback && !state.activeDays.has(today) && !state.skipped.has(`comeback:${today}`) && !extra) {
    take({ id: `comeback:${today}`, kind: 'comeback', minutes: 5,
      title: line[0] ? `Get back in: look over “${line[0].title}”` : 'Get back in: look over your last step',
      why: 'Five minutes is enough to restart. The rest can wait.',
      scope: 'Open the resource, read the last thing you did, close it.', resource: line[0]?.resource });
  }

  const cards = dueCards(content, state, today);
  if (cards.length && (left > 0 || extra)) {
    take({ id: `cards:${today}`, kind: 'cards', minutes: RECALL_PER_DAY, refs: cards.map((c) => c.id),
      title: `Review ${cards.length} ${cards.length === 1 ? 'card' : 'cards'}`, why: 'Stops what you learnt from fading.' });
  }

  const quest = !short && (left > 0 || extra) && nextQuest(content, state, today);
  if (quest) take(quest);

  // A boss whose work is all done still needs its proofs.
  const boss = currentBoss(bosses(content, state, today, ctx));
  if (boss && !boss.beaten && boss.tiles && boss.broken === boss.tiles && !state.skipped.has(`boss:${boss.id}`) && !short) {
    take({ id: `boss:${boss.id}`, kind: 'boss', minutes: 15, title: `Claim the win over ${boss.name}`,
      why: 'Every tile is gone. Add one proof line to each goal.' });
  }

  // Calendar work: from its date, one block, at most every other day, ahead of the course blocks.
  const isCalendar = (e) => e.type === 'block_done' && steps.some((s) => s.from && String(e.ref).startsWith(`${s.id}#`));
  const calendarToday = state.today.some(isCalendar);
  const recent = calendarToday || merged.some((e) => e.day === addDays(today, -1) && isCalendar(e));
  let calendar = null;
  if (!short && !extra && !recent && left >= 25) {
    const step = steps.find((s) => onCalendar(s) && open(s) && !line.some((l) => l.id === s.id));
    const m = step && ctx.open(step)[0];
    if (m) {
      calendar = { ...withWhy(step, m), calendar: true };
      take(calendar);
      if (m.kind === 'learn') take({ ...withWhy(step, ctx.open(step)[1]), calendar: true });
    }
  }

  // On a one hour day the calendar block takes the coding problem's place.
  const crowded = budget <= 60 && (calendar || calendarToday);
  if (!short && !crowded && level !== 'low' && budget >= 60 && (left >= 25 || extra)) {
    const dsa = nextDsa(content, state, today, week);
    if (dsa) take(dsa);
  }

  // One paper a week goes into the queue while there are days to spare, and design practice by the last acts.
  // Both go ahead of the course blocks: queued after them, they would only run on a day with time left over.
  const finished = merged.filter((e) => e.type === 'block_done' && e.kind !== 'comeback').pop();
  const reading = finished?.kind === 'learn' || finished?.kind === 'paper';
  const paper = !short && nextPaper(content, state, today, week);
  let queued = false;
  if (paper && !extra && (paper.due || forecast(content, state, today, ctx).spare >= SPARE_FOR_PAPERS)) {
    const [first, second] = paper.open;
    if (left >= first.minutes && (first.kind === 'paper-try' || !reading)) {
      take(first);
      if (second) take(second);
      queued = true;
    }
  }
  const design = short || extra ? null : weeklyDesign(content, state, today, week);
  const designQueued = !!design?.queued && left >= design.minutes;
  if (designQueued) take(design);

  if (short) {
    // A comeback is the work for a short day.
    if ((!workedToday && !queue.some((m) => m.kind === 'comeback')) || extra) {
      const step = line[0];
      const m = step && ctx.open(step)[0];
      if (m) take({ ...withWhy(step, m), minutes: Math.min(10, m.minutes), small: true });
    }
  } else {
    // Low energy: start with the shortest hands-on block in the current week.
    let first = null;
    if (level === 'low') {
      const hands = line.filter((s) => s.week === line[0]?.week)
        .flatMap((s) => ctx.open(s).filter((m, i) => m.kind === 'build' || (i === 0 && m.kind === 'try'))
          .map((m) => withWhy(s, m)));
      first = hands.sort((a, b) => a.minutes - b.minutes)[0] || null;
    }
    const pending = line.flatMap((s) => ctx.open(s).map((m) => withWhy(s, m)))
      .filter((m) => m.id !== first?.id && !queue.some((q) => q.id === m.id));
    if (first && !queue.some((q) => q.id === first.id)) pending.unshift(first);
    let taken = 0;
    for (let i = 0; i < pending.length; i += 1) {
      const m = pending[i];
      const fits = m.minutes <= left + 10;
      const mustStart = !taken && !workedToday && left >= 10;
      // A reading block brings its practice block with it.
      const paired = m.kind === 'try' && queue[queue.length - 1]?.kind === 'learn'
        && queue[queue.length - 1].stepId === m.stepId;
      if (!(fits || mustStart || paired)) break;
      take(m);
      taken += 1;
      if (extra) {
        if (m.kind === 'learn' && pending[i + 1]?.kind === 'try') take(pending[i + 1]);
        break;
      }
    }
  }
  // Offered beside a course block when it was not queued.
  const page = paper && paper.open[0];
  const alternative = page && !queued && (page.kind === 'paper-try' || !reading) && queue.some((m) => m.stepId) ? page : null;

  const weekendStart = weekday(today) === 6 ? today : weekday(today) === 0 ? addDays(today, -1) : null;
  if (weekendStart && !short && !extra) {
    const done = [...state.reviews.values()].some((r) => r.last >= weekendStart);
    const drill = !done && nextDrill(profile, state, today);
    if (drill) take({ id: drill.ref, kind: 'drill', minutes: 10, title: 'Answer one interview question',
      why: 'Once a week, so the real one is not the first.' });
  }

  // Never leave reading hanging: a block read today whose practice is open comes first.
  // Found by what is open, not by which event is newest, so two devices with different clocks agree.
  for (const read of state.today.filter((e) => e.type === 'block_done' && e.kind === 'learn' && state.blocksDone.has(e.ref)).reverse()) {
    const step = steps.find((s) => String(read.ref).startsWith(`${s.id}#`));
    const after = step && ctx.open(step)[0];
    if (after?.kind !== 'try' || state.skipped.has(after.id) || after.id !== `${step.id}#${Number(String(read.ref).split('#')[1]) + 1}`) continue;
    const at = queue.findIndex((m) => m.id === after.id);
    const [queued] = at < 0 ? [null] : queue.splice(at, 1);
    queue.unshift(queued || { ...withWhy(step, after), ...(step.from && { calendar: true }) });
    break;
  }
  // A paper just read is followed by its try, like any other reading.
  if (finished?.kind === 'paper' && state.blocksDone.has(finished.ref) && (!short || finished.day === today)) {
    const id = finished.ref.replace(/#read$/, '#try');
    const own = (content.papers || []).find((p) => `paper:${p.id}#try` === id);
    const next = own && paperList(content, state, week).find((p) => p.id === own.id).open[0];
    if (next && !state.skipped.has(id)) {
      const at = queue.findIndex((m) => m.id === id);
      queue.unshift(at < 0 ? next : queue.splice(at, 1)[0]);
    }
  }
  const thisWeek = content.weeks[week - 1] && questOf(content.weeks[week - 1], week, state);
  return { design: designQueued ? null : design, alternative: queue.some((m) => m.id === alternative?.id) ? null : alternative, quest: thisWeek || null, queue, state, minutes: budget, energy: level, spent, week, done: queue.length === 0, streak: run };
}
