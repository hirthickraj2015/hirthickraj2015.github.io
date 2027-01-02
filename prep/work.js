// Design practice, interview drill, stories, and mini-quests.
import { drillList, nextDrill, previewDays, quests } from './engine.js';
import { DESIGN_CHECK, album, climbed, suggestProof } from './logic.js';
import { btn, h } from './dom.js';
import { local } from './store.js';
import { anatomy, artNum, daily, inDays, pip, rich, tool } from './look.js';
import { albumScene, climbScene, creatureScene } from './scene.js';
import { acts, go, or, split, title } from './shell.js';

const EXAMPLE = 'For example: 14 passed in 2.1 s, or a commit link';
/** Interviews belong to the last boss, however many there are. */
const lastBoss = (app) => app.bosses().at(-1);
const figure7 = (app) => { const b = lastBoss(app); return creatureScene(anatomy(app, b), daily(app, b)); };

// ---------- design practice ----------
export function designView(app, mission) {
  const draftKey = `prep.draft.${mission.id}`, boss = app.boss(), d = daily(app, boss);
  const scene = climbScene(artNum(boss), { before: Math.min(6, climbed(app.plan().state).length), weather: d.weather, sight: d.sight });
  const panel = h('div', { class: 'swap' });

  function write() {
    const error = h('p', { class: 'need', role: 'alert' });
    const answer = h('textarea', { id: 'design', rows: 5, 'aria-describedby': 'design-help', oninput: () => {
      answer.removeAttribute('aria-invalid'); error.textContent = ''; local.set(draftKey, answer.value);
    } });
    answer.value = local.get(draftKey, '');
    panel.replaceChildren(
      title(mission.stepTitle || mission.title),
      mission.scope && h('p', { class: 'lead' }, mission.scope),
      h('label', { for: 'design' }, 'Your design'),
      answer,
      h('p', { id: 'design-help', class: 'help' }, 'Cover users and numbers, data flow, first bottleneck, failure modes, and one trade-off.'),
      error,
      acts(go('Compare with checklist', () => {
        const text = answer.value.trim();
        if (text.length < 80) {
          error.textContent = 'Write your own design first: a few sentences at least.';
          answer.setAttribute('aria-invalid', 'true');
          answer.focus();
          return;
        }
        compare(text);
      })),
    );
  }

  function compare(text) {
    const theirs = h('h2', { tabindex: -1 }, 'A strong answer covers');
    panel.replaceChildren(
      title(mission.stepTitle || mission.title),
      h('div', { class: 'both' },
        h('div', {}, h('h2', {}, 'Your design'), h('p', {}, text)),
        h('div', { class: 'theirs' }, theirs, h('ul', { class: 'points' }, DESIGN_CHECK.map((line) => h('li', {}, line))))),
      acts(go('Save design', () => { local.del(draftKey); app.finishDesign(mission, text); }),
        or('Edit my design', () => { write(); document.getElementById('design')?.focus(); })),
    );
    window.scrollTo(0, 0);
    theirs.focus({ preventScroll: true });
  }

  write();
  return split(app, scene, [panel], { back: 'Back', play: false, cls: 'p-design' });
}

// ---------- interview drill ----------
const DRILL_GRADES = [[1, 'Missed it'], [2, 'Hard'], [3, 'Good'], [4, 'Easy']];

export function drillView(app, view) {
  view.seen ||= new Set();
  const state = app.plan().state, scene = figure7(app);
  const drill = (view.ref && drillList(app.profile).find((d) => d.ref === view.ref))
    || nextDrill(app.profile, state, app.today, view.seen);
  if (!drill) {
    return split(app, scene, [
      title('No questions left'),
      h('p', { class: 'lead' }, 'You have been through every question for now.'),
      acts(go('Back to interview', () => app.close())),
    ], { act: artNum(lastBoss(app)), play: false });
  }
  view.ref = drill.ref;
  const panel = h('div', { class: 'swap' });
  const prev = state.reviews.get(drill.ref), kept = prev?.reps ? prev.interval : 0;

  function ask() {
    const answer = h('textarea', { id: 'drill-answer', rows: 3, placeholder: 'Say it out loud, or jot down key points',
      oninput: () => { view.typed = answer.value; } });
    answer.value = view.typed || '';
    panel.replaceChildren(
      drill.topic && h('p', { class: 'form' }, drill.topic),
      h('h1', { class: 'q', tabindex: -1 }, rich(drill.q)),
      h('p', { class: 'meta' }, tool(kept, !kept || prev?.due <= app.today),
        h('span', {}, kept ? `Remembered for ${kept}\u00a0${kept === 1 ? 'day' : 'days'}` : 'New question')),
      h('label', { for: 'drill-answer' }, 'Your answer, out loud or typed'),
      answer,
      acts(go('Show strong points', () => reveal(answer.value.trim())),
        !view.single && or('Skip question', () => {
          view.seen.add(drill.ref); view.ref = null; view.typed = ''; app.render(true);
        })),
    );
  }

  function reveal(said) {
    const back = (g) => previewDays(prev, g, app.today), fresh = !prev?.reps;
    const theirs = h('h2', { tabindex: -1 }, 'Strong answers mention');
    panel.replaceChildren(
      drill.topic && h('p', { class: 'form' }, drill.topic),
      h('h1', { class: 'q small', tabindex: -1 }, rich(drill.q)),
      h('div', { class: 'both' },
        h('div', {}, h('h2', {}, 'Your answer'), h('p', {}, said || 'Said out loud.')),
        h('div', { class: 'theirs' }, theirs,
          h('ul', { class: 'points' }, (drill.strongPoints || []).map((p) => h('li', {}, rich(p)))),
          drill.trap && h('p', {}, h('b', {}, 'Trap to avoid: '), rich(drill.trap)),
          drill.followUp && h('p', {}, h('b', {}, 'Follow-up: '), rich(drill.followUp)))),
      fresh && h('p', { class: 'help' }, 'New question: Good checks back tomorrow first, Easy jumps to 4 days.'),
      h('div', { class: 'acts' },
        h('div', { class: 'grades-4', role: 'group', 'aria-label': 'How well did you know it?' },
          DRILL_GRADES.map(([g, label]) => btn([label, h('small', {}, `back ${inDays(back(g))}`)], () => {
            app.add('card_review', { ref: drill.ref, grade: g });
            view.seen.add(drill.ref);
            view.ref = null;
            view.typed = '';
            if (view.single) app.hit({ before: app.boss(), minutes: 10, falling: 0, label: 'Question answered.' });
            else app.render(true);
          }, 'pick')))),
    );
    window.scrollTo(0, 0);
    theirs.focus({ preventScroll: true });
  }

  ask();
  return split(app, scene, [panel], { back: view.single ? 'Back' : 'Stop drilling', act: artNum(lastBoss(app)), play: false, cls: 'p-drill' });
}

// ---------- stories ----------
export function storyView(app, view) {
  view.passed ||= new Set();
  const questions = app.profile?.questions || [], state = app.plan().state, scene = figure7(app);
  const open = questions.filter((x) => !state.stories.has(x.id));
  const q = open.find((x) => !view.passed.has(x.id));
  if (!q) {
    return split(app, scene, [
      title(open.length ? 'Skipped for now' : 'Every story saved'),
      h('p', { class: 'lead' }, open.length
        ? `${open.length} ${open.length === 1 ? 'question is' : 'questions are'} still open whenever you come back.`
        : 'Every story question has an answer saved in your bank.'),
      acts(go('Back to interview', () => app.close()),
        open.length > 0 && or('Show skipped questions', () => { view.passed.clear(); app.render(true); })),
    ], { act: artNum(lastBoss(app)), play: false });
  }
  const draftKey = `prep.draft.story.${q.id}`, saved = questions.length - open.length;
  const error = h('p', { class: 'need', role: 'alert' });
  const text = h('textarea', { id: 'story', rows: 5, 'aria-describedby': 'story-help', oninput: () => {
    text.removeAttribute('aria-invalid'); error.textContent = ''; local.set(draftKey, text.value);
  } });
  text.value = local.get(draftKey, '');
  return split(app, scene, [
    h('div', { class: 'top' }, h('span', { class: 'form' }, 'Story bank'), h('span', { class: 'count' }, `${saved} of ${questions.length} saved`)),
    h('h1', { class: 'q', tabindex: -1 }, q.q),
    q.why && h('p', { class: 'lead' }, q.why),
    h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (text.value.trim().length < 20) {
        error.textContent = 'Write a little more: at least one sentence.';
        text.setAttribute('aria-invalid', 'true');
        text.focus();
        return;
      }
      local.del(draftKey);
      app.add('story', { ref: q.id, text: text.value.trim() });
      app.render(true);
    } },
    h('label', { for: 'story' }, 'Your answer, in your own words'),
    text,
    h('p', { id: 'story-help', class: 'help' }, 'Include what happened, what you did, and the result.'),
    error,
    acts(btn('Save story', null, 'go', { type: 'submit' }),
      or('Skip this question', () => { view.passed.add(q.id); app.render(true); }))),
  ], { back: 'Back', act: artNum(lastBoss(app)), play: false, cls: 'p-story' });
}

// ---------- a fight inside a boss: its own goals, its own reward ----------
export function questView(app, view) {
  const state = app.plan().state;
  const quest = quests(app.content, state).find((q) => q.id === view.questId);
  if (!quest) { queueMicrotask(() => app.close()); return h('div'); }
  const boss = app.bosses().find((b) => b.actId === quest.act) || app.boss();
  const body = anatomy(app, boss), page = album(app.content, state, boss.actId);
  const scene = albumScene(body, page, { today: quest.id, mood: daily(app, boss).mood });
  const week = app.content.weeks[quest.week - 1];
  const met = quest.criteria.filter((c) => c.met), open = quest.criteria.filter((c) => !c.met);
  const active = open.find((c) => c.id === view.goalId) || open[0] || null;
  const topBar = h('div', { class: 'top' },
    h('ol', { class: 'pips', role: 'img', 'aria-label': `${quest.met} of ${quest.total} proved` },
      quest.criteria.map((c) => h('li', {}, pip(c.met && 'clean', c.id === active?.id)))),
    h('span', { class: 'count' }, `${quest.met} of ${quest.total} proved`));
  const savedRows = met.length > 0 && h('div', { class: 'met-list' }, met.map((c) =>
    h('details', { class: 'met-line' },
      h('summary', {}, h('span', { class: 'met-t' }, `✓ ${c.label}`)),
      h('p', { class: 'help' }, c.beforeProofs ? 'Done before proofs were asked.' : `Proof: ${c.proof}`),
      or('Undo', () => { app.add('criterion', { ref: c.id, on: false }); app.render(true); }, { 'aria-label': `Undo: ${c.label}` }))));

  if (!active) {
    return split(app, scene, [
      topBar,
      title(quest.fight?.name || quest.title),
      h('p', { class: 'lead' }, quest.fight?.hook || 'Every goal is proved.'),
      savedRows,
      acts(go('Done', () => app.close()),
        or('Open sticker album', () => app.open({ name: 'album', actId: boss.actId }))),
    ], { act: artNum(boss), play: false, cls: 'p-quest' });
  }

  const draftKey = `prep.draft.crit.${active.id}`;
  const suggested = suggestProof(active, week, state);
  const initial = local.get(draftKey, null) ?? (active.proof || suggested || '');
  const error = h('p', { class: 'need', role: 'alert' });
  const input = h('input', { id: `q-${active.id}`, type: 'text', autocomplete: 'off', value: initial, 'aria-describedby': 'q-help',
    oninput: () => { input.removeAttribute('aria-invalid'); error.textContent = ''; local.set(draftKey, input.value); } });
  const others = open.filter((c) => c.id !== active.id);

  return split(app, scene, [
    topBar,
    title(quest.fight?.name || quest.title),
    savedRows,
    h('form', { id: 'quest-form', class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (val.length < 4) {
        error.textContent = 'Add one line of proof first.';
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      local.del(draftKey);
      view.goalId = null;
      app.claimQuest(quest.id, active.id, val);
    } },
    h('label', { for: input.id }, active.label),
    input,
    h('p', { id: 'q-help', class: 'help' }, suggested && initial === suggested
      ? 'Prefilled from a matching step proof. Edit if needed.' : EXAMPLE),
    error,
    acts(btn('Save proof', null, 'go', { type: 'submit' }),
      or('Ask me next week', () => { app.add('skip', { ref: `quest:${quest.id}`, reason: 'later' }); app.close(); }))),
    others.length > 0 && h('section', {}, h('h2', {}, 'Other goals'),
      h('ul', { class: 'plain' }, others.map((c) => h('li', {},
        or(c.label, () => { view.goalId = c.id; app.render(true); }))))),
  ], { back: 'Back', act: artNum(boss), play: false, cls: 'p-quest' });
}
