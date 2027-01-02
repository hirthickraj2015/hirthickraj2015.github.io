// One thing at a time: the work block, the proof, the reward, the stage change, the fight.
import { allSteps, stepMissions } from './engine.js';
import { album, climbed, proofProblem, tutorPrompt } from './logic.js';
import { btn, h, link } from './dom.js';
import { local } from './store.js';
import { anatomy, artNum, bar, bossName, daily, firstSentence, hoursMinutes, kindOf, nextLabel, pip, rich, run, shortTitle, strip, tally } from './look.js';
import { albumScene, climbScene, creatureScene, fightScene, stageScene, trophyScene } from './scene.js';
import { acts, bossArt, go, or, split, title } from './shell.js';

/** A clock set back must never add time. */
export const elapsed = (t) => Math.max(0, (t.spent || 0) + (t.since ? Math.max(0, Date.now() - t.since) : 0));
const sentence = (s) => String(s || '').replace(/^Skip (the )?/, '').replace(/^./, (c) => c.toUpperCase());

// ---------- the work block: the climb ----------
/** "Open asyncio docs", from the address when the title says nothing. */
export function openLabel(r, kind) {
  const host = (() => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  return `Open ${/leetcode/.test(host) ? 'on LeetCode' : kind === 'dsa' || !r.title ? `on ${host}` : r.title}`;
}
const climb = (app, before) => { const d = daily(app, app.boss()); return climbScene(artNum(app.boss()), { before: Math.min(6, before), weather: d.weather, sight: d.sight }); };

function stuck(app, mission) {
  const note = h('p', { class: 'help', role: 'status' });
  return h('details', {}, h('summary', {}, 'Stuck?'), h('div', { class: 'row' },
    !mission.small && mission.minutes > 10 && or('Make it 10 minutes', () => app.smaller()),
    or('Ask Claude', () => {
      navigator.clipboard.writeText(tutorPrompt(mission))
        .then(() => { note.textContent = 'Tutor prompt copied. Paste it into Claude.'; window.open('https://claude.ai/new', '_blank', 'noopener,noreferrer'); })
        .catch(() => { note.textContent = 'Could not copy. Select the text below.'; note.after(h('textarea', { rows: 6, readonly: true, 'aria-label': 'Tutor prompt' }, tutorPrompt(mission))); });
    }),
    or('Do something else', () => app.swap(mission))), note);
}

export function focusView(app) {
  const t = app.timer(), m = t.mission, total = m.minutes * 60000, count = climbed(app.plan().state).length;
  const scene = climb(app, count), left = h('strong', { role: 'timer' }), shape = h('span', { class: 'shape' }), over = h('p', { class: 'need', role: 'status' });
  const ending = m.stepId && m.part === m.parts && allSteps(app.content).find((s) => s.id === m.stepId), { breakIt, check } = ending || {};
  const note = app.plan().state.settings.next, wrote = m.lastTime || (note?.stepId && note.stepId === m.stepId && note.text);
  // A link beside work that needs no reading leads away from it: folded there, in plain view when reading is the task.
  const open = m.resource?.url && link(m.resource.url, openLabel(m.resource, m.kind), { class: 'btn open' }), aside = open && ['build', 'try'].includes(m.kind) && m.do && !/^(read|open|watch)\b/i.test(m.do);
  let shown = -1;
  const tick = () => {
    const ms = elapsed(app.timer() || t), f = Math.min(1, ms / total), min = Math.ceil((total - ms) / 60000);
    scene.at01(f);
    if (min === shown) return; shown = min;
    left.textContent = min > 0 ? `${min}\u00a0min left` : `${m.minutes}\u00a0min done`; shape.replaceChildren(strip(1 - f));
    const words = ms >= total ? 'Time. Finish, or keep going for 10\u00a0min.' : ''; if (over.textContent !== words) over.textContent = words;
  };
  tick(); app.every(tick);
  const parked = h('input', { id: 'park', type: 'text', maxlength: 200, autocomplete: 'off' }), said = h('p', { class: 'help', role: 'status' });
  /* A try ends with one line, and so does the middle of a long build. Nobody is held here: it can be skipped. */
  const askLine = () => {
    const line = h('input', { id: 'line', type: 'text', maxlength: 200, autocomplete: 'off', value: local.get(`prep.draft.line.${m.id}`, ''), oninput: () => { need.textContent = ''; local.set(`prep.draft.line.${m.id}`, line.value); } }), need = h('p', { class: 'need', role: 'alert' });
    const end = (fields) => { local.del(`prep.draft.line.${m.id}`); app.finishBlock(fields); };
    ends.replaceChildren(h('form', { class: 'stack', novalidate: true, onsubmit: (e) => { e.preventDefault(); const text = line.value.trim(); if (text.length < 3) { need.textContent = 'Write a few words, or skip it.'; line.focus(); return; } end({ line: text }); } },
      h('label', { for: 'line' }, m.kind === 'try' ? 'What broke, or what did you predict? One line' : 'Halfway. What works so far? One line'), line, need,
      btn('Save and finish', null, 'go', { type: 'submit' }), h('div', { class: 'row' }, or('Skip for now', () => end({ lineSkipped: true })))));
    line.focus();
  };
  const ends = acts(go('Finish', () => {
    if (m.kind === 'paper-try' && !m.small) { app.open({ name: 'prove', mission: m }); return; }
    if (m.kind === 'design' && !m.small) { app.open({ name: 'design', mission: m }); return; }
    if (m.kind !== 'dsa') { if (!m.small && (m.kind === 'try' || m.checkpoint)) askLine(); else app.finishBlock(); return; }
    const how = h('fieldset', { class: 'how' }, h('legend', {}, 'How did it go?'), h('div', { class: 'pair' }, [['failed', 'Not yet'], ['hint', 'Needed a hint'], ['solo', 'Solved it alone']].map(([v, l]) =>
      btn(l, () => app.finishDsa(v, Math.max(5, Math.min(90, Math.round(elapsed(app.timer() || t) / 60000)))), 'pick'))));
    ends.replaceChildren(how); how.querySelector('button').focus();
  }));
  return split(app, scene, [
    title(shortTitle(m)),
    m.kind !== 'dsa' && h('p', { class: 'help' }, m.small ? '10 minutes, then stop if you want.' : `${kindOf(m)}${m.parts > 1 ? `, part ${m.part} of ${m.parts}` : ''}`),
    wrote && h('p', { class: 'last' }, h('b', {}, 'You wrote: '), wrote),
    h('dl', { class: 'brief' }, (m.do || m.scope) && [h('dt', {}, 'Do'), h('dd', {}, m.how ? h('b', {}, rich(m.do || m.scope)) : rich(m.do || m.scope), m.how && h('p', {}, rich(m.how)))],
      m.small ? [h('dt', {}, 'End with'), h('dd', {}, 'Get as far as you can. The rest waits for you.')] : m.endWith ? [h('dt', {}, 'End with'), h('dd', {}, rich(m.endWith))] : m.deliverable && [h('dt', {}, 'Make'), h('dd', {}, rich(m.deliverable))]),
    m.visual && h('p', {}, or('See how it works', () => app.open({ name: 'picture', visual: m.visual }))),
    m.askPattern && m.pattern && h('details', {}, h('summary', {}, 'Which pattern is it? Say it, then check'), h('p', {}, String(m.pattern).replace(/_/g, ' '))),
    breakIt && h('details', {}, h('summary', {}, 'Break it, 10 min'), h('p', {}, rich(breakIt))),
    check && !m.small && h('details', {}, h('summary', {}, 'Check your answer'), h('p', {}, rich(check))),
    !aside && open,
    h('div', { class: 'clock' }, shape, left, btn(t.since ? 'Pause' : 'Carry on', (e) => app.toggle(e.currentTarget), 'or')), over,
    aside && h('details', {}, h('summary', {}, 'Something to read'), open),
    m.hint && h('details', {}, h('summary', {}, 'Show a hint'), h('p', {}, rich(m.hint))),
    stuck(app, m),
    m.skip && h('details', {}, h('summary', {}, 'Leave out'), h('p', {}, rich(sentence(m.skip)))),
    h('form', { class: 'park', onsubmit: (e) => { e.preventDefault(); const text = parked.value.trim(); if (!text) return; app.add('note', { ref: m.id, text }); parked.value = ''; said.textContent = 'Parked. You will see it when the day ends.'; } },
      h('label', { for: 'park' }, 'Park a stray thought'), h('div', {}, parked, btn('Park', null, 'or', { type: 'submit' })), said),
    ends,
  ], { back: 'Back', mode: 'focus', play: false, cls: 'p-focus' });
}

// ---------- prove: earn the sticker ----------
const EXAMPLE = 'For example: 14 passed in 2.1 s, or a commit link';
export function proveView(app, mission) {
  const key = `prep.draft.${mission.stepId || mission.id}`, draft = local.get(key, {}), boss = app.boss(), body = anatomy(app, boss), page = album(app.content, app.plan().state, boss.actId);
  const ref = mission.paperId ? `paper:${mission.paperId}` : mission.stepId;
  const save = () => local.set(key, { proof: proof.value, explain: explain.value });
  const fresh = (e) => { e.target.removeAttribute('aria-invalid'); error.textContent = ''; save(); };
  const proof = h('input', { id: 'proof', type: 'text', autocomplete: 'off', value: draft.proof || '', oninput: fresh, 'aria-describedby': 'proof-help' });
  const explain = h('textarea', { id: 'explain', rows: 4, oninput: fresh, 'aria-describedby': 'explain-help' }); explain.value = draft.explain || '';
  const again = h('input', { id: 'again', type: 'checkbox' });
  const error = h('p', { class: 'need', role: 'alert' }), scene = albumScene(body, page, { today: ref, mood: daily(app, boss).mood });
  return split(app, scene, [
    title(`Prove it: ${mission.stepTitle || mission.title}`),
    mission.deliverable && h('p', {}, 'You set out to make: ', rich(mission.deliverable)),
    h('form', { novalidate: true, onsubmit: (e) => {
      e.preventDefault(); proof.removeAttribute('aria-invalid'); explain.removeAttribute('aria-invalid');
      const wrong = proofProblem(proof.value, explain.value);
      if (wrong) { const field = wrong.field === 'proof' ? proof : explain; error.textContent = wrong.message; field.setAttribute('aria-invalid', 'true'); field.focus(); return; }
      local.del(key); app.finishProof(mission, proof.value.trim(), explain.value.trim(), again.checked);
    } },
    h('label', { for: 'proof' }, 'Proof'), proof, h('p', { id: 'proof-help', class: 'help' }, EXAMPLE),
    h('label', { for: 'explain' }, 'Explain it from memory'), explain, h('p', { id: 'explain-help', class: 'help' }, 'Two sentences or more.'),
    h('label', { class: 'check' }, again, h('span', {}, 'Ask me this again tomorrow')),
    error, h('div', { class: 'acts' }, btn('Save proof', null, 'go', { type: 'submit' }))),
  ], { back: 'Back', play: false, cls: 'p-prove' });
}

// ---------- after the work ----------
/** The one next thing, and two ways to rest. */
function onward(app, view) {
  const plan = app.plan(), next = view.next || plan.queue[0];
  const grown = view.before && view.boss && (view.boss.stage || 0) > (view.before.stage || 0);
  const start = () => (view.next ? app.open({ name: 'prove', mission: view.next }) : app.start(next));
  if (grown) return acts(go('See what changed', () => app.open({ name: 'stage', boss: view.boss, next: view.next })));
  const now = app.boss(), fight = now.open && !now.beaten && next?.kind !== 'boss' && or('The fight is open. Go now', () => app.open({ name: 'boss' }));
  if (!next) return acts(go('That is today done', () => app.close()), fight);
  const rest = view.mission?.breakAfter || 5;
  const pause = or(`Take a ${rest} min break`, () => { const end = Date.now() + rest * 60000; pause.disabled = true;
    const show = () => { const n = Math.ceil((end - Date.now()) / 60000), text = n > 0 ? `Break, ${n}\u00a0min left` : 'Break over'; if (pause.textContent !== text) pause.textContent = text; }; show(); app.every(show); });
  const bar = acts(go(nextLabel(next), start), fight, pause, or('Stop here for today', () => app.open({ name: 'done' })));
  if (next.do && next.stepId && !next.small) bar.prepend(h('p', { class: 'help next-do' }, rich(next.do)));
  return bar;
}
/** Two facts: today, and this boss. */
function twoFacts(app, boss) {
  const p = app.progress(), act = boss && p.acts.find((a) => a.id === boss.actId);
  return [act && bar(act.pct, act.partial || 0, `${act.done} of ${act.total} steps proved`, 'big'),
    h('div', { class: 'facts' }, h('p', {}, h('b', {}, hoursMinutes(p.today.doneMinutes)), ' done today'), act && h('p', {}, h('b', {}, `${act.done} of ${act.total}`), ' steps on this boss'))];
}

export function hitView(app, view) {
  const boss = view.boss || app.boss(), body = anatomy(app, boss);
  if (view.boss?.beaten && !view.mission && !view.earned) return trophyView(app, view, boss);
  if (view.earned) {
    const page = album(app.content, app.plan().state, boss.actId), slot = page.slots.find((s) => s.ref === view.earned);
    if (slot) return stickView(app, view, boss, body, page, slot);
  }
  const mission = view.mission, step = mission?.stepId && allSteps(app.content).find((s) => s.id === mission.stepId);
  const at = step && stepMissions(step).filter((m) => m.kind !== 'prove'), cut = at?.filter((m) => app.plan().state.blocksDone.has(m.id)).length;
  const scene = mission ? climb(app, Math.max(0, climbed(app.plan().state).length - 1)) : creatureScene(body, daily(app, boss));
  if (mission) { const play = scene.clip; scene.play = () => play(.72); }
  return split(app, scene, [
    title(view.label),
    step && !mission.small && h('p', { class: 'lead' }, cut >= at.length ? 'Every block of this step is climbed. Only the proof is left.' : `That is ${cut} of ${at.length} in ${step.title}.`),
    step && run(cut, at.length, `${cut} of ${at.length} blocks`),
    mission?.endWith && !mission.small && h('p', { class: 'ended' }, h('b', {}, 'Done: '), rich(mission.endWith)),
    twoFacts(app, view.boss), mission?.stepId && nextTime(app, mission), onward(app, view),
  ]);
}

/** One optional line to find again on the next day. */
function nextTime(app, mission) {
  const input = h('input', { id: 'next-time', type: 'text', maxlength: 160, autocomplete: 'off' }), said = h('p', { class: 'help', role: 'status' });
  // On a phone the form would open under the button bar: the bar lets go, and the form comes to the middle, also when the keyboard opens.
  const show = () => { if (!box.isConnected) window.visualViewport?.removeEventListener('resize', show); else if (box.open) box.scrollIntoView({ block: 'center' }); };
  const box = h('details', { class: 'note', ontoggle: () => { if (!box.open) return; input.focus({ preventScroll: true }); show(); } }, h('summary', {}, 'Leave yourself a note'), h('form', { class: 'park', onsubmit: (e) => { e.preventDefault(); const text = input.value.trim(); if (!text) return; app.nextTime(mission, text); said.textContent = 'Saved. You will see it when you come back to this step.'; } },
    h('label', { for: 'next-time' }, 'Next time, start with'), h('div', {}, input, btn('Save', null, 'or', { type: 'submit' })), said));
  window.visualViewport?.addEventListener('resize', show);
  return box;
}

/** The proof becomes a sticker. A hand places it; a button does the same. */
function stickView(app, view, boss, body, page, slot) {
  const scene = albumScene(body, page, { fresh: slot.placed ? null : view.earned, mood: daily(app, boss).mood });
  const first = firstSentence(view.explain || slot.explain || ''), end = h('div', { class: 'swap' }), say = h('p', { class: 'help', role: 'status' });
  const after = () => { say.textContent = 'It is on the page. You can move it later in the album.'; end.replaceChildren(onward(app, view)); end.querySelector('button').focus({ preventScroll: true }); };
  const put = async (x, y) => {
    say.textContent = 'Placing sticker on the page…';
    end.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const main = end.querySelector('.go');
    if (main) main.textContent = 'Placing…';
    const at = await scene.place(x, y);
    if (!at || !end.isConnected) return; // the page was left meanwhile
    app.add('sticker', { ref: view.earned, ...at });
    after();
  };
  if (view.stuck) { after(); } else {
    say.textContent = 'Drag the sticker onto the page, or let it find its place.';
    end.append(acts(go('Stick it down', () => { view.stuck = true; put(); }), or('Leave it for later', () => { view.stuck = true; after(); say.textContent = 'It waits in its place in the album.'; })));
    scene.drag((x, y) => { view.stuck = true; put(x, y); });
  }
  return split(app, scene, [
    title(view.label), h('p', { class: 'lead' }, slot.title),
    first && h('blockquote', {}, first, h('cite', {}, 'Your words')),
    h('p', {}, h('b', {}, `${page.earned} of ${page.total}`), ' stickers on this page, mini-quests included.'), say, end,
  ]);
}

// ---------- the week is finished: the creature changes ----------
export function stageView(app, view) {
  const boss = app.bosses().find((b) => b.id === view.boss.id) || view.boss, last = Math.max(0, (boss.stages || []).findLastIndex((s) => s.done)), scene = stageScene(anatomy(app, boss), last);
  return split(app, scene, [
    title('It cannot grow that back'),
    h('p', { class: 'lead' }, `${boss.stages[last] ? `“${boss.stages[last].title}”` : 'This part'} is finished. It tried to regrow everything at once, and nothing held.`),
    h('ol', { class: 'stages' }, boss.stages.map((s) => h('li', { class: s.done ? 'on' : '' }, s.title, s.done && h('span', { class: 'sr' }, ', finished')))),
    acts(...(() => { const a = onward(app, { next: view.next }); return [...a.childNodes]; })(), h('div', { class: 'row' }, or('Watch again', () => scene.play()))),
  ]);
}

// ---------- the fight ----------
export function bossView(app, view = {}) {
  const boss = app.boss(), body = anatomy(app, boss), goals = boss.criteria, met = goals.filter((c) => c.met), i = met.length, goal = goals.find((c) => !c.met);
  const from = view.cut ?? i, scene = fightScene(body, goals.length, from); view.cut = undefined;
  if (from < i) scene.play = () => scene.phase(from);
  if (!goal) return trophyView(app, { ...view, still: true }, boss);
  if (!boss.open) {
    return split(app, creatureScene(body, daily(app, boss)), [title(bossName(boss)), h('p', { class: 'lead' }, boss.brief), h('p', {}, boss.opensAfter ? `The fight opens after “${boss.opensAfter.title}”.` : 'The fight opens when every step is proved.'),
      h('ol', { class: 'goals' }, goals.map((c) => h('li', {}, c.label))), acts(go('Back to today', () => app.close()))]);
  }
  const deck = [...app.plan().state.cards.values()].filter((c) => c.deck === boss.actId).sort((a, b) => a.interval - b.interval || a.id.localeCompare(b.id)).slice(0, 5);
  if (!i && !view.ready) {
    return split(app, scene, [title(`The fight: ${bossName(boss)}`), h('p', { class: 'lead' }, `${deck.length ? `${deck.length} ${deck.length === 1 ? 'question' : 'questions'} with no AI and no notes, then ` : ''}${goals.length} proofs.`),
      boss.shipFirst && h('p', {}, h('b', {}, 'Ship first: '), boss.shipFirst), h('ol', { class: 'goals' }, goals.map((c) => h('li', {}, c.label))),
      acts(go('Open the fight', () => (deck.length ? app.open({ name: 'cards', refs: deck.map((c) => c.id), index: 0, fight: true }) : app.open({ name: 'boss', ready: true }))))], { back: 'Back' });
  }
  const last = i === goals.length - 1, input = h('textarea', { id: `p-${goal.id}`, rows: 2, autocomplete: 'off', 'aria-describedby': 'goal-help' }), error = h('p', { class: 'need', role: 'alert' });
  return split(app, scene, [
    h('div', { class: 'top' }, h('ol', { class: 'pips', role: 'img', 'aria-label': `${i} of ${goals.length} proved` }, goals.map((c, k) => h('li', {}, pip(k < i && 'clean', k === i)))), h('span', { class: 'count' }, `${i} of ${goals.length} proved`)),
    h('h1', { class: 'q', tabindex: -1 }, goal.label),
    h('form', { onsubmit: (e) => { e.preventDefault(); const text = input.value.trim(); if (text.length < 4) { error.textContent = 'Add one line of proof first.'; input.focus(); return; } view.cut = i; view.ready = true; app.claim(boss, goal.id, text); } },
      h('label', { for: input.id }, last ? 'Your numbers, in one line' : 'Proof: a link, a number or test output'), input, h('p', { id: 'goal-help', class: 'help' }, EXAMPLE), error,
      h('div', { class: 'acts' }, btn(last ? 'Make the last cut' : 'Cut', null, 'go', { type: 'submit' }))),
    i > 0 && h('details', {}, h('summary', {}, `Proved so far: ${i}`), h('ul', { class: 'plain' }, met.map((c) => h('li', {}, h('span', {}, c.label), h('span', { class: 'help' }, c.proof), or('Undo', () => { app.add('criterion', { ref: c.id, on: false }); app.render(true); }, { 'aria-label': `Undo: ${c.label}` }))))),
  ], { back: 'Back' });
}

const hasPlaceholder = (s) => /\b[XYZ]\b/.test(s);

function hookBlock(app, boss) {
  if (!boss.hook) return null;
  const note = h('p', { class: 'help', role: 'status' });
  const key = `hook:${boss.id}`, draftKey = `prep.hook.${boss.id}`;
  const saved = app.plan().state.settings[key] || local.get(draftKey) || boss.hook;
  if (!hasPlaceholder(boss.hook)) {
    return h('div', { class: 'hook' },
      h('h2', {}, 'What you can say now'),
      h('p', {}, saved),
      or('Copy the sentence', () => navigator.clipboard.writeText(saved).then(() => { note.textContent = 'Copied.'; }, () => { note.textContent = 'Could not copy. Select it instead.'; })),
      note);
  }
  const needNumbers = (s) => hasPlaceholder(s) || !s.trim();
  const help = h('p', { id: 'hook-help', class: 'help' }, needNumbers(saved)
    ? 'Replace X, Y or Z above with your own numbers before copying.'
    : 'Your numbers are filled in. Ready to copy.');
  const copy = or('Copy the sentence', () => {
    const text = box.value.trim();
    if (needNumbers(text)) return;
    if (app.plan().state.settings[key] !== text) app.add('setting', { key, value: text });
    local.del(draftKey);
    navigator.clipboard.writeText(text).then(() => { note.textContent = 'Copied.'; }, () => { note.textContent = 'Could not copy. Select it instead.'; });
  }, { disabled: needNumbers(saved) });
  const box = h('textarea', { id: 'hook-line', rows: 3, 'aria-describedby': 'hook-help', oninput: () => {
    const blocked = needNumbers(box.value);
    copy.disabled = blocked;
    help.textContent = blocked
      ? 'Replace X, Y or Z above with your own numbers before copying.'
      : 'Your numbers are filled in. Ready to copy.';
    note.textContent = '';
    local.set(draftKey, box.value);
  } });
  box.value = saved;
  return h('div', { class: 'hook stack' },
    h('label', { for: 'hook-line' }, 'What you can say now'),
    box, help, h('div', { class: 'row' }, copy), note);
}

export function trophyView(app, view, boss) {
  const n = tally(app, boss), list = app.bosses(), next = list[list.findIndex((b) => b.id === boss.id) + 1];
  const plate = [
    [n.steps, n.steps === 1 ? 'step proved' : 'steps proved'],
    n.hours > 0 && [n.hours, n.hours === 1 ? 'hour' : 'hours'],
    n.days > 0 && [n.days, n.days === 1 ? 'day' : 'days'],
  ].filter(Boolean);
  const trophy = trophyScene(artNum(boss), plate);
  const numbers = boss.criteria.at(-1)?.proof, after = app.content.acts.find((a) => a.id === boss.actId)?.after;
  let scene = trophy;
  if (!view.still) { const fight = fightScene({ ...anatomy(app, boss), beaten: false }, boss.criteria.length, boss.criteria.length - 1); scene = fight;
    fight.play = async () => { await new Promise((r) => { setTimeout(r, A_REST); }); await fight.phase(boss.criteria.length - 1); fight.el.replaceWith(trophy.el); trophy.play(); }; }
  return split(app, scene, [
    title(`${bossName(boss)} is beaten`),
    h('p', { class: 'lead' }, `${n.steps} ${n.steps === 1 ? 'step' : 'steps'} proved${n.hours > 0 ? `, ${hoursMinutes(n.hours * 60)} of work` : ''}${n.days > 0 ? `, ${n.days}\u00a0${n.days === 1 ? 'day' : 'days'}` : ''}.`),
    numbers && h('blockquote', {}, numbers, h('cite', {}, 'Your finishing proof')),
    hookBlock(app, boss),
    after && h('section', {}, h('h2', {}, after.title), h('p', {}, after.text)),
    next && h('div', { class: 'upnext' }, bossArt(next, { shape: true, label: 'The next boss, still in the dark' }), h('p', {}, h('b', {}, bossName(next)), h('span', {}, next.brief))),
    acts(go(view.still ? 'Back to today' : 'Meet the next one', () => app.go('today'))),
  ], { act: artNum(boss), play: !view.still, cls: 'p-trophy' });
}
const A_REST = 400;
