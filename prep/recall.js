// The recall round: try, reveal, compare, one cut. Also the first part of a boss fight.
import { addDays, allSteps, previewDays, recallRound } from './engine.js';
import { A } from './art.js';
import { btn, h, link } from './dom.js';
import { anatomy, daily, inDays, nextLabel, pip, rich, sharpness, shortDay, shuffled, tool } from './look.js';
import { fightScene, recallScene } from './scene.js';
import { acts, go, or, split, title } from './shell.js';

const FORM = { why: 'Explain why', breaks: 'What breaks?', bug: 'Find the bug', order: 'Put the steps in order. Type the letters.' };
const GRADE = { miss: 1, near: 2, clean: 3 };
const ABC = 'ABCDEFGHIJ';

export function cardsView(app, view) {
  const boss = app.boss(), body = anatomy(app, boss);
  const cards = view.refs.map(app.card).filter(Boolean);
  view.round ||= recallRound({ cards, forms: app.content.forms, today: app.today, state: app.plan().state });
  const { round } = view, results = view.results ||= [];
  if (!round.length) { queueMicrotask(() => app.close()); return h('div'); }
  const scene = view.fight ? fightScene(body, boss.criteria.length, boss.criteria.filter((c) => c.met).length) : recallScene(body, round.length, daily(app, boss));
  const say = h('p', { class: 'sr', role: 'status' }), panel = h('div', { class: 'swap' });
  let streak = 0;
  const put = (cls, focus, ...kids) => { panel.className = `swap ${cls}`; panel.replaceChildren(...kids.flat().filter(Boolean)); window.scrollTo(0, 0); panel.querySelector(focus)?.focus({ preventScroll: true }); };
  const pips = (at) => h('ol', { class: 'pips', role: 'img', 'aria-label': `Question ${Math.min(at + 1, round.length)} of ${round.length}` }, round.map((_, k) => h('li', {}, pip(results[k]?.g, k === at))));
  const head = (at, words) => h('div', { class: 'top' }, pips(at), h('span', { class: 'count' }, words));

  function question() {
    const i = results.length; if (i >= round.length) return finish();
    const q = round[i], card = app.card(q.id), kept = card?.reps ? card.interval : 0;
    const mixed = q.steps && shuffled(q.steps, app.today, q.id);
    const answer = h('textarea', { id: 'answer', rows: 2, autocomplete: 'off', placeholder: 'Say it in your own words', 'aria-describedby': 'need' });
    const need = h('p', { class: 'need', id: 'need', role: 'status' });
    let loud = false; const ok = () => loud || answer.value.trim().length > 2;
    const paint = () => { panel.classList.toggle('ready', ok()); if (ok()) need.textContent = ''; };
    const nudge = () => { need.textContent = 'Try first. A few words, or say it out loud.'; answer.focus(); A.mo(answer, [{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { d: 220, fill: 'none' }); };
    const next = (sure) => () => { if (!ok()) return nudge(); scene.windup?.(sure); reveal(i, q, mixed, answer.value.trim(), sure); };
    const aloud = or('I said it out loud', () => { loud = !loud; aloud.setAttribute('aria-pressed', String(loud)); paint(); if (loud) panel.querySelector('#sure').focus(); }, { 'aria-pressed': 'false' });
    answer.addEventListener('input', paint);
    answer.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (ok()) panel.querySelector('#sure').focus(); else nudge(); } });
    put('p-ask', '#answer', head(i, `${i + 1} of ${round.length}`),
      FORM[q.form] && h('p', { class: 'form' }, FORM[q.form]),
      h('h1', { class: 'q', tabindex: -1 }, rich(q.front)),
      mixed && h('ol', { class: 'steps' }, mixed.map((s, k) => h('li', {}, h('b', {}, ABC[k]), h('span', {}, rich(s.v))))),
      !view.fight && h('p', { class: 'meta' }, tool(kept, true), h('span', {}, kept ? `Remembered for ${kept}\u00a0${kept === 1 ? 'day' : 'days'}` : 'New to your memory')),
      h('label', { class: 'sr', for: 'answer' }, 'Your answer, from memory'), answer, need,
      h('div', { class: 'acts' }, h('div', { class: 'row' }, aloud), h('div', { class: 'pair' }, btn('Not sure', next(false), 'pick', { id: 'unsure' }), btn('Sure', next(true), 'pick', { id: 'sure' }))));
    scene.aim(i);
  }

  /** Own words can be wrong too: the checked key point, or the source, stands beside them before grading. */
  const key = (q) => { const step = /^recall\./.test(q.id) && allSteps(app.content).find((s) => `recall.${s.id}` === q.id); if (!step) return null;
    return (step.keyPoint || step.resource?.url) && h('div', {}, h('h2', {}, 'Check it against'), step.keyPoint && h('p', {}, rich(step.keyPoint)), step.resource?.url && link(step.resource.url, step.resource.title || 'The source', { class: 'link-hit' })); };
  const both = (q, mixed, said) => h('div', { class: 'both' }, h('div', {}, h('h2', {}, 'You said'), h('p', {}, said || 'Said out loud.')),
    h('div', { class: 'theirs' }, h('h2', { tabindex: -1 }, q.deck === 'recall' ? 'Your words then' : 'The card says'), mixed && h('p', {}, h('b', {}, q.steps.map((_, k) => ABC[mixed.findIndex((m) => m.i === k)]).join(' '))), h('p', {}, rich(q.back))), key(q));

  function reveal(i, q, mixed, said, sure) {
    const card = app.card(q.id), back = (g) => previewDays(card, GRADE[g], app.today), fresh = !card?.reps;
    put('p-reveal', '.theirs h2', head(i, sure ? 'You were sure' : 'You were not sure'), h('h1', { class: 'q small', tabindex: -1 }, rich(q.front)), both(q, mixed, said),
      q.line && h('p', { class: 'help' }, `Your line from last time: ${q.line}`),
      fresh && h('p', { class: 'help' }, 'New cards always come back tomorrow.'),
      h('div', { class: 'acts pair', role: 'group', 'aria-label': 'How did your answer compare?' }, [['miss', 'Missed it'], ['near', 'Nearly'], ['clean', 'Had it']].map(([g, l]) =>
        btn([l, !fresh && h('small', {}, `back ${inDays(back(g))}`)].filter(Boolean), () => grade(i, q, mixed, said, sure, g, back(g)), 'pick', { 'data-g': g }))));
  }

  function grade(i, q, mixed, said, sure, g, days) {
    const card = app.card(q.id), was = card?.reps ? card.interval : 0, slow = g === 'miss' && sure, date = shortDay(addDays(app.today, days));
    const save = (line) => { if (!view.fight || g !== 'clean' || !card?.due || card.due <= app.today) app.add('card_review', { ref: q.id, grade: GRADE[g], sure, form: q.form, ...(line && { line }) }); };
    results[i] = { g, q, days, was, up: g === 'clean' && days >= 3 && sharpness(days) > sharpness(was) };
    streak = g === 'clean' ? streak + 1 : 0;
    scene.strike(i, { g, date, level: Math.max(1, sharpness(was)), streak, slow });
    say.textContent = g === 'clean' ? `Clean. Back ${inDays(days)}.` : g === 'near' ? `Nearly. Back ${inDays(days)}.` : 'Missed. It waits here until tomorrow.';
    if (!slow) { save(); question(); return; }
    /* sure but wrong: slow down, compare, write one line */
    const line = h('input', { id: 'line', type: 'text', autocomplete: 'off', required: true, minlength: 4, maxlength: 200 });
    const on = (text) => { results[i].line = text; save(text); scene.rest?.(); question(); };
    put('p-fix', '#line', head(i, 'Back tomorrow'), h('h1', { tabindex: -1 }, 'You were sure, and it is different.'), both(q, mixed, said),
      h('form', { onsubmit: (e) => { e.preventDefault(); on(line.value.trim()); } }, h('label', { for: 'line' }, 'What will you say tomorrow? One line'), line,
        h('div', { class: 'acts' }, btn('Keep this line', null, 'go', { type: 'submit' }), h('div', { class: 'row' }, or('Go on without it', () => on(''))))));
  }

  function finish() {
    app.settle?.();
    if (view.fight) { app.open({ name: 'boss', ready: true }); return; }
    const clean = results.filter((r) => r.g === 'clean').length, left = results.length - clean, up = results.find((r) => r.up), next = app.plan().queue[0];
    put('p-result', 'h1', h('h1', { tabindex: -1 }, left ? `${clean} cut clean, ${left} still holding on` : clean === 1 ? 'Cut clean' : `All ${clean} cut clean`),
      h('p', { class: 'lead' }, up ? `One got sharper: you now keep it for ${up.days}\u00a0${up.days === 1 ? 'day' : 'days'}.` : left ? 'Nothing was lost. What you missed is marked and comes back.' : 'Every answer held.'),
      h('ul', { class: 'tools' }, results.map((r) => h('li', {}, tool(r.g === 'miss' ? 0 : r.days, r.g === 'miss'), h('div', {}, h('b', {}, rich(r.q.front)), r.line && h('q', {}, r.line)), h('span', {}, `back ${r.days <= 1 ? 'tomorrow' : shortDay(addDays(app.today, r.days))}`)))),
      next ? acts(go(nextLabel(next), () => app.start(next)), or('Stop here for today', () => app.open({ name: 'done' }))) : acts(go('That is today done', () => app.close())));
  }
  const el = split(app, scene, [panel, say], { back: 'Back', play: false, cls: 'live' });
  queueMicrotask(question);
  return el;
}
