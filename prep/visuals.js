// Small pictures that show how a mechanism works. You step or drag; nothing moves by itself.
// visual(id, {reduced}) -> <figure> or null. Arithmetic is worked out here, so the words and the picture always agree.
import { h } from './dom.js';

// ---------- parts ----------
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v);
  el.append(...kids.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false).map((c) => (typeof c === 'number' ? String(c) : c)));
  return el;
};
const p = (cls, text, attrs = {}) => h('span', { class: `v-p ${cls}`, ...attrs }, text);
const bar = (label, value, max, text, cls = '') => h('div', { class: `v-bar ${cls}` }, h('span', {}, h('span', {}, label), h('span', {}, text)),
  h('i', {}, h('b', { style: { '--w': `${Math.max(0, Math.min(100, (100 * value) / max))}%` } })));
const row = (...kids) => h('div', { class: 'v-row' }, kids);
const col = (...kids) => h('div', { class: 'v-col' }, kids);
const head = (text) => h('p', { class: 'v-h' }, text);
const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i));
const sum = (list) => list.reduce((a, b) => a + b, 0);
const pct = (x) => `${Math.round(100 * x)}%`;
const money = (x) => x.toFixed(2);
const signed = (x, d = 1) => `${x < 0 ? '−' : x > 0 ? '+' : ''}${Math.abs(x).toFixed(d)}`;
const num = (x, d = 2) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(d);
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const softmax = (list) => { const top = Math.max(...list), e = list.map((v) => Math.exp(v - top)), all = sum(e); return e.map((v) => v / all); };
const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffle = (list, rnd) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Redraw, then let every piece with the same data-k travel from its old place. data-from names the piece it came from. */
function repaint(pic, nodes, still) {
  const old = new Map([...pic.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e.getBoundingClientRect()]));
  const held = pic.contains(document.activeElement) ? document.activeElement.dataset.f : null;
  pic.replaceChildren(...[nodes].flat(Infinity).filter(Boolean));
  if (held) pic.querySelector(`[data-f="${held}"]`)?.focus({ preventScroll: true });
  if (still || !old.size || !pic.isConnected) return;
  for (const e of pic.querySelectorAll('[data-k]')) {
    const was = old.get(e.dataset.k) || old.get(e.dataset.from);
    if (!was) { e.animate([{ opacity: 0, scale: '.85' }, { opacity: 1, scale: '1' }], { duration: 260, easing: 'ease-out' }); continue; }
    const now = e.getBoundingClientRect(), x = was.left - now.left, y = was.top - now.top;
    if (Math.abs(x) + Math.abs(y) > 1) e.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

let uid = 0;
/** The controls a picture may use. Each one calls draw() after a change. */
function kit(ctl, draw) {
  const button = (label, on, cls = '') => h('button', { type: 'button', class: `v-btn ${cls}`, onclick: () => { on(); draw(); } }, label);
  return {
    buttons: (...list) => ctl.append(h('div', { class: 'v-act' }, list.map((b) => button(...b)))),
    /** Back and Next. count() may change when another control does. */
    steps(count, what = 'Step') {
      const st = { at: 0 };
      const back = button('Back', () => { st.at = Math.max(0, st.at - 1); }, 'back');
      const next = button('Next', () => { st.at = st.at >= count() - 1 ? 0 : st.at + 1; });
      const out = h('output', {});
      st.sync = () => {
        st.at = Math.min(st.at, count() - 1);
        back.setAttribute('aria-disabled', st.at === 0);
        next.textContent = st.at >= count() - 1 ? 'Start again' : 'Next';
        out.textContent = `${what} ${st.at + 1} of ${count()}`;
      };
      ctl.append(h('div', { class: 'v-steps', role: 'group', 'aria-label': 'Move through the picture' }, back, next, out));
      return st;
    },
    slide({ label, min, max, step = 1, value, text = String }) {
      const st = { value }, out = h('output', {}, text(value));
      const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label, 'aria-valuetext': text(value), oninput: () => {
        st.value = Number(input.value); out.textContent = text(st.value); input.setAttribute('aria-valuetext', text(st.value)); draw(); } });
      ctl.append(h('label', { class: 'v-slide' }, h('span', {}, h('span', {}, label), out), input));
      return st;
    },
    choose({ label, options, then }) {
      const st = { value: options[0][0] }, name = `viz${uid += 1}`;
      ctl.append(h('fieldset', { class: 'v-opts' }, h('legend', {}, label), h('div', {}, options.map(([value, text], i) => h('label', {},
        h('input', { type: 'radio', name, value: String(i), checked: i === 0, onchange: () => { st.value = value; then?.(); draw(); } }), h('span', {}, text))))));
      return st;
    },
  };
}

// ---------- the pictures ----------
const V = {};

V['statement-trap'] = {
  title: 'The Total line trap',
  line: 'A Total line looks like one more payment. Add it in and your spending doubles.',
  note: 'Made-up statement.',
  words: ['Every line has a name and an amount, so a tool that simply adds the column counts the Total line too. The answer is exactly twice the real spending, and nothing looks broken.',
    'The statement holds its own check: opening balance, minus payments, must equal the closing balance. If it does not, stop and ask. A match is strong evidence for the amounts, but two mistakes that cancel out could still pass, and it says nothing about names or dates.'],
  make(k, draw) {
    const open = 300, close = 214.5, lines = [['Groceries', 42.1], ['Bus card', 18.4], ['Phone', 25], ['Total', 85.5]], on = [true, true, true, true];
    return () => {
      const spent = sum(lines.map(([, a], i) => (on[i] ? a : 0))), left = open - spent, ok = Math.abs(left - close) < 0.005;
      return { pic: [h('p', { class: 'v-plain' }, h('span', {}, 'Opening balance'), h('span', { class: 'v-num' }, money(open))),
        h('div', { class: 'v-tab' }, lines.map(([name, a], i) => h('button', { type: 'button', class: `v-tap${on[i] ? '' : ' out'}`, 'aria-pressed': String(on[i]), 'data-f': i,
          onclick: () => { on[i] = !on[i]; draw(); } }, h('span', {}, name), h('span', { class: 'v-num' }, money(a), on[i] ? ' counted' : ' left out')))),
        h('p', { class: 'v-plain' }, h('span', {}, 'Closing balance, as printed'), h('span', { class: 'v-num' }, money(close))),
        row(p('', `${money(open)} − ${money(spent)} = ${money(left)}`), p(ok ? 'mint' : 'pink', ok ? '✓ matches the closing balance' : `✗ should be ${money(close)}`))],
      say: ok ? `Counted payments: ${money(spent)}. The sum matches the printed closing balance, so the amounts are backed up.`
        : `Counted payments: ${money(spent)}. That leaves ${money(left)}, but the statement says ${money(close)}. Do not give an answer yet. Tap a line to count it or leave it out.` };
    };
  },
};

V['plan-run-check'] = {
  title: 'Look, plan, run, check',
  line: 'An agent can be wrong on the first try. The check is what stops a wrong answer leaving.',
  note: 'Made-up file with payments of 42.10, 18.40 and 25.00 and a Total line of 85.50.',
  words: ['The model looks at the file and writes a plan. Plain code runs the plan. A separate check compares the result with something the file itself says. If it fails, the reason goes back to the model, and it plans again.',
    'The check must be code, not the model saying “I checked”. Also set a limit: after a few failed tries the agent stops and asks a person.'],
  make(k) {
    const LOOK = ['Look', '4 lines. The last one says Total 85.50.', 'plain'], PLAN = ['Plan', 'Add up the whole Amount column.', 'plain'], RUN = ['Run', 'Result: 171.00', 'plain'];
    const runs = { yes: [LOOK, PLAN, RUN, ['Check', '171.00 is not 85.50. Send it back.', 'pink'], ['Plan', 'Leave out the Total line, then add.', 'plain'], ['Run', 'Result: 85.50', 'plain'], ['Check', '85.50 equals 85.50. Hand it over.', 'mint']],
      no: [LOOK, PLAN, RUN, ['Out', '171.00 is handed over. No warning.', 'pink']] };
    let st;
    const mode = k.choose({ label: 'The check', options: [['yes', 'On'], ['no', 'Off']], then: () => { st.at = 0; } });
    st = k.steps(() => runs[mode.value].length);
    return () => {
      const log = runs[mode.value], now = log[st.at], off = mode.value === 'no';
      return { pic: [h('div', { class: 'v-loop' }, ['Look', 'Plan', 'Run', 'Check'].map((n) => p(off && n === 'Check' ? 'gone' : n === now[0] ? 'sun hot' : '', off && n === 'Check' ? 'No check' : n)),
        h('div', { class: `v-return${off ? ' off' : st.at === 3 ? ' lit' : ''}` }, '↑ wrong: plan again')),
      h('ol', { class: 'v-log' }, log.slice(0, st.at + 1).map(([who, text, c], i) => h('li', { 'data-k': `${mode.value}${i}` }, p(c === 'plain' ? 'sky' : c, who), h('span', {}, text))))],
      say: off && st.at === 3 ? 'The answer is twice too big and nobody is told. This is “quietly wrong”.'
        : `${{ Look: 'The model looks at the file.', Plan: st.at > 3 ? 'The model tries a better plan.' : 'The model writes a plan.', Run: 'Plain code runs the plan.', Check: 'Plain code checks it against the file.' }[now[0]]} ${now[1]}${!off && st.at === 6 ? ' The same mistake happened, but it never reached the user.' : ''}` };
    };
  },
};

V['matched-pair'] = {
  title: 'Matched pairs',
  line: 'Change one thing and keep the rest the same. Then you know what caused the difference.',
  note: 'Made-up files. We assume nothing else in the file shows which way round its dates are.',
  words: ['Both files are the same except for the day. 23/04 can only be 23 April, because there is no month 23. 03/04 can be 3 April or 4 March, so the right move is to ask.',
    'A tool that always guesses “day first” answers both files and never warns. One file alone would hide that. The pair shows it, because only the date changed.'],
  make(k) {
    const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const day = k.slide({ label: 'Day in file B', min: 1, max: 30, value: 3, text: (v) => `${String(v).padStart(2, '0')}/04` });
    const file = (name, d, clear) => h('div', { class: 'v-col' }, h('div', { class: 'v-file' }, h('span', { class: 'v-h' }, name), h('b', {}, `${String(d).padStart(2, '0')}/04`), h('span', {}, 'Cafe'), h('span', {}, '4.20')),
      h('span', {}, 'Day first:'), p('sky', `${d} April`), h('span', {}, 'Month first:'), d <= 12 ? p('sky', `4 ${M[d - 1]}`) : p('gone', `no month ${d}`),
      p(clear ? 'mint' : 'sun', clear ? 'Right move: read it' : 'Right move: ask'));
    return () => {
      const d = day.value, clear = d > 12 || d === 4;
      return { pic: h('div', { class: 'v-two' }, file('File A', 23, true), file('File B', d, clear)),
        say: d === 4 ? 'File B says 04/04. Both ways of reading give 4 April, so there is nothing to ask.'
          : clear ? `File B says ${d}/04. There is no month ${d}, so only one reading works. Both files are clear, so this pair does not test asking.`
            : `File B can be ${d} April or 4 ${M[d - 1]}. File A has one reading. A good tool reads A and asks about B.` };
    };
  },
};

/** Wilson score interval, 95%. */
const wilson = (right, n) => { const z = 1.96, r = right / n, d = 1 + (z * z) / n, mid = (r + (z * z) / (2 * n)) / d, half = (z / d) * Math.sqrt((r * (1 - r)) / n + (z * z) / (4 * n * n)); return [mid - half, mid + half]; };
V['error-bars'] = {
  title: 'Error bars',
  line: 'A score from a small test jumps around. The bar shows how much.',
  note: 'Simulated: a tool that is truly right 80% of the time, tested 12 times from scratch. Bars are 95% Wilson intervals.',
  words: ['Each line is one whole test. The dot is the score you would report. The bar is the range of true scores that fit that result. Over very many tests, about 95 in 100 such bars contain the true score, so a miss now and then is normal.',
    'To make a bar half as wide you need about four times as many tables. Count separate tables, not files: ten messy copies of one table are not ten separate pieces of evidence.'],
  make(k) {
    const sizes = [10, 20, 50, 100, 200, 400]; let seed = 7;
    const n = k.slide({ label: 'Tables in each test', min: 0, max: sizes.length - 1, value: 1, text: (i) => String(sizes[i]) });
    k.buttons(['Run 12 new tests', () => { seed += 1; }]);
    return () => {
      const N = sizes[n.value], rnd = seeded(seed * 1009 + N), X = (v) => 14 + 272 * v;
      const tests = range(12, () => { const right = sum(range(N, () => (rnd() < 0.8 ? 1 : 0))); return [right / N, ...wilson(right, N)]; });
      const hit = tests.filter(([, lo, hi]) => lo <= 0.8 && hi >= 0.8).length, scores = tests.map((t) => t[0]);
      return { pic: s('svg', { viewBox: '0 0 300 232' },
        s('line', { x1: X(0.8), x2: X(0.8), y1: 20, y2: 206, stroke: 'var(--v-ink)', 'stroke-width': 2, 'stroke-dasharray': '5 4' }), s('text', { x: X(0.8), y: 14, 'text-anchor': 'middle' }, 'truth 80%'),
        tests.map(([r, lo, hi], i) => { const y = 30 + i * 15, ok = lo <= 0.8 && hi >= 0.8; return [s('path', { d: `M${X(lo)} ${y}H${X(hi)}`, stroke: ok ? 'var(--v-rule)' : 'var(--v-pink)', 'stroke-width': 7 }),
          ok ? s('circle', { cx: X(r), cy: y, r: 5, fill: 'var(--v-sun)', stroke: 'var(--v-ink)', 'stroke-width': 2 }) : s('path', { d: `M${X(r) - 5} ${y - 5}l10 10m0-10l-10 10`, stroke: 'var(--v-ink)', 'stroke-width': 3 })]; }),
        [0, 0.5, 1].map((v) => s('text', { x: X(v), y: 226, 'text-anchor': v === 0 ? 'start' : v === 1 ? 'end' : 'middle' }, pct(v)))),
      say: `With ${N} tables, the same tool scored from ${pct(Math.min(...scores))} to ${pct(Math.max(...scores))}. ${hit} of 12 bars contain the truth${hit < 12 ? `; the ${hit === 11 ? 'one that misses has' : 'ones that miss have'} a cross` : ''}.` };
    };
  },
};

/** Byte-pair style learning on a few words: keep joining the pair that appears most. */
function learnPairs(words, limit = 20) {
  let now = words.map((w) => [...w]); const vocab = [...new Set(words.join(''))], out = [{ now, vocab: [...vocab], pair: null, count: 0 }], merges = [];
  while (out.length <= limit) {
    const seen = new Map();
    now.forEach((w) => w.slice(1).forEach((c, i) => { const key = `${w[i]} ${c}`; seen.set(key, (seen.get(key) || 0) + 1); }));
    const [key, count] = [...seen].reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0]);
    if (count < 2) break;
    const pair = key.split(' '); merges.push(pair); now = now.map((w) => join(w, pair)); vocab.push(pair.join(''));
    out.push({ now, vocab: [...vocab], pair, count });
  }
  return { out, merges };
}
const join = (w, [a, b]) => { const r = []; for (let i = 0; i < w.length; i++) { if (w[i] === a && w[i + 1] === b) { r.push(a + b); i += 1; } else r.push(w[i]); } return r; };
V.tokens = {
  title: 'Tokens',
  line: 'A model never sees words. It sees numbers for pieces of text, and the pieces are learned by joining common pairs.',
  note: 'A tiny made-up text, so the pieces and numbers are examples. Real vocabularies are learned from huge texts.',
  words: ['Start with single letters. Count which two neighbours appear together most, join them into one new piece, give it a number, and repeat. Common words become one piece. Rare words stay in several pieces, so a new word can still be written.',
    'This is byte-pair encoding. Real tokenizers usually start from bytes, not letters, and treat the space as part of a piece. The model only receives the numbers; an embedding table turns each number into a vector.'],
  make(k) {
    const { out, merges } = learnPairs(['low', 'low', 'lower', 'lowest', 'newer', 'newer']), st = k.steps(() => out.length, 'Join');
    return () => {
      const { now, vocab, pair, count } = out[st.at], made = pair?.join(''), fresh = merges.slice(0, st.at).reduce(join, [...'slower']);
      const word = (w, j) => h('span', { class: 'v-row', style: { gap: '2px', 'margin-right': '10px' } }, w.map((c, i) => p(c === made ? 'sun hot' : c.length > 1 ? 'mint' : '', [c, h('small', {}, vocab.indexOf(c))], { 'data-k': `${j}-${w.slice(0, i).join('').length}` })));
      return { pic: [head('The text, in pieces. Under each piece is its number.'), row(now.map(word)), head('A word it was not trained on'), row(word(fresh, 'new'))],
        say: `${pair ? `“${pair[0]}” and “${pair[1]}” stood together ${count} times, and no pair was more common. They become “${made}”, number ${vocab.indexOf(made)}.` : 'At the start every letter is its own piece.'} The text is now ${sum(now.map((w) => w.length))} pieces, and “slower” is ${fresh.length}.${st.at === out.length - 1 ? ' No pair is left that appears twice.' : ''}` };
    };
  },
};

V.sampling = {
  title: 'Choosing the next word',
  line: 'The model gives every word a chance. Temperature decides how daring the choice is.',
  note: 'Five made-up words and scores. A real model has a score for every piece it knows. The 50 draws come from a fixed list of random numbers, so you can repeat them.',
  words: ['The model gives a score to each possible next word. Divide every score by the temperature, then softmax turns them into chances that add to 100%. Below 1, the best word gets even more. Above 1, the chances move closer together. The order never changes.',
    'Always taking the best word is called greedy: the same text every time. Top-k keeps only the k best words before drawing, so a very strange word can not slip in. None of this makes the model know more. It only changes how it picks.'],
  make(k) {
    const W = [['groceries', 3], ['rent', 2.4], ['coffee', 1.6], ['refund', 0.6], ['penguin', -1]]; let seed = 1;
    const heat = k.slide({ label: 'Temperature', min: 0.1, max: 3, step: 0.1, value: 1, text: (v) => v.toFixed(1) });
    const keep = k.choose({ label: 'Choose from', options: [[5, 'All five'], [2, 'Best two']] });
    k.buttons(['Draw 50 again', () => { seed += 1; }]);
    return () => {
      const t = heat.value, n = keep.value, share = [...softmax(W.slice(0, n).map(([, v]) => v / t)), ...range(5 - n, () => 0)], rnd = seeded(seed * 4099), got = range(5, () => 0);
      range(50, () => { const x = rnd(); let all = 0, i = 0; while (i < n - 1 && x >= (all += share[i])) i += 1; got[i] += 1; });
      const show = (v) => (v > 0 && v < 0.01 ? 'under 1%' : v < 1 && v > 0.99 ? 'over 99%' : pct(v));
      return { pic: [head('Payment for …'), W.map(([w], i) => bar(w, share[i], 1, i < n ? `${show(share[i])}, drawn ${got[i]} of 50` : 'not allowed', i === 0 ? 'sun' : i < n ? '' : 'pink'))],
        say: `Temperature ${t.toFixed(1)}: “groceries” has ${show(share[0])}${n === 5 ? ` and “penguin” ${show(share[4])}` : ', and only the best two can be drawn'}. ${t < 0.25 ? 'It takes the best word nearly every time.' : t < 1 ? 'The best word gets more than the scores alone would give it.' : t === 1 ? 'These are the chances exactly as the model gave them.' : 'The chances move closer together, so weaker words are drawn more often.'}` };
    };
  },
};

V.attention = {
  title: 'Attention',
  line: 'Each word asks a question of the words before it, and takes more from the ones that match.',
  note: 'The vectors are made up and have 2 numbers each, one head. The sums are worked out for real.',
  words: ['Every token makes three vectors: a query (what am I looking for), a key (what do I offer) and a value (what I hand over). Match = query · key, divided by the square root of the vector length. Softmax turns the matches into shares that add to 100%.',
    'The new vector for the token is the values added together, each times its share. In a model that writes text, a token cannot look at later ones. Real models use many heads, each with its own learned queries, keys and values.'],
  make(k, draw) {
    const T = ['Rent', 'was', '900', 'and', 'it', 'rose'], Q = [[1, 0], [1, 0], [1.5, 0.5], [0, 1], [2, 0], [1, 1]], K = [[3, 0], [0, 1], [1, 2], [0, 0], [1, 0], [0, 1]];
    let at = 4;
    return () => {
      const score = K.slice(0, at + 1).map((v) => (v[0] * Q[at][0] + v[1] * Q[at][1]) / Math.SQRT2), share = softmax(score), top = share.indexOf(Math.max(...share));
      return { pic: [head('Tap the word that is asking'), row(T.map((t, i) => h('button', { type: 'button', class: 'v-tap', 'aria-pressed': String(i === at), 'data-f': i, onclick: () => { at = i; draw(); } }, t))),
        h('div', { class: 'v-tab', 'aria-hidden': 'true' }, h('div', {}, h('span', {}, 'Word'), h('span', {}, 'Match'), h('span', {}, 'Share taken'), ''),
          T.map((t, i) => (i > at ? h('div', { class: 'hid' }, p('gone', t), h('span', {}, 'comes later, cannot be seen'))
            : h('div', {}, p(i === top ? 'sun' : '', t), h('span', { class: 'v-num' }, score[i].toFixed(1)), h('span', { class: 'v-share' }, h('b', { style: { '--w': pct(share[i]) } })), h('span', { class: 'v-num' }, pct(share[i]))))))],
      say: at === 0 ? '“Rent” is first, so it can only look at itself: 100%.'
        : `“${T[at]}” takes ${pct(share[top])} of its new meaning from ${share.map((v, i) => [v, i]).filter(([v]) => share[top] - v < 1e-9).map(([, i]) => `“${T[i]}”`).join(' and the same from ')}. All shares: ${share.map((v, i) => `${T[i]} ${pct(v)}`).join(', ')}.` };
    };
  },
};

V.rope = {
  title: 'Positions by turning (RoPE)',
  line: 'Each position turns the vectors a bit more. Only the gap between two words changes how well they match.',
  note: 'Example with 3 pairs of numbers and base 100. The two words start with equal vectors, to keep the picture simple.',
  words: ['Queries and keys are cut into pairs of numbers. Each pair is a hand on a dial. At position 5, every hand is turned 5 steps. Fast dials notice small distances, slow dials tell far ones apart.',
    'When you move both words together, both hands turn by the same amount, so the angle between them, and the match, stay the same. That is why the model sees distance. Values are not turned. Qwen3-0.6B does this with 64 pairs per head and base 1,000,000.'],
  make(k) {
    const turn = [1, 100 ** (-1 / 3), 100 ** (-2 / 3)].map((r) => (r * 180) / Math.PI), names = ['Fast', 'Middle', 'Slow'];
    const a = k.slide({ label: 'Position of the first word', min: 0, max: 20, value: 2 }), d = k.slide({ label: 'Gap to the second word', min: 1, max: 10, value: 3, text: (v) => many(v, 'word') });
    return () => {
      const gap = turn.map((t) => t * d.value), match = gap.map((g) => Math.cos((g * Math.PI) / 180));
      const hand = (deg, second) => s('g', { transform: `rotate(${deg} 50 50)` }, s('path', { d: second ? 'M47 50L50 16L53 50Z' : 'M45 50L50 9L55 50Z', fill: second ? 'var(--v-pink)' : 'var(--v-sky)', stroke: 'var(--v-ink)', 'stroke-width': 1.5 }), s('circle', { cx: 50, cy: second ? 20 : 11, r: second ? 4 : 5, fill: second ? 'var(--v-pink)' : 'var(--v-sky)', stroke: 'var(--v-ink)', 'stroke-width': 1.5 }));
      return { pic: [h('div', { class: 'v-key' }, h('span', {}, h('i', { style: { '--c': 'var(--v-sky)' } }), `long hand: position ${a.value}`), h('span', {}, h('i', { style: { '--c': 'var(--v-pink)' } }), `short hand: position ${a.value + d.value}`)),
        h('div', { class: 'v-dials' }, turn.map((t, i) => h('div', {}, s('svg', { viewBox: '0 0 100 100' }, s('circle', { cx: 50, cy: 50, r: 46, fill: 'none', stroke: 'var(--v-rule)', 'stroke-width': 3 }), hand(t * a.value), hand(t * (a.value + d.value), true)),
          head(names[i]), h('div', { class: 'v-num' }, `${Math.round(t)}° a step`), h('div', { class: 'v-num' }, `match ${num(match[i])}`))))],
      say: `The words are ${many(d.value, 'word')} apart. Matches on the three dials: ${match.map((m) => num(m)).join(', ')}. Move the first word: all hands turn, and these numbers stay the same.` };
    };
  },
};

V['kv-cache'] = {
  title: 'KV cache',
  line: 'Keep the key and value of every word already read, so each new word costs one word of work, not the whole text again.',
  note: 'Made-up sentence. The memory size is real for Qwen3-0.6B at 2 bytes a number: 28 layers × 8 key-value heads × 128 numbers × 2 (key and value) × 2 bytes = 112 KiB a token.',
  words: ['To write the next word, the newest token compares its query with the key of every token so far and mixes their values. Old tokens cannot see later ones, so their keys and values never change. Work them out once and keep them.',
    'Without the cache, the whole text goes through the model again for each new word. The words that come out are the same; only the work differs. The price is memory: at 8,000 tokens the cache in the note is about 0.9 GB. Sharing keys and values between query heads (GQA) makes it smaller: here 8 key-value heads serve 16 query heads, so it is half as big.'],
  make(k) {
    const T = ['Rent', 'went', 'up', 'by', '40', 'euro', 'a', 'month', '.'], first = 4;
    const mode = k.choose({ label: 'Cache', options: [[true, 'On'], [false, 'Off']] }), st = k.steps(() => 5, 'Word');
    return () => {
      const n = first + st.at, on = mode.value, withIt = first + st.at, without = sum(range(st.at + 1, (i) => first + i)), fresh = (i) => !on || st.at === 0 || i === n - 1, made = range(n).filter(fresh).length;
      return { pic: [h('div', { class: 'v-tab' }, h('div', { class: 'v-h' }, h('span', {}, 'Token'), h('span', {}, 'Key'), h('span', {}, 'Value'), ''),
        range(n, (i) => h('div', {}, p('', T[i]), ...['K', 'V'].map((c) => p(fresh(i) ? 'pink' : 'mint', c, { 'data-k': `${c}${i}` })), h('span', {}, !fresh(i) ? '✓ kept' : st.at && i < n - 1 ? '↻ done again' : 'worked out')))),
        row('Next word:', p('sun hot', T[n])),
        bar('Tokens put through, cache on', withIt, 30, withIt, 'mint'), bar('Tokens put through, cache off', without, 30, without, 'pink'),
        h('p', {}, on ? `Cache in memory: ${n} tokens × 112 KiB = ${n * 112} KiB` : 'Cache in memory: none')],
      say: st.at === 0 ? 'The model reads the 4 words of the prompt. All 4 need a key and a value, with or without a cache. Then it writes “40”.'
        : on ? `Only “${T[n - 1]}” goes through the model. Its query meets ${n} keys: ${n - 1} kept and its own. So far ${withIt} tokens of work, against ${without} without a cache.`
          : `All ${made} tokens go through the model again to write one word. So far ${without} tokens of work, against ${withIt} with a cache.` };
    };
  },
};

V.offloading = {
  title: 'Offloading',
  line: 'If the model does not fit on the GPU, keep some layers in normal memory and copy them over when needed. It runs, but the copying is slow.',
  note: 'Example numbers: 8 layers of 1 GB, a link of 10 GB a second (100 ms a copy), 5 ms to run one layer on the GPU.',
  words: ['The layers run in order for every new token. Layers that stay on the GPU start at once. Each other layer must be copied from normal memory into a free place on the GPU, run, and be thrown away to make room for the next. The original stays in normal memory, so nothing has to be copied back.',
    'The KV cache can be moved out too, but it grows, so new keys and values also have to be written back. Some tools do something else: they leave the layers in normal memory and run them on the CPU, which trades the copying for slower sums. Measure your own machine; the link and the layer size decide the cost.'],
  make(k) {
    const L = 8, COPY = 100, RUN = 5;
    const room = k.slide({ label: 'Room on the GPU', min: 1, max: L, value: 6, text: (v) => many(v, 'layer') }), st = k.steps(() => L + 1, 'Stop');
    return () => {
      const stay = room.value === L ? L : room.value - 1, moved = L - stay, at = st.at, copies = Math.max(0, at - stay), full = L * RUN + moved * COPY, spent = at * RUN + copies * COPY, guest = at > stay ? at : 0, W = (v) => `${(100 * v) / (L * (RUN + COPY))}%`;
      return { pic: [h('div', { class: 'v-place' }, head(`GPU: fast, room for ${room.value}`), h('div', { class: 'v-slots' }, range(stay, (i) => p(i + 1 === at ? 'sun hot' : 'mint', i + 1, { 'data-k': `s${i + 1}` })),
        moved ? (guest ? p('sun hot', guest, { 'data-k': `g${guest}`, 'data-from': `s${guest}` }) : p('gone', 'free')) : null)),
      h('div', { class: 'v-place' }, head(moved ? 'Normal memory: big, far away' : 'Normal memory: not needed'), h('div', { class: 'v-slots' }, range(moved, (i) => p(stay + i + 1 === guest ? 'pink' : '', stay + i + 1, { 'data-k': `s${stay + i + 1}` })))),
      head(`Time for this token: ${spent} ms`), h('div', { class: 'v-time' }, range(at, (i) => [i >= stay ? h('i', { class: 'copy', style: { '--w': W(COPY) } }) : null, h('i', { class: 'work', style: { '--w': W(RUN) } })])),
      h('div', { class: 'v-key' }, h('span', {}, h('i', { style: { '--c': 'var(--v-pink)' } }), 'copying'), h('span', {}, h('i', { style: { '--c': 'var(--v-mint)' } }), 'running'))],
      say: at === 0 ? `${stay} of 8 layers stay on the GPU${moved ? `, and ${moved} must be copied in for every token, one at a time through the free place` : ', so nothing is copied'}. Press Next to write one token.`
        : at < L ? (guest ? `Layer ${at} is copied over (100 ms), then run (5 ms). ${guest === stay + 1 ? 'It fills the free place.' : `It takes the place of layer ${guest - 1}.`}` : `Layer ${at} is already on the GPU: 5 ms.`)
          : `One token took ${full} ms: ${L * RUN} ms running and ${moved * COPY} ms copying. That is ${(1000 / full).toFixed(1)} tokens a second${moved ? ', against 25.0 if everything fits' : ''}.` };
    };
  },
};

V.looped = {
  title: 'Looped transformer',
  line: 'A normal model has a stack of different blocks. A looped one sends the text through the same block again and again.',
  note: 'Example: each block holds 1 million numbers and the stack has 4 blocks.',
  words: ['Each block reads the vectors, changes them a little and passes them on. In a stack, every block has its own weights. In a loop, the output goes back into the same block, so the weights are stored once and used many times. In training, every pass adds to the gradient of those same weights.',
    'A pass costs the same work in both, and while writing text each pass needs its own KV cache. So the loop saves weights, not time. You may run more passes than the stack has blocks, but better answers are not promised: measure it. To be fair, compare models with the same number of weights, or with the same work, and say which.'],
  make(k) {
    const st = k.steps(() => 7, 'Stop'), C = ['sky', 'mint', 'pink', 'sun'];
    return () => {
      const n = st.at, left = Math.min(n, 4), text = (key) => p('hot', 'text', { 'data-k': key });
      return { pic: [h('div', { class: 'v-two' },
        h('div', { class: 'v-tower' }, head('Stack of 4'), n === 0 ? text('a') : null, range(4, (i) => [p(C[i], `Block ${'ABCD'[i]}`, { 'data-k': `b${i}` }), i + 1 === left ? text('a') : null])),
        h('div', { class: 'v-tower spare' }, head('One block, looped'), h('div', { class: 'v-around' }, n ? null : text('b'), p('sky', 'Block A', { 'data-k': 'loop' }), n ? text('b') : null, n ? h('i') : null), h('p', {}, n ? `↻ passes done: ${n}` : '↻ not started'))),
      head('Weights stored'), bar('Stack', 4, 4, '4 million'), bar('Loop', 1, 4, '1 million'), head('Work done so far'), bar('Stack', left, 6, many(left, 'pass', 'passes'), 'pink'), bar('Loop', n, 6, many(n, 'pass', 'passes'), 'pink')],
      say: n === 0 ? 'The same text is about to go through both models.'
        : n <= 4 ? `Pass ${n}. The stack uses block ${'ABCD'[n - 1]}. The loop uses block A${n > 1 ? ' again' : ''}. Same work, but the loop has a quarter of the weights.`
          : `Pass ${n}. The stack has no more blocks. The loop can go on: more work, still 1 million weights.` };
    };
  },
};

V.moe = {
  title: 'Mixture of experts',
  line: 'The model holds many experts, but a small router picks only a few for each word. Big model, small bill.',
  note: 'Router scores are made up. The shares are worked out for real.',
  words: ['In some or all layers, the feed-forward part is replaced by several copies with different weights, called experts. A router scores them for each token. Only the best few run, and their outputs are added, each times its share. All experts take memory, but only the chosen ones cost work.',
    'If the router keeps picking the same expert, the others learn little, so training usually adds something that spreads the load. Experts do not usually turn into neat topics such as “money” or “dates”.'],
  make(k, draw) {
    const T = ['Rent', '42.10', 'Total', '23/04'], S = [[2, 0.5, 0.1, 1.2], [0.2, 2.4, 0.3, 1], [1.1, 1.9, 0.2, 0.4], [0.1, 1.6, 2.1, 0.3]]; let at = 0;
    const top = k.choose({ label: 'Experts used for each word', options: [[2, 'Best 2'], [1, 'Best 1']] });
    const best = (t) => S[t].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, top.value).map((x) => x[1]);
    return () => {
      const on = best(at), share = softmax(on.map((i) => S[at][i])), load = range(4, (e) => T.filter((_, t) => best(t).includes(e)).length);
      return { pic: [head('Tap a word to send it in'), row(T.map((t, i) => h('button', { type: 'button', class: 'v-tap', 'aria-pressed': String(i === at), 'data-f': i, onclick: () => { at = i; draw(); } }, t))),
        head('Router scores, then experts'), h('div', { class: 'v-exp' }, S[at].map((v, i) => { const j = on.indexOf(i); return p(j < 0 ? 'gone' : 'sun', [h('small', {}, `score ${v.toFixed(1)}`), `Expert ${i + 1}`, h('small', {}, j < 0 ? 'rests' : `runs, ${pct(share[j])}`)]); })),
        bar('Experts in memory', 4, 4, '4 of 4'), bar('Experts doing work for this word', on.length, 4, `${on.length} of 4`, 'mint'), h('p', {}, `Words sent to each expert, all four words: ${load.join(', ')}`)],
      say: `“${T[at]}” goes to ${on.map((e, i) => `expert ${e + 1} (${pct(share[i])})`).join(' and ')}. The others do nothing for it.${load.includes(0) ? ` Expert ${load.indexOf(0) + 1} gets no words at all here.` : ''}` };
    };
  },
};

/** Which request holds each place at each tick. */
function schedule(lengths, places, rolling) {
  const wait = lengths.map((n, i) => ({ id: i, left: n })), slots = Array(places).fill(null), ticks = [];
  while (wait.length || slots.some(Boolean)) {
    if (rolling || slots.every((x) => !x)) for (let i = 0; i < places; i++) if (!slots[i] && wait.length) slots[i] = wait.shift();
    ticks.push(slots.map((x) => (x ? x.id : null)));
    slots.forEach((x, i) => { if (x && (x.left -= 1) === 0) slots[i] = null; });
  }
  return ticks;
}
V.batching = {
  title: 'Batching',
  line: 'A GPU can write for several people at once. Fill a place as soon as it is free and nobody waits for the slowest.',
  note: 'Example: 6 requests, 3 places, one token per request per tick. Reading the prompts is left out.',
  words: ['Each tick, the model makes one token for every request in the batch. That takes far less time than running them one after another, because the same weights are used for all of them.',
    'With a fixed batch, short answers finish early and their places stay empty until the longest one is done. Continuous batching checks after every tick and lets the next request in. Each request keeps its own KV cache, so in practice memory often limits how many fit. Paged attention stores those caches in small blocks, so less memory is wasted.'],
  make(k) {
    const N = [6, 2, 3, 4, 2, 3], A = 'ABCDEF', C = ['sky', 'sun', 'mint', 'pink', 'rest', ''], plans = { fixed: schedule(N, 3, false), rolling: schedule(N, 3, true) }, most = plans.fixed.length;
    const mode = k.choose({ label: 'How places are filled', options: [['fixed', 'Fixed batch'], ['rolling', 'Continuous']] }), st = k.steps(() => plans[mode.value].length + 1, 'Stop');
    return () => {
      const plan = plans[mode.value], n = st.at, seen = plan.slice(0, n), started = new Set(seen.flat()), used = sum(seen.map((t) => t.filter((x) => x !== null).length)), wait = range(6).filter((i) => !started.has(i));
      const done = range(6).filter((i) => seen.flat().filter((x) => x === i).length === N[i]);
      return { pic: [h('div', { class: 'v-row' }, 'Waiting:', wait.length ? wait.map((i) => p(C[i], `${A[i]} ${N[i]}`)) : 'nobody'),
        range(3, (r) => h('div', {}, `Place ${r + 1}`, h('div', { class: 'v-gantt', style: { '--n': most } }, range(most, (t) => (t >= n ? p(t < plan.length ? 'wait' : 'yet', '') : plan[t][r] === null ? p('idle', '-') : p(C[plan[t][r]], A[plan[t][r]])))))),
        h('div', { class: 'v-key' }, h('span', {}, h('i', { style: { '--c': 'repeating-linear-gradient(135deg, var(--v-rule) 0 3px, transparent 3px 8px)' } }), 'empty place: wasted'), 'Left to right is time')],
      say: n === 0 ? `Six requests wait. The number is how many tokens each needs. ${mode.value === 'fixed' ? 'Three go in, and the next three wait for all of them.' : 'Three go in, and the next goes in as soon as one is done.'}`
        : `Tick ${n}. Finished: ${done.length ? done.map((i) => A[i]).join(', ') : 'none yet'}. Places used so far: ${used} of ${n * 3}, ${pct(used / (n * 3))}.${n === plan.length ? ` All done in ${n} ticks. ${mode.value === 'fixed' ? `Continuous needs ${plans.rolling.length}.` : `The fixed batch needs ${plans.fixed.length}.`}` : ''}` };
    };
  },
};

V.quantisation = {
  title: 'Quantisation',
  line: 'Store each weight as a small whole number. The model shrinks, and every weight moves a little.',
  note: 'Six made-up weights. Sizes are for a model with 4 billion weights, without the small extra for scales.',
  words: ['Pick one scale for a group of weights: the biggest size divided by the biggest whole number you can store. Divide each weight by the scale, round, and keep only the whole number. To use it, multiply back. The difference is the rounding error, at most half a step.',
    'One very big weight stretches the scale, so the small ones get rounded roughly or become 0. That is why real methods use small groups, each with its own scale, and treat unusual values with care. Measure the quality afterwards; fewer bits do not always mean faster.'],
  make(k) {
    const bits = k.slide({ label: 'Bits for each weight', min: 2, max: 8, value: 4, text: (v) => many(v, 'bit') }), odd = k.choose({ label: 'The last weight', options: [[-0.9, 'Normal, −0.90'], [3, 'Very big, 3.00']] });
    return () => {
      const w = [0.82, -0.37, 0.05, -0.61, 0.24, odd.value], top = 2 ** (bits.value - 1) - 1, big = Math.max(...w.map(Math.abs)), step = big / top, q = w.map((v) => Math.round(v / step)), back = q.map((v) => v * step);
      const X = (v) => 155 + (95 * v) / big, worst = Math.max(...w.map((v, i) => Math.abs(v - back[i])));
      const zero = q.filter((v) => v === 0).length;
      return { pic: [s('svg', { viewBox: '0 0 300 212' }, s('text', { x: 0, y: 14 }, 'Weight'), s('text', { x: 300, y: 14, 'text-anchor': 'end' }, 'Stored'),
        top <= 15 ? range(2 * top + 1, (i) => s('line', { x1: X((i - top) * step), x2: X((i - top) * step), y1: 22, y2: 206, stroke: 'var(--v-rule)', 'stroke-width': top > 7 ? 1 : 1.6 })) : s('rect', { x: 60, y: 22, width: 190, height: 184, fill: 'var(--v-rule)', opacity: 0.35 }),
        w.map((v, i) => { const y = 38 + i * 30; return [s('text', { x: 0, y: y + 5 }, num(v)), s('path', { d: `M${X(v)} ${y}H${X(back[i])}`, stroke: 'var(--v-ink)', 'stroke-width': 4 }), s('rect', { x: X(back[i]) - 7, y: y - 7, width: 14, height: 14, fill: 'var(--v-sun)', stroke: 'var(--v-ink)', 'stroke-width': 2 }),
          s('circle', { cx: X(v), cy: y, r: 4, fill: 'var(--v-pink)', stroke: 'var(--v-ink)', 'stroke-width': 1.5 }), s('text', { x: 300, y: y + 5, 'text-anchor': 'end' }, String(q[i]).replace('-', '−'))]; })),
      h('div', { class: 'v-key' }, h('span', {}, h('i', { style: { '--c': 'var(--v-pink)' } }), 'real weight'), h('span', {}, h('i', { style: { '--c': 'var(--v-sun)' } }), 'what it becomes')),
      bar('Size of a 4-billion-weight model', bits.value, 16, `${(bits.value / 2).toFixed(1)} GB (16 bits: 8.0 GB)`)],
      say: `${bits.value} bits give ${2 * top + 1} places to land, ${step.toFixed(3)} apart. The worst weight moves by ${worst.toFixed(3)}.${zero ? ` ${many(zero, 'weight')} became 0.` : ''}` };
    };
  },
};

V.speculative = {
  title: 'Speculative decoding',
  line: 'A small model guesses a few words. The big model checks them all in one go and keeps the ones it agrees with.',
  note: 'Example times: 1 ms for each small guess, 10 ms for each big run. The sentence is made up.',
  words: ['Writing is slow because the big model runs once for each word. But checking several given words takes one run, since it can look at all places at once. Guesses are kept up to the first one the big model would not write. There, the big model puts its own word, so every run gives at least one word.',
    'When the big model always takes its top word, the result is the same as without the helper, apart from tiny number differences. With random choice, a special accept rule keeps the same chances. If the helper guesses badly, it costs more than it saves.'],
  make(k) {
    const T = ['up', 'by', 'forty', 'euro', 'in', 'May', '.'], miss = { good: { 2: 'ten', 6: 'and' }, bad: { 0: 'down', 1: 'to', 2: 'ten', 3: 'cent', 4: 'on', 5: 'June', 6: '!' } }, rounds = {};
    for (const who of ['good', 'bad']) {
      const list = []; let at = 0;
      while (at < T.length) {
        const len = Math.min(4, T.length - at), from = at; let keep = 0;
        // After a wrong guess the helper goes on from its own word; here it simply carries on with the sentence.
        const guess = range(len, (i) => miss[who][from + i] && (who === 'good' || i === 0) ? miss[who][from + i] : T[from + i]);
        while (keep < len && guess[keep] === T[from + keep]) keep += 1;
        at = Math.min(T.length, from + keep + 1); list.push({ from, guess, keep, to: at, ms: len + 10 });
      }
      rounds[who] = list;
    }
    let st;
    const who = k.choose({ label: 'The small model', options: [['good', 'Guesses well'], ['bad', 'Guesses badly']], then: () => { st.at = 0; } });
    st = k.steps(() => rounds[who.value].length * 2);
    return () => {
      const list = rounds[who.value], r = list[Math.floor(st.at / 2)], n = Math.floor(st.at / 2), checked = st.at % 2 === 1, have = checked ? r.to : r.from, runs = n + (checked ? 1 : 0), ms = sum(list.slice(0, n).map((x) => x.ms)) + (checked ? r.ms : r.guess.length);
      const fix = r.keep < r.guess.length ? T[r.from + r.keep] : null;
      return { pic: [head('Text so far'), row(['The', 'rent', 'went'].map((t) => p('', t)), T.slice(0, have).map((t, i) => p(i >= r.from ? (i - r.from < r.keep ? 'mint' : 'sky') : '', t, { 'data-k': `t${i}`, 'data-from': `g${i}` }))),
        head(checked ? 'After one run of the big model' : 'The small model guesses'), row(r.guess.map((t, i) => p(!checked ? 'sun' : i < r.keep ? 'mint' : 'gone', checked ? `${i < r.keep ? '✓' : '✗'} ${t}` : t, { 'data-k': `g${r.from + i}` }))),
        bar('Time so far', ms, 100, `${ms} ms`, 'pink'), bar('Big model alone, for the same words', have * 10, 100, `${have * 10} ms`, 'mint')],
      say: !checked ? `Round ${n + 1}: the small model quickly writes ${r.guess.map((t) => `“${t}”`).join(', ')}.`
        : `The big model ran once and keeps ${r.keep} of ${r.guess.length}. ${fix ? `It writes “${fix}” in place of “${r.guess[r.keep]}” and drops the rest. ` : ''}So far: ${many(have, 'word')} from ${many(runs, 'big run')}.${n === list.length - 1 ? ` Done in ${ms} ms, against ${T.length * 10} ms alone${ms > T.length * 10 ? ': the helper made it slower.' : '.'}` : ''}` };
    };
  },
};

V.lora = {
  title: 'LoRA',
  line: 'Leave the big table of weights alone. Train two thin strips beside it, and add what they make together.',
  note: 'An example table of 8 by 8 with made-up numbers.',
  words: ['The change to the table is made by multiplying a tall strip by a flat strip. Their shared side is the rank. Only the strips are trained. One of them starts at zero, so at first the model behaves exactly as before.',
    'With rank 1, every row of the change is the same pattern, only stronger, weaker or turned around. More rank allows richer changes. A real table of 1,024 by 1,024 has 1,048,576 weights; strips of rank 8 have 16,384, about 1.6%. Afterwards you can add the change into the table, so it runs at the old speed.'],
  make(k) {
    const rnd = seeded(5), D = 8, B = range(D, () => range(4, () => rnd() * 2 - 1)), A = range(4, () => range(D, () => rnd() * 2 - 1)), W = range(D, () => range(D, () => rnd()));
    const rank = k.slide({ label: 'Rank', min: 1, max: 4, value: 1 }), mode = k.choose({ label: 'Show', options: [['train', 'Training'], ['merged', 'Added together']] });
    const grid = (rows, width, paint) => h('div', { style: { width: `${width}px`, 'max-width': '100%' } }, s('svg', { viewBox: `0 0 ${rows[0].length * 10} ${rows.length * 10}` }, rows.map((r, y) => r.map((v, x) => s('rect', { x: x * 10 + 0.5, y: y * 10 + 0.5, width: 9, height: 9, ...paint(v) })))));
    const grey = (v) => ({ fill: 'var(--v-rule)', 'fill-opacity': (0.25 + 0.6 * v).toFixed(2) }), tint = (v) => ({ fill: v >= 0 ? 'var(--v-pink)' : 'var(--v-sky)', 'fill-opacity': Math.min(1, 0.15 + Math.abs(v)).toFixed(2), stroke: 'var(--v-rule)', 'stroke-width': 0.6 });
    return () => {
      const r = rank.value, b = B.map((x) => x.slice(0, r)), a = A.slice(0, r), change = B.map((x) => range(D, (j) => sum(range(r, (i) => x[i] * A[i][j])))), train = 2 * D * r;
      return { pic: mode.value === 'train' ? [h('div', { class: 'v-two' }, col(head('Big table, frozen'), grid(W, 120, grey)), col(head('+ the change'), grid(change, 120, tint))),
        head('The change = tall strip × flat strip'), h('div', { class: 'v-row' }, grid(b, 15 * r, tint), '×', grid(a, 120, tint)),
        h('div', { class: 'v-key' }, h('span', {}, h('i', { style: { '--c': 'var(--v-pink)' } }), 'adds'), h('span', {}, h('i', { style: { '--c': 'var(--v-sky)' } }), 'takes away')),
        bar('Weights in the big table', 64, 64, 64), bar('Weights you train', train, 64, train, 'sun')]
        : [head('One table, same size as before'), grid(W.map((x, i) => x.map((v, j) => Math.max(0, Math.min(1, v + change[i][j] * 0.4)))), 180, grey), h('p', {}, 'The strips are gone. Running it costs the same as the old model.')],
      say: mode.value === 'merged' ? 'The change is added into the table once. Keep the strips in a file if you want to swap them later.'
        : `Rank ${r}: two strips of 8 × ${r}, so ${train} trained weights beside 64 frozen ones.${r === 1 ? ' Every row of the change is one pattern, made stronger, weaker or turned around.' : r === 4 ? ' In this tiny table that saves nothing. In a real, big table it still saves a lot.' : ''}` };
    };
  },
};

V['gradient-step'] = {
  title: 'A gradient step',
  line: 'The slope tells you which way is downhill. The learning rate tells you how far to jump.',
  note: 'Example with one weight and loss = (w − 3)². Real models do this for all weights at once.',
  words: ['The loss says how wrong the model is. The gradient is the slope of the loss at the current weight. New weight = old weight − learning rate × gradient.',
    'Too small a rate creeps. A good one gets there fast. Too big a rate jumps over the bottom, and above a limit each jump lands further away and training blows up. In a real model the slope comes from a small batch of examples, so it is a bit noisy, and the valley is not this simple.'],
  make(k) {
    const START = 0; let path = [START];
    const rate = k.slide({ label: 'Learning rate', min: 0.05, max: 1.1, step: 0.05, value: 0.1, text: (v) => v.toFixed(2) });
    const gone = () => Math.abs(path.at(-1) - 3) > 4;
    k.buttons(['Take a step', () => { if (!gone()) { const w = path.at(-1); path.push(w - rate.value * 2 * (w - 3)); } }], ['Start again', () => { path = [START]; }, 'back']);
    const X = (w) => 18 + 33 * (w + 1), Y = (l) => 180 - 10 * l, loss = (w) => (w - 3) ** 2;
    return () => {
      const w = path.at(-1), g = 2 * (w - 3), out = gone(), n = path.length - 1, f = 1 - 2 * rate.value, len = 48 / Math.hypot(33, 10 * g);
      const shown = path.filter((v) => Math.abs(v - 3) <= 4);
      return { pic: [s('svg', { viewBox: '0 0 300 218' }, s('path', { d: `M${range(81, (i) => { const v = -1 + i / 10; return `${X(v).toFixed(1)} ${Y(loss(v)).toFixed(1)}`; }).join('L')}`, fill: 'none', stroke: 'var(--v-rule)', 'stroke-width': 5 }),
        s('path', { d: `M${shown.map((v) => `${X(v).toFixed(1)} ${Y(loss(v)).toFixed(1)}`).join('L')}`, fill: 'none', stroke: 'var(--v-ink)', 'stroke-width': 1.6, 'stroke-dasharray': '4 4' }), shown.slice(0, -1).map((v) => s('circle', { cx: X(v), cy: Y(loss(v)), r: 4, fill: 'var(--v-sky)', stroke: 'var(--v-ink)', 'stroke-width': 1.5 })),
        out ? s('text', { x: 150, y: 70, 'text-anchor': 'middle' }, 'off the chart') : [s('path', { d: `M${X(w) - 33 * len} ${Y(loss(w)) + 10 * g * len}L${X(w) + 33 * len} ${Y(loss(w)) - 10 * g * len}`, stroke: 'var(--v-pink)', 'stroke-width': 5 }), s('circle', { cx: X(w), cy: Y(loss(w)), r: 9, fill: 'var(--v-sun)', stroke: 'var(--v-ink)', 'stroke-width': 2.5 })],
        s('text', { x: X(3), y: 214, 'text-anchor': 'middle' }, 'best weight: 3')), row(p('sun', `weight ${num(w)}`), p('', `loss ${loss(w).toFixed(2)}`), p('pink', `slope ${num(g)}`))],
      say: out ? `After ${many(n, 'step')} the weight is ${num(w)}. Each jump lands further away. Lower the rate and start again.`
        : `${n ? `After ${many(n, 'step')}: ` : ''}weight ${num(w)}, loss ${loss(w).toFixed(2)}. Next jump: −${rate.value.toFixed(2)} × ${num(g)} = ${signed(-rate.value * g, 2)}. ${Math.abs(f) < 1e-9 ? 'This rate lands right on the bottom of this simple valley.' : f > 0 ? 'Each step keeps the same side and gets closer.' : Math.abs(f + 1) < 1e-9 ? 'This rate jumps from side to side forever.' : f > -1 ? 'This rate jumps over the bottom but still gets closer.' : 'This rate is too big: each step gets further away.'}` };
    };
  },
};

V['reward-ask'] = {
  title: 'A reward for asking',
  line: 'Make a quiet mistake cost more than a question, and asking becomes the smart move when unsure.',
  note: 'Ten made-up files that all have a right answer. The percentage is how sure the model is, and here we pretend it is honest about that.',
  words: ['On a file that has an answer, right earns +1, asking earns 0, and quietly wrong costs points. If the chance of being right is p and a mistake costs c, answering earns p − c × (1 − p) on average. That is above 0 only when p is more than c ÷ (1 + c). With a cost of 3, the line is 75%.',
    'Some files have no answer, because nothing in them settles it. There asking earns +1, and every guess costs the same as a mistake, even a lucky one. If u is the chance that the file is like that, asking earns u on average, so the line moves up to (c + u) ÷ (1 + c). With a cost of 3 and u = 20%, it is 80%.',
    'Training pushes the model towards choices that earned more. If mistakes cost nothing, it never pays to ask. If they cost too much, it asks about nearly everything and is no use. So always report how often it asked beside how often it was wrong.'],
  make(k) {
    const P = [98, 94, 91, 86, 82, 72, 64, 52, 38, 15], cost = k.slide({ label: 'Cost of a quiet mistake', min: 0, max: 9, value: 3, text: (v) => (v ? `−${v}` : '0') });
    return () => {
      const c = cost.value, line = (100 * c) / (1 + c), edge = Number.isInteger(line) ? line : line.toFixed(1), yes = P.filter((v) => v > line), wrong = sum(yes.map((v) => 1 - v / 100)), points = sum(yes.map((v) => v / 100 - c * (1 - v / 100))), all = sum(P.map((v) => v / 100 - c * (1 - v / 100))), Y = (v) => 156 - 1.3 * v;
      return { pic: [s('svg', { viewBox: '0 0 300 200' }, P.map((v, i) => { const x = 4 + i * 29.4, on = v > line; return [s('path', { d: `M${x} 156V${Y(v) + 1}L${x + 24} ${Y(v) - 1}V156Z`, fill: on ? 'var(--v-mint)' : 'none', stroke: on ? 'var(--v-ink)' : 'var(--v-rule)', 'stroke-width': 2, 'stroke-dasharray': on ? null : '4 3' }),
        s('text', { x: x + 12, y: 173, 'text-anchor': 'middle' }, v), s('text', { x: x + 12, y: 193, 'text-anchor': 'middle' }, on ? '✓' : '?')]; }),
      s('path', { d: `M0 ${Y(line)}H300`, stroke: 'var(--v-ink)', 'stroke-width': 3, 'stroke-dasharray': '8 5' }), s('text', { x: 300, y: Y(line) - 7, 'text-anchor': 'end' }, `answer above ${edge}%`)),
      h('div', { class: 'v-key' }, h('span', {}, '✓ answers'), h('span', {}, '? asks'), h('span', {}, 'number: % sure')), bar('Points on average, asking when unsure', points, 10, signed(points), 'mint'), h('p', { class: 'v-num' }, `If it always answered: ${signed(all)}. If it always asked: 0, because all ten have an answer.`)],
      say: `With a mistake costing ${c}, answering pays only above ${edge}% sure. It answers ${yes.length} files, asks about ${10 - yes.length}, and is quietly wrong on about ${wrong.toFixed(1)} on average.` };
    };
  },
};

V['train-test-leak'] = {
  title: 'Leaks between training and test',
  line: 'If files from the same table land on both sides, the test checks memory, not skill.',
  note: 'Example: 6 source tables (A to F), 3 messy files made from each.',
  words: ['Files made from one table share its shops, dates and amounts. If A1 is in training and A2 is in the test, the model has already seen most of the answer. The score looks too good and drops on new data.',
    'The fix: split the tables first, then make the files. Every file from a table goes to the same side. Keep the final test apart, and write down every time you open it.'],
  make(k) {
    const C = ['sky', 'sun', 'mint', 'pink', 'rest', '']; let seed = 3;
    const mode = k.choose({ label: 'Split by', options: [['file', 'File'], ['table', 'Table']] });
    k.buttons(['Shuffle again', () => { seed += 1; }]);
    return () => {
      const files = range(18, (i) => ({ t: Math.floor(i / 3), n: (i % 3) + 1 })), rnd = seeded(seed * 77), order = mode.value === 'file' ? shuffle(files, rnd).map((f) => f) : shuffle(range(6), rnd).flatMap((t) => files.filter((f) => f.t === t));
      const by = (a, b) => a.t - b.t || a.n - b.n, test = order.slice(0, 6).sort(by), train = order.slice(6).sort(by), known = new Set(train.map((f) => f.t)), bad = test.filter((f) => known.has(f.t));
      const paper = (f, leak) => p(`${C[f.t]}${leak ? ' hot' : ''}`, `${'ABCDEF'[f.t]}${f.n}`, { 'data-k': `${f.t}${f.n}` });
      return { pic: [h('div', { class: 'v-place' }, head('Training: 12 files'), h('div', { class: 'v-slots' }, train.map((f) => paper(f)))), h('div', { class: 'v-place' }, head('Test: 6 files'), h('div', { class: 'v-slots' }, test.map((f) => paper(f, known.has(f.t))))),
        row(p(bad.length ? 'pink' : 'mint', bad.length ? `✗ ${bad.length} of 6 test files have a sister in training` : '✓ no test table was seen in training'))],
      say: bad.length ? `Split by file: ${bad.map((f) => 'ABCDEF'[f.t] + f.n).join(', ')} in the test come from tables the model also trains on. Their scores cannot be trusted.`
        : `Split by ${mode.value}: the test uses only tables ${[...new Set(test.map((f) => 'ABCDEF'[f.t]))].join(' and ')}, and training has none of them. This tests new tables.` };
    };
  },
};

// ---------- the frame ----------
export const ids = Object.keys(V);
export const has = (id) => Object.hasOwn(V, id);
export const title = (id) => (has(id) ? V[id].title : '');
export const line = (id) => (has(id) ? V[id].line : '');

/** One picture, ready to put on a page. Nothing to clean up: no timers, no listeners outside it. */
export function visual(id, { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches } = {}) {
  if (!has(id)) return null;
  const v = V[id], pic = h('div', { class: 'v-board' }), say = h('p', { class: 'v-say', role: 'status' }), ctl = h('div', { class: 'v-ctl' });
  let view = null, steps = null;
  const draw = () => {
    if (!view) return;
    steps?.sync();
    const now = view();
    repaint(pic, now.pic, reduced);
    say.textContent = now.say;
    // Pictures without buttons are for the eyes only; the sentence below says the same.
    if (pic.querySelector('button')) pic.removeAttribute('aria-hidden'); else pic.setAttribute('aria-hidden', 'true');
  };
  const k = kit(ctl, draw), make = k.steps;
  k.steps = (...args) => (steps = make(...args));
  view = v.make(k, draw);
  draw();
  return h('figure', { class: `viz viz-${id}${reduced ? ' still' : ''}`, 'aria-label': v.title, 'data-visual': id },
    h('p', { class: 'v-line' }, v.line), pic, say, ctl.childNodes.length ? ctl : null,
    h('details', { class: 'v-words' }, h('summary', {}, 'How it works, in words'), v.words.map((t) => h('p', {}, t))), h('p', { class: 'v-note' }, v.note));
}
