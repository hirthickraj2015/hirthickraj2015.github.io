// Pure planner: no DOM, no storage, no clock. Every function takes the day it works for.

const PROVE_MIN = 10;
/** About a minute a question, in steps of five. A short day gets a short round. */
const cardsMinutes = (n) => (n > 5 ? 10 : 5);
const SHORT_ROUND = 5;
const SHORT_DAY = 30;
const DSA_MINUTES = { easy: 25, medium: 35, hard: 45 };
/** A missed coding problem comes back after 2 days, then 7, then 21. */
const RETRY_DAYS = [2, 7, 21];
/** No new problems while this many missed ones are waiting. */
const RETRY_PAUSE = 3;
const CARD_CAP = 8;
const NEW_STARTER_PER_DAY = 2;
/** A card retires after this many clean recalls in a row at 30 days or more. */
const RETIRE_AFTER = 3;
const QUEST_MIN = 5;
const QUEST_LATER_DAYS = 7;
const PAPER_READ_MIN = 20;
const PAPER_TRY_MIN = 25;
const PAPER_GAP_DAYS = 7;
const DESIGN_MIN = 45;
const DESIGN_GAP_DAYS = 7;
const BOSS_MIN = 15;
/** A day with no time chosen, breaks included. Both can be set. */
const WEEKDAY_MIN = 210;
const WEEKEND_MIN = 360;
/** From an hour up, this much of the day is work and the rest is breaks. */
const WORK_SHARE = 0.8;
/** How much of the work should be project work. A pull, never a promise. */
const PROJECT_SHARE = { weekday: 0.5, weekend: 0.65 };
/** The pull is judged over this many worked days, so days off change nothing. */
const PULL_DAYS = 5;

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
const isWeekend = (day) => weekday(day) % 6 === 0;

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
  const long = (card.interval || 0) >= 30;
  const clean = grade <= 2 ? 0 : (card.clean || 0) + (long ? 1 : 0);
  return { ...card, ef, interval, reps, clean, due: addDays(day, interval) };
}
export const isRetired = (card) => (card.clean || 0) >= RETIRE_AFTER;

export function derive(events, content, today, ctx = content && context(content), merged = mergeEvents(events)) {
  const s = {
    stepDone: new Map(), blocksDone: new Set(), blockMinutes: new Map(), criteria: new Map(), dsa: new Map(),
    cards: new Map(), milestones: new Map(), reviews: new Map(), skipped: new Set(), settings: {}, dayPlan: null,
    stories: new Map(), applied: new Map(), notes: [], activeDays: new Set(), today: [],
    reviewedToday: 0, newStarterToday: 0, firstDay: null,
    questsWon: new Set(), papersDone: new Map(), paperStarts: new Map(), postponed: new Map(), prs: new Map(), designDays: new Map(), stickers: new Map(),
  };
  const starter = new Map((content?.cards || []).map((c) => [c.id, c]));
  const planned = ctx?.planned() ?? new Map();
  // Undoing a step opens its stage again, so the win that came with it goes too.
  const stageOf = new Map((content?.weeks || []).filter((w) => w.quest?.id && !w.quest.fight).flatMap((w) => w.steps.map((st) => [st.id, w.quest.id])));
  for (const e of merged) {
    const day = e.day || String(e.ts).slice(0, 10);
    if (ACTIVE.has(e.type)) {
      s.activeDays.add(day);
      if (!s.firstDay || day < s.firstDay) s.firstDay = day;
    }
    if (day === today) s.today.push(e);
    switch (e.type) {
      case 'day_plan': if (day === today) s.dayPlan = { minutes: Number(e.minutes) || 0, more: !!e.more }; break;
      case 'block_done': {
        // A short session counts its real minutes and leaves the rest of the block open.
        const sum = (s.blockMinutes.get(e.ref) || 0) + (e.minutes || 0);
        s.blockMinutes.set(e.ref, sum);
        if (e.minutes == null || sum >= (planned.get(e.ref) ?? 0)) s.blocksDone.add(e.ref);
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
      case 'step_undo': s.questsWon.delete(stageOf.get(e.ref)); s.stepDone.delete(e.ref); s.blocksDone.delete(`${e.ref}#prove`); s.blockMinutes.delete(`${e.ref}#prove`); break;
      case 'criterion': s.criteria.set(e.ref, { on: !!e.on, proof: e.proof || '', imported: !!e.imported }); break;
      case 'dsa': {
        const list = s.dsa.get(e.ref) || [];
        list.push({ day, result: e.result, minutes: e.minutes || 0 });
        s.dsa.set(e.ref, list);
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
  // Words written for an old boss follow it to the boss it became part of.
  for (const [from, to] of Object.entries(content?.bossMap || {})) s.settings[`hook:${to}`] ??= s.settings[`hook:${from}`];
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
const up5 = (n) => Math.ceil(n / 5) * 5;
const to5 = (n) => (n > 0 ? Math.max(5, Math.round(n / 5) * 5) : 0);
/** What is left of a block. Rounded up, so finishing it always closes it. */
const rest = (m, spent) => ({ ...m, minutes: Math.max(5, up5(m.minutes - spent)) });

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

// What to do and when to stop, for a course that does not say it block by block.
const PLAIN = {
  learn: (k, n) => [`Read part ${k} of ${n}. Copy each example.`, 'One sentence on what you just read.'],
  try: (k, n) => [`Redo part ${k} of ${n} without looking.`, 'It runs, or you know what broke.'],
  build: (k, n) => [`Build part ${k} of ${n}.`, 'One more thing runs.'],
  interview: (k, n) => [`Answer out loud, round ${k} of ${n}.`, 'One answer you would give again.'],
  recall: (k, n) => [`Write what you remember, round ${k} of ${n}.`, 'A list of what you missed.'],
};

export function stepMissions(step) {
  const total = step.minutes || 25;
  const base = { stepId: step.id, stepTitle: step.title, resource: step.resource, ...(step.visual && { visual: step.visual }) };
  const project = step.kind === 'build' || !VERB[step.kind] && step.kind !== 'learn';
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
  const pairs = step.kind === 'learn' ? 2 : 1;
  blocks = blocks.map((m, i) => {
    const own = step.blocks?.[i];
    const plain = (PLAIN[m.kind] || PLAIN.build)(Math.floor(i / pairs) + 1, blocks.length / pairs);
    return { ...m, id: `${step.id}#${i}`, part: i + 1, parts: blocks.length, side: project ? 'project' : 'learning',
      do: own?.do || plain[0], endWith: own?.endWith || plain[1], ...(own?.how && { how: own.how }),
      // A long build stops once, halfway, for one line on where it stands.
      ...(project && total > 120 && i + 1 === Math.ceil(blocks.length / 2) && { checkpoint: true }) };
  });
  blocks.push({ ...base, id: `${step.id}#prove`, kind: 'prove', minutes: PROVE_MIN, title: `Prove it: ${step.title}`,
    side: project ? 'project' : 'learning', do: 'Paste your proof, then explain it from memory.', endWith: step.deliverable,
    deliverable: step.deliverable, scope: 'Paste your proof, then explain it from memory.' });
  return blocks;
}

export function openMissions(step, state, all) {
  if (state.stepDone.has(step.id)) return [];
  return (all || stepMissions(step)).filter((m) => !state.blocksDone.has(m.id) || m.kind === 'prove').map((m) => {
    const spent = m.kind === 'prove' ? 0 : state.blockMinutes.get(m.id) || 0;
    return spent ? rest(m, spent) : m;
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
// The end of each week (a stage of the boss). Won by proving its core steps. A quest that is a fight of its
// own asks for a proof on each goal instead.
function questOf(week, position, state) {
  const quest = week.quest;
  if (!quest?.id) return null;
  const criteria = (quest.criteria || []).map((c) => {
    const got = state.criteria.get(c.id);
    // Goals ticked in the old tracker were done before proofs were asked. They stay done.
    const beforeProofs = !!got?.on && !!got.imported && !got.proof?.trim();
    return { ...c, on: !!got?.on, proof: got?.proof || '', beforeProofs, met: beforeProofs || (!!got?.on && !!got?.proof?.trim()) };
  });
  const core = week.steps.filter(isCore);
  const proved = core.filter((s) => state.stepDone.has(s.id)).length;
  const ready = core.length > 0 && proved === core.length;
  const fight = quest.fight || null;
  // A recorded win stands unless a goal was unticked afterwards.
  const claimed = (criteria.length > 0 && criteria.every((c) => c.met))
    || (state.questsWon.has(quest.id) && criteria.every((c) => state.criteria.get(c.id)?.on !== false));
  const won = claimed || (!fight && ready);
  const total = fight ? criteria.length : core.length;
  return { id: quest.id, title: quest.title, week: position, weekNum: week.num, act: week.act, criteria, fight, ready, won, total,
    met: won ? total : fight ? criteria.filter((c) => c.met).length : proved };
}
export const quests = (content, state) => content.weeks.map((w, i) => questOf(w, i + 1, state)).filter(Boolean);

const questMission = (q) => ({ id: `quest:${q.id}`, kind: 'quest', questId: q.id, minutes: QUEST_MIN, week: q.week, side: 'project',
  title: `Win the fight: ${q.fight.name || q.title}`, do: 'Add one proof line to each goal.', endWith: 'Every goal has its proof.' });

/** The oldest finished week whose own fight is still open and was not put off lately. */
export function nextQuest(content, state, today) {
  const q = quests(content, state).find((x) => {
    const later = state.postponed.get(`quest:${x.id}`);
    return x.fight && x.ready && !x.won && !(later && diffDays(later, today) < QUEST_LATER_DAYS);
  });
  return q ? questMission(q) : null;
}

// ---------- papers ----------
export function paperMissions(p) {
  const base = { paperId: p.id, side: 'learning', stepTitle: p.title, parts: 2, why: p.why, resource: { title: p.title, url: p.url } };
  return [
    { ...base, id: `paper:${p.id}#read`, kind: 'paper', part: 1, minutes: PAPER_READ_MIN, title: `Read the paper: ${p.title}`,
      scope: `Before you open it, turn this into one question and read to answer it: ${p.why}`,
      do: 'Turn the title into one question, then read for the answer.', endWith: 'The answer in one sentence.' },
    { ...base, id: `paper:${p.id}#try`, kind: 'paper-try', part: 2, minutes: PAPER_TRY_MIN, title: `Try the paper's idea: ${p.title}`,
      scope: 'Close the paper first.', deliverable: p.exercise, do: 'Close the paper and try its idea.', endWith: 'Something you made, however small.' },
  ];
}

/** Comes before the other papers. */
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
        return spent ? rest(m, spent) : m;
      });
    return { ...p, unlockWeek, unlocked: unlockWeek <= week, done, started: state.paperStarts.get(p.id) || null, open };
  });
}

/**
 * The one paper for now: the one in progress, else the next unlocked one if none began in the last week,
 * must-reads first.
 */
export function nextPaper(content, state, today, week) {
  const list = paperList(content, state, week);
  const free = (p) => p.open.length && !state.skipped.has(p.open[0].id);
  const going = list.filter((p) => p.started && !p.done).sort((a, b) => a.started.localeCompare(b.started))[0];
  if (going) return free(going) ? going : null;
  if ([...state.paperStarts.values()].some((day) => diffDays(day, today) < PAPER_GAP_DAYS)) return null;
  return list.filter((p) => p.unlocked && !p.done && free(p))
    .sort((a, b) => required(b) - required(a) || a.unlockWeek - b.unlockWeek)[0] || null;
}

/** The first day another paper may be started, or null if today will do. */
export function paperGapEnds(state, today) {
  const last = [...state.paperStarts.values()].sort().pop();
  return last && diffDays(last, today) < PAPER_GAP_DAYS ? addDays(last, PAPER_GAP_DAYS) : null;
}

// ---------- system design practice ----------
export const designMission = (t) => ({ id: `design:${t.id}`, topicId: t.id, kind: 'design', side: 'learning', minutes: DESIGN_MIN, stepTitle: t.title,
  title: `Design it: ${t.title}`, why: 'A design round is answered out loud, from nothing.',
  scope: 'Answer first, on paper, without looking anything up: requirements and numbers, then the design, then how it fails.',
  do: 'Answer out loud and on paper, from nothing.', endWith: 'Numbers, a design, and how it fails.' });

/** Topics never done first, in order; then the one done longest ago. */
export function nextDesign(content, state) {
  const day = (t) => state.designDays.get(`design:${t.id}`) || '';
  return [...(content.designTopics || [])].sort((a, b) => day(a).localeCompare(day(b)))[0] || null;
}

/** One practice a week, in the bosses that ask for it: 'offer' beside the day's work, or 'queue' in it. */
function weeklyDesign(content, state, today, week) {
  const act = content.acts.find((a) => a.id === content.weeks[week - 1]?.act);
  if (!act?.design) return null;
  if ([...state.designDays.values()].some((d) => diffDays(d, today) < DESIGN_GAP_DAYS)) return null;
  const topic = nextDesign(content, state);
  return topic && !state.skipped.has(`design:${topic.id}`) ? { ...designMission(topic), queued: act.design === 'queue' } : null;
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
  const minutesOf = (list) => list.reduce((n, m) => n + m.minutes, 0);
  // The core steps of an act, in blocks and minutes: the creature's tiles and every bar.
  const count = (act) => {
    const out = { total: 0, open: 0, minutes: 0, openMin: 0, provedMin: 0, steps: 0, proved: 0 };
    for (const step of steps) {
      if (step.act !== act.id || !isCore(step)) continue;
      const all = missions(step), rest = open(step), size = minutesOf(all);
      out.total += all.length; out.open += rest.length; out.minutes += size; out.openMin += minutesOf(rest); out.steps += 1;
      if (state.stepDone.has(step.id)) { out.proved += 1; out.provedMin += size; }
    }
    return out;
  };
  return {
    steps, missions, open, minutesOf, byId: new Map(steps.map((s) => [s.id, s])),
    acts: [...content.acts].sort((a, b) => a.num - b.num),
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

// ---------- where the work stands ----------
const criteriaOf = (act, state) => (act.boss?.criteria || []).map((c) => {
  const got = state.criteria.get(c.id);
  return { ...c, on: !!got?.on, proof: got?.proof || '', met: !!got?.on && !!got?.proof?.trim() };
});

/**
 * The first unproved core step, boss by boss, or the fight of a boss whose steps are all proved.
 * Nothing else moves it: not cards, coding, skips or work done early. Null when everything is done.
 */
function hereOf(state, ctx) {
  for (const act of ctx.acts) {
    const core = ctx.steps.filter((s) => s.act === act.id && isCore(s));
    const step = core.find((s) => !state.stepDone.has(s.id));
    if (step) return { act, step, week: step.week, fight: false };
    const goals = criteriaOf(act, state);
    if (core.length && goals.some((c) => !c.met)) return { act, step: null, week: core.at(-1).week, fight: true };
  }
  return null;
}

const isStarted = (act, state, ctx) => !!state.settings[`start:${act.id}`]
  || ctx.steps.some((s) => s.act === act.id && isCore(s) && state.stepDone.has(s.id));
/** A boss can stay out of the whole-course numbers for good, so that starting it never makes progress fall. */
const isCounted = (act) => act.counted !== false;
const hours = (min) => (min > 0 ? Math.max(1, Math.round(min / 60)) : 0);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const shortDay = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

// ---------- bosses ----------
export function bosses(content, state, today, ctx = context(content).with(state)) {
  return ctx.acts.map((act) => {
    const boss = act.boss;
    const m = ctx.act(act);
    const core = ctx.steps.filter((s) => s.act === act.id && isCore(s));
    // The fight opens when all its goals can be done. A goal names the step it waits for; without that, every step.
    const waits = (boss.criteria || []).map((c) => ctx.byId.get(c.step));
    const gates = waits.length && waits.every(Boolean) ? ctx.steps.filter((s) => waits.includes(s)) : core;
    const locked = gates.filter((s) => !state.stepDone.has(s.id));
    const criteria = criteriaOf(act, state);
    const beaten = criteria.length > 0 && criteria.every((c) => c.met);
    // One stage per week of the act, in course order.
    const stages = content.weeks.map((w, at) => ({ w, at })).filter(({ w }) => w.act === act.id).map(({ w, at }) => {
      const list = w.steps.filter(isCore).map((s) => ({ id: s.id, title: s.title, done: state.stepDone.has(s.id) }));
      return { week: at + 1, title: w.theme, core: list, done: list.length > 0 && list.every((s) => s.done),
        questWon: questOf(w, at + 1, state)?.won ?? null };
    });
    const gate = locked.at(-1);
    return {
      stages, stage: stages.filter((s) => s.done).length, creature: act.creature,
      actId: act.id, num: act.num, title: act.title, id: boss.id, name: boss.name, brief: boss.brief, hook: boss.hook,
      week: boss.week, shipFirst: boss.shipFirst || '', criteria, beaten, open: core.length > 0 && locked.length === 0,
      // Beaten with every step proved. A boss beaten early still has work in it.
      finished: m.steps > 0 && m.proved === m.steps && (beaten || !criteria.length),
      counted: isCounted(act), stepsToOpen: locked.length,
      opensAfter: gate ? { id: gate.id, title: gate.title, no: numberOf(gate, ctx) } : null,
      tiles: m.total, broken: m.total - m.open, health: beaten ? 0 : m.total ? m.open / m.total : 0, hoursLeft: hours(m.openMin),
    };
  });
}

export const currentBoss = (list) => list.find((b) => !b.finished && b.tiles) || list[list.length - 1];

// ---------- outside dates ----------
/** Only dates set by someone else, such as an application closing. The course itself has none. */
export const milestones = (content, state) => (content.milestones || []).filter((m) => m.outside)
  .sort((a, b) => a.date.localeCompare(b.date))
  .map((m) => ({ ...m, on: !!state.milestones.get(m.id) }));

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
  return { count };
}

// ---------- what a day is made of ----------
export function dueCards(content, state, today) {
  const room = Math.max(0, CARD_CAP - state.reviewedToday);
  // Missed ones first, then the longest waiting, then cards never asked yet.
  const turn = (c) => (c.lastGrade === 1 ? 0 : c.last || c.reps ? 1 : 2);
  const due = [...state.cards.values()].filter((c) => c.due <= today && !isRetired(c))
    .sort((a, b) => turn(a) - turn(b) || a.due.localeCompare(b.due) || a.id.localeCompare(b.id)).slice(0, room);
  const fresh = Math.max(0, NEW_STARTER_PER_DAY - state.newStarterToday);
  const starters = (content.cards || []).filter((c) => !state.cards.has(c.id)).slice(0, Math.min(fresh, room - due.length));
  return [...due, ...starters];
}

function dsaMission(p, retry) {
  return { id: p.id, kind: 'dsa', side: 'learning', minutes: dsaMinutes(p), problem: p.title, retry,
    title: `${retry ? 'Solve again' : 'Solve'} ${p.title} without AI`, why: p.why,
    scope: 'No AI for this one. Say your approach out loud before you type.',
    do: retry ? 'Name the pattern first. Then solve it without AI.' : 'Say your approach out loud, then solve it without AI.',
    endWith: 'It passes, or you know where you got stuck.', askPattern: retry,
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
  const due = list.filter((p) => (retryOn(state, p.id) ?? '9999') <= today);
  const retry = due.find((p) => !state.skipped.has(p.id));
  if (retry) return dsaMission(retry, true);
  if (due.length >= RETRY_PAUSE) return null;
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

// ---------- the day ----------
const valid = (n) => Number(n) >= 15 && Number(n);
/** The usual minutes of a weekday or a weekend day, breaks included. Today's own choice never changes it. */
export const usualMinutes = (content, state, today) => (isWeekend(today) ? valid(state.settings.weekendMinutes) || WEEKEND_MIN : valid(state.settings.weekdayMinutes) || WEEKDAY_MIN);

const sum = (list) => list.reduce((n, m) => n + m.minutes, 0);
const isPair = (a, b) => (a?.kind === 'learn' && b?.kind === 'try' && a.stepId === b.stepId)
  || (a?.kind === 'paper' && b?.kind === 'paper-try' && a.paperId === b.paperId);

/**
 * The break after each item, and which half of a long day it is in. From an hour up: 5 minutes after a block,
 * 15 near the middle from two hours, and a 30 minute break between the halves from five hours.
 * `before` is work already done today, so a plan changed at noon does not get a second lunch.
 */
function breaksFor(list, day, before = 0) {
  const gaps = list.map(() => 0);
  if (day < 60) return { gaps, turn: -1 };
  let since = 0, acc = before, turn = -1, best = Infinity;
  const middle = (before + sum(list)) / 2;
  list.forEach((m, i) => {
    since += m.minutes; acc += m.minutes;
    if (i === list.length - 1) return;
    if (since >= 20) { gaps[i] = 5; since = 0; }
    const off = Math.abs(acc - middle);
    if (day >= 120 && gaps[i] && off < best && !(day >= 300 && isPair(m, list[i + 1]))) { best = off; turn = i; }
  });
  if (best > middle / 2) turn = -1;
  if (turn >= 0) gaps[turn] = day >= 300 ? 30 : 15;
  return { gaps, turn };
}
const wallOf = (list, day, before) => sum(list) + breaksFor(list, day, before).gaps.reduce((n, g) => n + g, 0);

/** What must be proved before a step may start. Only earlier steps, so nothing can wait for itself. */
function needsOf(step, ctx, counts) {
  if (step.needs) return step.needs.map((id) => ctx.byId.get(id)).filter((s) => s && s.id !== step.id && counts(s));
  if (step.kind === 'learn') return [];
  const at = ctx.steps.indexOf(ctx.byId.get(step.id));
  return ctx.steps.filter((s, i) => i < at && s.week === step.week && counts(s) && (step.kind !== 'build' || s.kind === 'learn'));
}

/** Project and learning minutes of the last few worked days, as minutes owed to project work. */
function owed(merged, today, ctx) {
  const share = (day) => (isWeekend(day) ? PROJECT_SHARE.weekend : PROJECT_SHARE.weekday);
  const days = new Map();
  for (const e of merged) {
    if (!e.minutes || !(e.day <= today) || (e.type !== 'block_done' && e.type !== 'dsa')) continue;
    const kind = e.kind === 'prove' ? ctx.byId.get(String(e.ref).split('#')[0])?.kind : e.kind;
    const project = e.type === 'block_done' && ['build', 'boss', 'quest'].includes(kind);
    days.set(e.day, (days.get(e.day) || 0) + e.minutes * share(e.day) - (project ? e.minutes : 0));
  }
  return [...days].sort(([a], [b]) => b.localeCompare(a)).slice(0, PULL_DAYS).reduce((n, [, m]) => n + m, 0);
}

/** Chooses and orders the work for the rest of a day, from one state. `room` is what is left of it. */
function choose({ content, profile, state, merged, today, day, before, room, ctx, extra }) {
  const out = [], done = new Set(state.stepDone.keys()), taken = new Set();
  const over = day <= SHORT_DAY ? 0 : day < 60 ? 5 : 10;
  const fits = (unit) => sum(out) + sum(unit) <= room.work + over && wallOf([...out, ...unit], day, before) <= room.wall + over;
  let debt = owed(merged, today, ctx);
  const share = isWeekend(today) ? PROJECT_SHARE.weekend : PROJECT_SHARE.weekday;
  const take = (unit) => {
    for (const m of unit) {
      out.push(m); taken.add(m.id);
      if (m.kind === 'prove') done.add(m.stepId);
      if (m.kind !== 'cards') debt += m.minutes * share - (m.side === 'project' ? m.minutes : 0);
    }
  };
  const added = (s) => !!state.settings[`add:${s.id}`];
  const skipped = (s) => state.skipped.has(s.id) || ctx.missions(s).some((m) => state.skipped.has(m.id));
  const counts = (s) => isCore(s) || added(s);
  const withWhy = (step, m) => ({ ...m, why: step.why, week: step.week });
  const openOf = (s) => (done.has(s.id) || skipped(s) ? [] : ctx.open(s).filter((m) => !taken.has(m.id)));
  const ready = (s) => needsOf(s, ctx, counts).every((n) => done.has(n.id));
  // Read and try stay together.
  const unitOf = (s) => openOf(s).slice(0, 2).filter((m, i, two) => !i || isPair(two[0], m)).map((m) => withWhy(s, m));
  const ordered = ctx.acts.flatMap((a) => ctx.steps.filter((s) => s.act === a.id));
  const weeks = [...new Set(ordered.map((s) => s.week))];
  const sideOf = (s) => ctx.missions(s)[0].side;
  /** The next startable step of each side, in the first week that has any: never reading from a later week. */
  const startable = () => {
    const wanted = ordered.filter((s) => added(s) && openOf(s).length && ready(s));
    for (const week of weeks) {
      const list = [...wanted, ...ordered.filter((s) => s.week === week && isCore(s) && openOf(s).length && ready(s))];
      if (list.length) return { project: list.find((s) => sideOf(s) === 'project'), learning: list.find((s) => sideOf(s) === 'learning') };
    }
    return {};
  };

  const here = hereOf(state, ctx);
  const boss = here?.fight && !state.skipped.has(`boss:${here.act.boss.id}`) ? { id: `boss:${here.act.boss.id}`, kind: 'boss',
    side: 'project', minutes: BOSS_MIN, title: `Claim the win over ${here.act.boss.name}`, why: 'Every step is proved. Add one proof line to each goal.',
    do: 'Add one proof line to each goal.', endWith: 'Every goal has its proof.' } : null;
  const first = here?.step && openOf(here.step).length && ready(here.step) ? here.step : null;
  const any = () => { const s = startable(); return s.project && debt > 0 ? s.project : s.learning || s.project; };

  if (extra) {
    // One more: a single unit, whatever the time.
    const step = first || any();
    const dsa = nextDsa(content, state, today, here?.week ?? weeks.length);
    const paper = nextPaper(content, state, today, here?.week ?? weeks.length);
    return step ? unitOf(step) : boss ? [boss] : dsa ? [dsa] : paper ? paper.open : [];
  }
  if (room.work < 10) return out;

  const cards = dueCards(content, state, today).slice(0, day <= SHORT_DAY ? SHORT_ROUND : CARD_CAP);
  if (cards.length) {
    take([{ id: `cards:${today}`, kind: 'cards', side: 'learning', minutes: cardsMinutes(cards.length), refs: cards.map((c) => c.id),
      title: cardsTitle(cards.length), why: 'Stops what you learnt from fading.',
      do: 'Answer each one before you turn it over.', endWith: 'Every card graded.' }]);
  }
  // Where the course stands comes before coding, papers and questions, whatever the length of the day.
  const quest = nextQuest(content, state, today);
  const lead = first || (!boss && any()) || null;
  if (boss) take([{ ...boss, minutes: Math.min(BOSS_MIN, Math.max(5, room.work + over - sum(out))) }]);
  if (lead) {
    const unit = unitOf(lead);
    if (fits(unit)) take(unit);
    else if (fits(unit.slice(0, 1))) take(unit.slice(0, 1));
    else if (!boss && room.work - sum(out) >= 5) {
      const part = Math.floor((room.work - sum(out)) / 5) * 5;
      take([{ ...unit[0], minutes: Math.min(part, unit[0].minutes), small: part < unit[0].minutes }]);
    }
  }
  if (day < 60) return out;
  if (quest && fits([quest])) take([quest]);

  const week = here?.week ?? weeks.length;
  const dsa = day >= 90 && nextDsa(content, state, today, week);
  if (dsa && fits([dsa])) take([dsa]);
  const paper = day >= 120 && nextPaper(content, state, today, week);
  if (paper && fits(paper.open)) take(paper.open);
  const saturday = weekday(today) === 6 ? today : addDays(today, -1);
  const asked = [...state.reviews.values()].some((r) => r.last >= saturday);
  const drill = isWeekend(today) && !asked && nextDrill(profile, state, today);
  if (drill && fits([drillMission(drill)])) take([drillMission(drill)]);
  const design = day >= 120 && weeklyDesign(content, state, today, week);
  if (design?.queued && fits([design])) take([design]);

  for (;;) {
    const next = startable();
    const unit = (debt > 0 ? [next.project, next.learning] : [next.learning, next.project])
      .filter(Boolean).map(unitOf).find(fits);
    if (!unit) break;
    take(unit);
  }

  // Cards, the fight, where the course stands, coding, then the rest: one step at a time, in the order chosen.
  const groups = [];
  const groupOf = (m) => m.stepId || m.paperId || m.id;
  for (const m of out) if (!groups.includes(groupOf(m))) groups.push(groupOf(m));
  const rank = (m) => (m.kind === 'cards' ? 0 : m.kind === 'boss' || m.kind === 'quest' ? 1 : m.stepId && m.stepId === lead?.id ? 2
    : m.kind === 'dsa' ? 3 : m.stepId ? 4 : 5);
  const sorted = out.map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m) - rank(b.m) || groups.indexOf(groupOf(a.m)) - groups.indexOf(groupOf(b.m)) || a.i - b.i).map((x) => x.m);
  const inOrder = (list) => list.every((m, i) => {
    if (i && (isPair(m, list[i - 1]) || list.slice(0, i).some((x) => x.stepId && x.stepId === m.stepId && x.part > m.part))) return false;
    if (m.kind === 'learn' && list.some((x) => isPair(m, x)) && !isPair(m, list[i + 1])) return false;
    if (m.kind === 'prove' && list.slice(i + 1).some((x) => x.stepId === m.stepId)) return false;
    const step = m.stepId && ctx.byId.get(m.stepId);
    return !step || needsOf(step, ctx, counts).every((n) => state.stepDone.has(n.id) || list.slice(0, i).some((x) => x.id === `${n.id}#prove`));
  });
  const plan = day >= 300 && !before ? bothHalves(sorted, day, inOrder) : sorted;
  // A new order can move a break. The last extra gives way before the day runs long.
  while (plan.length > 1 && wallOf(plan, day, before) > room.wall + over) {
    const last = plan.findLastIndex((m) => m.kind !== 'cards' && m.stepId !== lead?.id);
    if (last < 0) break;
    plan.splice(isPair(plan[last - 1], plan[last]) ? last - 1 : last, isPair(plan[last - 1], plan[last]) ? 2 : 1);
  }
  return plan;
}

/** A long day has building in both halves when the order allows it. */
function bothHalves(list, day, inOrder) {
  const builds = (part) => part.some((m) => m.kind === 'build');
  const good = (order) => { const { turn } = breaksFor(order, day); return turn >= 0 && builds(order.slice(0, turn + 1)) && builds(order.slice(turn + 1)); };
  if (good(list) || list.filter((m) => m.kind === 'build').length < 2) return list;
  // Move one run of items, the smallest change first.
  const fixed = list.findIndex((m) => m.kind !== 'cards' && m.kind !== 'boss');
  for (let size = 1; size < list.length; size += 1) {
    for (let from = fixed; from + size <= list.length; from += 1) {
      const run = list.slice(from, from + size), rest = [...list.slice(0, from), ...list.slice(from + size)];
      for (let to = fixed; to <= rest.length; to += 1) {
        const order = [...rest.slice(0, to), ...run, ...rest.slice(to)];
        // The day still opens with the same step.
        if (to !== from && order[fixed].id === list[fixed].id && good(order) && inOrder(order)) return order;
      }
    }
  }
  return list;
}

const cardsTitle = (n) => `Review ${n} ${n === 1 ? 'card' : 'cards'}`;
const drillMission = (d) => ({ id: d.ref, kind: 'drill', side: 'learning', minutes: 10, title: 'Answer one interview question',
  why: 'Once a week, so the real one is not the first.', do: 'Answer out loud before you look.', endWith: 'One point you missed, or none.' });

/** Choices that plan the day again. Anything else only ticks items off. */
const CHOICE = /^(weekdayMinutes|weekendMinutes|workShare|add:.*|start:.*)$/;
const isChoice = (e) => ['day_plan', 'skip', 'step_undo'].includes(e.type) || (e.type === 'setting' && CHOICE.test(e.key));
const TOUCH = new Set(['cards', 'learn', 'paper', 'drill']);

/**
 * Today. The list is planned once, from the morning or from today's last choice, and then only ticked off,
 * so nothing new appears halfway. `extra` adds one unit after the day is done.
 */
export function planDay({ events, content, profile, today, minutes, extra = false }) {
  const merged = mergeEvents(events);
  const ctx = context(content);
  const state = derive(merged, content, today, ctx, merged);
  const dayEvents = merged.filter((e) => e.day === today);
  const anchor = dayEvents.findLastIndex(isChoice);
  const early = new Set(dayEvents.slice(0, anchor + 1)), since = dayEvents.slice(anchor + 1);
  const baseEvents = extra ? merged : merged.filter((e) => e.day !== today || early.has(e));
  const base = extra ? state : derive(baseEvents, content, today, ctx, baseEvents);

  // "Only 15 minutes" counts from the moment it was chosen, so work before it is not in the sum.
  const reset = dayEvents.findLastIndex((e) => e.type === 'day_plan');
  const from = reset >= 0 && dayEvents[reset].more ? reset : -1;
  const roundOf = (list) => { const n = new Set(list.filter((e) => e.type === 'card_review' && !String(e.ref).startsWith('drill:')).map((e) => e.ref)).size; return n ? cardsMinutes(n) : 0; };
  const worked = (list) => list.reduce((n, e) => n + (e.type === 'block_done' || e.type === 'dsa' ? e.minutes || 0 : 0), 0)
    + roundOf(list);
  const before = worked(dayEvents.slice(from + 1, anchor + 1));
  const day = valid(minutes) || valid(state.dayPlan?.minutes) || usualMinutes(content, state, today);
  const share = Math.min(1, Math.max(0.5, Number(state.settings.workShare) || WORK_SHARE));
  const work = day < 60 ? day : Math.round((day * share) / 5) * 5;
  const room = { work: work - before, wall: day - Math.round(before / (day < 60 ? 1 : share)) };
  const planned = choose({ content, profile, state: base, merged: baseEvents, today, day, before, room, ctx: ctx.with(base), extra });
  ctx.with(state);

  // ---------- what is done ----------
  const logged = (id, list = dayEvents) => list.filter((e) => e.ref === id && (e.type === 'block_done' || e.type === 'dsa'));
  const spentOn = (id) => logged(id).reduce((n, e) => n + (e.minutes || 0), 0);
  const didToday = (type, test = () => true) => since.some((e) => e.type === type && test(String(e.ref)));
  const isDone = (m) => {
    if (m.kind === 'cards') return m.refs.every((ref) => state.cards.get(ref)?.last === today);
    if (m.kind === 'dsa') return logged(m.id, since).length > 0;
    if (m.kind === 'drill') return state.reviews.get(m.id)?.last === today;
    if (m.kind === 'design') return state.designDays.get(m.id) === today;
    if (m.kind === 'boss') return criteriaOf(content.acts.find((a) => `boss:${a.boss.id}` === m.id), state).every((c) => c.met);
    if (m.kind === 'quest') return quests(content, state).some((q) => q.id === m.questId && q.won);
    return state.blocksDone.has(m.id) || state.stepDone.has(m.stepId) || state.papersDone.has(m.paperId)
      || (!!m.small && logged(m.id, since).length > 0);
  };
  // Another problem or question solved today stands in for the planned one.
  const replaced = (m) => !isDone(m) && ((m.kind === 'dsa' && didToday('dsa')) || (m.kind === 'drill' && didToday('card_review', (r) => r.startsWith('drill:'))));
  const entryOf = (m) => {
    const finished = isDone(m), gone = state.blockMinutes.get(m.id) || 0;
    const spent = ['cards', 'drill', 'boss', 'quest'].includes(m.kind) ? (finished ? m.minutes : 0) : to5(spentOn(m.id));
    // Minutes spent since the plan was made come off an open block.
    const now = gone - (base.blockMinutes.get(m.id) || 0);
    // A round left halfway goes on with the questions not asked yet.
    if (m.kind === 'cards' && !finished) { const refs = m.refs.filter((ref) => state.cards.get(ref)?.last !== today); m = { ...m, refs, title: cardsTitle(refs.length) }; }
    return { m, done: finished, spent, left: finished ? 0 : m.small || now <= 0 ? m.minutes : rest(m, now).minutes };
  };
  const list = planned.filter((m) => !replaced(m)).map(entryOf);
  const listed = new Set(list.map((x) => x.m.id));

  // Work done today that the plan does not hold: before a change of plan, or picked by hand.
  const everything = lookup(content, ctx, state, profile);
  const others = [];
  const note = (m, spent) => { if (m && !listed.has(m.id)) { listed.add(m.id); others.push({ m, done: true, spent, left: 0 }); } };
  if (state.reviewedToday && !list.some((x) => x.m.kind === 'cards')) note({ id: `cards:${today}`, kind: 'cards', side: 'learning', minutes: roundOf(dayEvents) }, roundOf(dayEvents));
  for (const e of state.today) {
    const ref = String(e.ref);
    if (e.type === 'block_done' || e.type === 'dsa') note(everything.get(ref), to5(spentOn(ref)));
    else if (e.type === 'step_done' && state.stepDone.has(ref)) note(everything.get(`${ref}#prove`), to5(spentOn(`${ref}#prove`)));
    else if (e.type === 'card_review' && ref.startsWith('drill:')) note(everything.get(ref), 10);
  }
  // A page read by hand is followed by its try: reading never stays hanging.
  const read = state.today.filter((e) => e.type === 'block_done' && (e.kind === 'learn' || e.kind === 'paper') && state.blocksDone.has(e.ref)).at(-1);
  const after = read && everything.get(read.kind === 'paper' ? String(read.ref).replace(/#read$/, '#try')
    : String(read.ref).replace(/#(\d+)$/, (_, n) => `#${Number(n) + 1}`));
  if (after && isPair(everything.get(read.ref), after) && !isDone(after) && !state.skipped.has(after.id)) {
    const at = list.findIndex((x) => x.m.id === after.id), open = list.findIndex((x) => !x.done);
    if (at > open) list.splice(open, 0, ...list.splice(at, 1));
    else if (at < 0 && !planned.some((m) => m.id === read.ref)) list.splice(open < 0 ? list.length : open, 0, entryOf(after));
  }

  // ---------- breaks, halves and rows ----------
  const halves = day >= 300 && !extra;
  const { gaps, turn } = breaksFor(list.map((x) => ({ ...x.m, minutes: x.done ? x.m.minutes : x.left + x.spent })), day, before);
  const late = halves && turn < 0 && before > sum(planned);
  list.forEach((x, i) => { x.gap = extra ? 0 : gaps[i]; x.half = halves && (late || (turn >= 0 && i > turn)) ? 2 : 1; });
  others.forEach((x) => { x.gap = 0; x.half = 1; });
  const wrote = state.settings.next;
  const queue = list.filter((x) => !x.done).map(({ m, left, gap, half }) => ({ ...m, minutes: left, breakAfter: gap, half,
    ...(wrote?.text && m.stepId && wrote.stepId === m.stepId && { lastTime: wrote.text }) }));
  const rows = rowsOf([...others, ...list], queue[0], content, state, ctx);
  const leftMinutes = sum(queue), doneMinutes = rows.reduce((n, r) => n + r.doneMinutes, 0);
  const breakMinutes = queue.slice(0, -1).reduce((n, m) => n + m.breakAfter, 0);

  // ---------- something else instead ----------
  const here = hereOf(state, ctx), week = here?.week ?? content.weeks.length;
  const counts = (s) => isCore(s) || !!state.settings[`add:${s.id}`];
  const keyOf = (m) => m.stepId || m.paperId || m.questId || m.id;
  const now = queue[0];
  const startableNow = (m) => m.kind !== 'prove' && !(['try', 'paper-try'].includes(m.kind) && m.part > 1)
    && (!m.stepId || needsOf(ctx.byId.get(m.stepId), ctx, counts).every((s) => state.stepDone.has(s.id)));
  const design = weeklyDesign(content, state, today, week);
  const paper = nextPaper(content, state, today, week)?.open[0], drill = nextDrill(profile, state, today);
  const seen = new Set();
  const choices = !now ? [] : [...queue.filter((m) => !seen.has(keyOf(m)) && seen.add(keyOf(m))),
    nextDsa(content, state, today, week), paper, design, drill && drillMission(drill)]
    // Never something longer than the day itself.
    .filter((m) => m && keyOf(m) !== keyOf(now) && m.minutes <= day && startableNow(m));

  const project = sum(planned.filter((m) => m.side === 'project')), total = sum(planned.filter((m) => m.kind !== 'cards'));
  const bossPlanned = planned.some((m) => m.kind === 'boss');
  return {
    state, queue, list: rows, minutes: day, plannedMinutes: doneMinutes + leftMinutes, doneMinutes, leftMinutes, breakMinutes,
    finishIn: leftMinutes + breakMinutes, halves, or: choices[0] || null, orTouch: choices.find((m) => TOUCH.has(m.kind)) || null,
    opensAfter: project ? null : nextOpening(base, ctx, counts), split: { project, learning: sum(planned) - project },
    mostly: !total ? null : project < total * 0.35 ? 'reading' : project > total * 0.65 ? 'building' : null,
    // The last step was proved today: the fight is offered at once, outside the day's total.
    fightReady: !!here?.fight && !bossPlanned && !state.skipped.has(`boss:${here.act.boss.id}`), fightBoss: here?.fight ? here.act.id : null,
    quest: content.weeks[week - 1] ? questOf(content.weeks[week - 1], week, state) : null,
    design: design && !planned.some((m) => m.id === design.id) ? design : null,
    week, done: queue.length === 0, streak: streak(state, today),
  };
}

/** The step to prove before the next build may start. */
function nextOpening(state, ctx, counts) {
  const open = (s) => isCore(s) && !state.stepDone.has(s.id);
  const line = ctx.acts.flatMap((a) => ctx.steps.filter((s) => s.act === a.id));
  const build = line.find((s) => open(s) && s.kind === 'build');
  if (!build) return null;
  const gate = needsOf(build, ctx, counts).filter((s) => !state.stepDone.has(s.id)).at(-1)
    || line.filter((s) => open(s) && s.week < build.week).at(-1);
  return gate ? { stepId: gate.id, title: gate.title, stepNo: numberOf(gate, ctx) } : null;
}
const numberOf = (step, ctx) => ctx.steps.filter((s) => s.act === step.act && isCore(s)).findIndex((s) => s.id === step.id) + 1 || null;

/** Every mission there is, by id, so that anything done today has a name. */
function lookup(content, ctx, state, profile) {
  return new Map([...ctx.steps.flatMap((s) => ctx.missions(s).map((m) => ({ ...m, week: s.week }))),
    ...(content.retired || []).filter((s) => !ctx.byId.has(s.id) && s.kind).flatMap(stepMissions),
    ...(content.papers || []).flatMap(paperMissions), ...(content.dsa || []).map((p) => dsaMission(p, false)),
    ...(content.designTopics || []).map(designMission), ...drillList(profile).map(drillMission)].map((m) => [m.id, m]));
}

/** One row per step or other item, with a piece for each block of the step. */
function rowsOf(entries, now, content, state, ctx) {
  const rows = new Map();
  for (const { m, done, spent, left, half } of entries) {
    const id = m.stepId || (m.paperId ? `paper:${m.paperId}` : m.id);
    const earlier = [`${id}|2`, `${id}|1`].map((k) => rows.get(k)).find((r) => r && r.half === half);
    const key = `${id}|${half}`;
    const row = earlier || { id, key, stepId: m.stepId || null, half, doneMinutes: 0, minutes: 0, missions: [], open: [], all: [] };
    row.all.push(m); row.missions.push(m.id);
    row.doneMinutes += spent; row.minutes += spent + left;
    if (!done) row.open.push(m);
    rows.set(key, row);
  }
  return [...rows.values()].map(({ open, all, ...row }) => {
    const m = open[0] || all.at(-1), step = m.stepId && (ctx.byId.get(m.stepId) || (content.retired || []).find((s) => s.id === m.stepId));
    const isNow = !!now && row.missions.includes(now.id);
    const act = m.kind === 'boss' && content.acts.find((a) => `boss:${a.boss.id}` === m.id);
    return { ...row, kind: step ? step.kind : m.kind,
      title: m.kind === 'cards' ? 'Questions from memory' : m.kind === 'dsa' ? `${m.retry ? 'Solve again: ' : ''}${m.problem}`
        : act ? `The fight: ${act.boss.name}` : m.stepTitle || m.title,
      status: !open.length ? 'done' : isNow ? 'now' : 'open', part: m.part || null, parts: m.parts || null, touch: TOUCH.has(m.kind),
      pips: !step ? [] : stepMissions(step).map((b) => ({ done: state.stepDone.has(step.id) || (b.kind !== 'prove' && state.blocksDone.has(b.id)),
        now: b.id === now?.id, prove: b.kind === 'prove', today: row.missions.includes(b.id) })) };
  });
}

// ---------- progress ----------
/** Whole numbers that add up to `total`, in proportion to `sizes`. */
function shares(sizes, total) {
  const all = sizes.reduce((n, x) => n + x, 0);
  if (!all) return sizes.map(() => 0);
  const exact = sizes.map((x) => (x * total) / all), out = exact.map(Math.floor);
  const order = exact.map((x, i) => ({ i, rest: x - out[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (let k = 0, left = total - out.reduce((n, x) => n + x, 0); k < left; k += 1) out[order[k].i] += 1;
  return out;
}
const percent = (part, all) => (all > 0 ? Math.floor((part * 100) / all + 1e-9) : 0);

/**
 * Where everything stands: the only place progress is counted. Counts are proved core steps; percentages are the
 * share of core minutes proved, rounded down.
 */
export function progress(content, state, today, plan = null) {
  const ctx = context(content).with(state);
  const here = hereOf(state, ctx);
  const list = bosses(content, state, today, ctx);
  const line = ctx.acts.flatMap((a) => ctx.steps.filter((s) => s.act === a.id && isCore(s)));
  const after = line.filter((s) => !state.stepDone.has(s.id) && s.id !== here?.step?.id
    && (!here || ctx.acts.indexOf(ctx.acts.find((a) => a.id === s.act)) >= ctx.acts.indexOf(here.act)));
  const nextId = after[0]?.id;
  const quest = new Map(quests(content, state).map((q) => [q.week, q]));
  const counts = ctx.acts.map((act) => ctx.act(act));
  const weights = shares(counts.map((c, i) => (list[i].counted ? c.minutes : 0)), 100);
  const sumOf = (key) => counts.reduce((n, c, i) => n + (list[i].counted ? c[key] : 0), 0);
  const whole = sumOf('minutes');
  const weightOf = (min) => Math.round((min * 1000) / whole) / 10;
  const hereAt = here ? ctx.acts.indexOf(here.act) : -1;
  const following = ctx.acts.findIndex((_, i) => i > hereAt && counts[i].steps && !list[i].finished);

  const stepRow = (s) => {
    const all = ctx.missions(s), open = ctx.open(s), proved = state.stepDone.has(s.id), optional = !isCore(s);
    return { id: s.id, no: optional ? null : numberOf(s, ctx), title: s.title, kind: s.kind, minutes: ctx.minutesOf(all), deliverable: s.deliverable,
      status: proved ? 'done' : s.id === here?.step?.id ? 'now' : s.id === nextId ? 'next' : 'later', optional,
      blocksDone: all.length - open.length, blocks: all.length,
      weight: optional || !list[ctx.acts.findIndex((a) => a.id === s.act)].counted ? null : weightOf(ctx.minutesOf(all)),
      importance: s.importance || null, visual: s.visual || null, skills: s.skills || [] };
  };
  const acts = ctx.acts.map((act, i) => {
    const c = counts[i], boss = list[i], pct = percent(c.provedMin, c.minutes);
    const weeks = boss.stages.map((stage, at) => {
      const week = content.weeks[stage.week - 1], steps = ctx.steps.filter((s) => s.week === stage.week);
      const core = steps.filter(isCore), q = quest.get(stage.week);
      const proved = core.filter((s) => state.stepDone.has(s.id));
      const size = (of) => of.reduce((n, s) => n + ctx.minutesOf(ctx.missions(s)), 0);
      return { num: at + 1, title: week.theme, done: proved.length, total: core.length, pct: percent(size(proved), size(core)),
        weight: boss.counted && whole ? weightOf(size(core)) : null,
        status: core.length && proved.length === core.length ? 'done' : !here?.fight && here?.week === stage.week ? 'now'
          : core.some((s) => s.id === nextId) ? 'next' : 'later',
        quest: q ? { id: q.id, title: q.title, met: q.met, total: q.total, won: q.won, fight: q.fight } : null, steps: steps.map(stepRow) };
    });
    return { id: act.id, num: act.num, name: boss.name, title: act.title, creature: act.creature, importance: act.importance || null,
      status: boss.finished ? 'done' : i === hereAt ? 'now' : i === following ? 'next' : 'later',
      done: c.proved, total: c.steps, pct, partial: percent(c.minutes - c.openMin, c.minutes) - pct, weight: boss.counted ? weights[i] : null,
      counted: boss.counted, started: isStarted(act, state, ctx), hoursLeft: boss.hoursLeft,
      fight: { open: boss.open, met: boss.criteria.filter((x) => x.met).length, total: boss.criteria.length, beaten: boss.beaten, opensAfter: boss.opensAfter }, weeks };
  });

  const counted = acts.filter((a) => a.counted);
  const hoursLeft = counted.reduce((n, a) => n + a.hoursLeft, 0);
  const row = here && acts[hereAt], open = here?.step ? ctx.open(here.step) : [];
  const planned = new Set((plan?.list || []).map((r) => r.stepId));
  const brief = (s) => ({ id: s.id, no: numberOf(s, ctx), title: s.title, kind: s.kind, minutes: ctx.minutesOf(ctx.open(s)), actId: s.act,
    actNum: ctx.acts.find((a) => a.id === s.act).num });
  return {
    overall: { done: sumOf('proved'), total: sumOf('steps'), pct: percent(sumOf('provedMin'), whole), minutesLeft: sumOf('openMin'),
      hoursDone: Math.max(0, hours(whole) - hoursLeft), hoursLeft, bossesDone: counted.filter((a) => a.status === 'done').length, bossesTotal: counted.length },
    here: here && { actId: row.id, actNum: row.num, acts: acts.length, week: content.weeks.filter((w, i) => w.act === row.id && i < here.week).length,
      weeks: row.weeks.length, stageTitle: content.weeks[here.week - 1].theme, stepId: here.step?.id || null, stepTitle: here.step?.title || null,
      stepNo: here.step ? numberOf(here.step, ctx) : null, steps: row.total, part: open[0]?.part || null,
      parts: here.step ? ctx.missions(here.step).length - 1 : null, fight: here.fight, partial: row.partial },
    acts, side: {
      coding: { done: (content.dsa || []).filter((p) => dsaBroken(p, state)).length, total: (content.dsa || []).length },
      papers: { done: (content.papers || []).filter((p) => state.papersDone.has(p.id)).length, total: (content.papers || []).length } },
    today: { list: plan?.list || [], doneItems: (plan?.list || []).filter((r) => r.status === 'done').map(({ id, title, kind, doneMinutes }) => ({ id, title, kind, minutes: doneMinutes })),
      doneMinutes: plan?.doneMinutes || 0, plannedMinutes: plan?.plannedMinutes || 0, leftMinutes: plan?.leftMinutes || 0, finishIn: plan?.finishIn || 0 },
    next: [here?.step, ...after].filter((s) => s && !planned.has(s.id)).slice(0, 3).map(brief),
    skills: skillsOf(content, state, ctx, here, nextId),
  };
}

/** The concepts of the course, each filling up as its steps are proved. */
function skillsOf(content, state, ctx, here, nextId) {
  const old = new Set((content.retired || []).map((s) => s.id));
  return (content.skills || []).map((k) => {
    const steps = [...new Set(k.steps || [])].filter((id) => ctx.byId.has(id) || (old.has(id) && state.stepDone.has(id)));
    const done = steps.filter((id) => state.stepDone.has(id)).length;
    const act = ctx.acts.find((a) => a.id === (k.act || ctx.byId.get(steps.find((id) => ctx.byId.has(id)))?.act));
    const isHere = !!here?.step && steps.includes(here.step.id);
    return { id: k.id, name: k.name, plain: k.plain, depth: k.depth, level: k.level, why: k.why || '', visual: k.visual || null, steps,
      done, total: steps.length, here: isHere, actId: act?.id || null, actNum: act?.num || null,
      status: steps.length && done === steps.length ? 'done' : isHere ? 'now' : steps.includes(nextId) ? 'next' : 'later' };
  });
}
