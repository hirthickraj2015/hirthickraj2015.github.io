// The stage: one SVG per screen, a camera, and the movements. Nothing here knows about data or words of the course.
import { A } from './art.js';
import { ARMS, DK, PAL, arm, draw, hand, ov, pc, seed } from './creatures.js';
import { ahead, BLOCK, bolt, climber, gait, HOLD, holds, ledge, line, rest, sight, SIGHTS, sky, wall, WEATHER, X } from './climb.js';
import { art, empty, spots, sticker } from './stickers.js';
import { h } from './dom.js';
import { wide } from './look.js';

const { mo, wait, ease } = A;
const CREAM = '#FFF4D6';
let ids = 0;

/** A stage element. `at` is the part of the drawing to show: [x, y, width, height]. */
function board(at, cls = '') {
  const svg = A.frag('<g class="far"></g><g class="shake"><g class="body"></g></g><g class="fx"></g>');
  const el = h('div', { class: `stage ${cls}`, 'aria-hidden': 'true', onpointerdown: () => A.skip() }, svg);
  const [far, shake, fx] = svg.children, body = shake.firstElementChild;
  let now = at;
  const show = (r) => { now = r; svg.setAttribute('viewBox', r.map((n) => Math.round(n * 10) / 10).join(' ')); };
  show(at);
  const s = { el, svg, far, shake, body, fx, show, get at() { return now; },
    to: (r, d = 550) => (d ? A.tween(now, r, d, show, (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)) : show(r)),
    add: (html, to = fx) => { const e = A.el(html); to.append(e); return e; },
    bump: (k = 1) => mo(shake, [{ transform: 'none' }, { transform: `translate(${-7 * k}px,${4 * k}px) rotate(${-.35 * k}deg)` }, { transform: `translate(${3 * k}px,${-1.5 * k}px)` }, { transform: 'none' }], { d: 320, fill: 'none' }),
    /** Client point to drawing point. */
    point: (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse()) };
  return s;
}

// ---------- eyes follow the pointer, except while someone works ----------
let ask = 0;
addEventListener('pointermove', (e) => {
  if (ask || A.reduced() || e.pointerType === 'touch' || document.body.dataset.view === 'focus') return;
  ask = requestAnimationFrame(() => { ask = 0;
    document.querySelectorAll('.stage .pupil').forEach((p) => {
      const b = p.parentNode.getBoundingClientRect(), dx = e.clientX - b.x - b.width / 2, dy = e.clientY - b.y - b.height / 2, l = Math.hypot(dx, dy) || 1, r = Math.min(1, l / 160) * p.dataset.r;
      p.style.transform = `translate(${(dx / l) * r}px,${(dy / l) * r}px)`;
    }); });
}, { passive: true });

// ---------- shared pieces ----------
const slip = (x, y, s = 1) => `<g><path d="M${x - 34 * s} ${y - 24 * s}l${68 * s}-4l${4 * s} ${48 * s}l${-70 * s} ${4 * s}z" fill="${DK}" opacity=".2" transform="translate(5 7)"/><path d="M${x - 34 * s} ${y - 24 * s}l${68 * s}-4l${4 * s} ${48 * s}l${-70 * s} ${4 * s}z" fill="${CREAM}"/><path d="M${x - 20 * s} ${y - 6 * s}h${40 * s}M${x - 20 * s} ${y + 8 * s}h${26 * s}" stroke="${DK}" stroke-width="${5 * s}"/></g>`;
const tag = (x, y, t, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-50-28l100-5l5 58l-108 5z" fill="${DK}" opacity=".2" transform="translate(5 7)"/><path d="M-50-28l100-5l5 58l-108 5z" fill="${CREAM}"/><circle cy="-19" r="5" fill="#D81E5B"/><text y="17" font-family="Londrina Solid" font-size="32" text-anchor="middle" fill="${DK}">${A.esc(t)}</text></g>`;
const scissors = (s, p) => `<g class="sc">${[1, -1].map((k) => `<g class="b"><path d="M0 0L${-96 * s} ${-13 * k * s}L${-104 * s} ${-6 * k * s}L0 ${15 * k * s}Z" fill="${k > 0 ? CREAM : '#E9DBB4'}"/><path d="M-2 ${6 * k}L${40 * s} ${26 * k * s}" stroke="${p.e}" stroke-width="${13 * s}"/><ellipse cx="${60 * s}" cy="${38 * k * s}" rx="${25 * s}" ry="${18 * s}" fill="none" stroke="${p.a}" stroke-width="${12 * s}" transform="rotate(${24 * k} ${60 * s} ${38 * k * s})"/></g>`).join('')}<circle r="${6 * s}" fill="${DK}"/></g>`;
/** Scissors run from a to b and leave a slit. */
async function snip(s, p, a, b, d = 420, size = 1) {
  const an = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const slit = s.add(`<path d="M${a}L${b}" stroke="${CREAM}" stroke-width="${7 * size}" stroke-dasharray="${L} ${L}" stroke-dashoffset="${L}"/>`), w = s.add(`<g>${scissors(size, p)}</g>`);
  const at = (q) => `translate(${q[0]}px,${q[1]}px) rotate(${an + 180}deg)`, n = Math.max(2, Math.round(d / 150));
  w.querySelectorAll('.b').forEach((e, i) => mo(e, [{ transform: `rotate(${i ? -16 : 16}deg)` }, { transform: 'none' }, { transform: `rotate(${i ? -16 : 16}deg)` }], { d: d / n, n, e: 'linear' }));
  mo(slit, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { d, e: 'linear' });
  await mo(w, [{ transform: at(a) }, { transform: at([b[0] + (b[0] - a[0]) * .35, b[1] + (b[1] - a[1]) * .35]) }], { d, e: 'linear' });
  mo(w, [{ opacity: 1 }, { opacity: 0 }], { d: 120 }).then(() => w.remove());
  slit.remove();
}
/** Two offcuts, not confetti: what scissors leave on the table. */
const offcuts = (s, x, y, c) => [-1, 1].forEach((k, i) => { const e = s.add(`<path d="M0 0l${16 + i * 6}-7l5 ${14 + i * 4}z" fill="${c}"/>`);
  mo(e, [{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + k * 60}px,${y + 60}px) rotate(${k * 150}deg)`, opacity: 1, offset: .7 }, { transform: `translate(${x + k * 78}px,${y + 150}px) rotate(${k * 220}deg)`, opacity: 0 }], { d: 620, e: ease.lin }).then(() => e.remove()); });
const fall = (e, k = 1, d = 620) => mo(e, [{ transform: 'none' }, { transform: `translate(${-34 * k}px,-28px) rotate(${-10 * k}deg)`, offset: .25 }, { transform: `translate(${-160 * k}px,1000px) rotate(${-90 * k}deg)` }], { d, e: 'cubic-bezier(.4,.1,.8,.6)' });

// ---------- A. the creature ----------
/* Where pieces can be snipped out of each body, where its head is, and the picture's edges. */
const FLESH = [null, [425, 716, 150, 66], [560, 580, 160, 230], [540, 480, 230, 140], [310, 430, 150, 100], [570, 400, 130, 110], [490, 590, 190, 75], [450, 730, 330, 60]];
const HEAD = [null, [440, 190], [290, 92], [560, 216], [470, 6], [150, 100], [330, 44], [470, 238]];
const FOOT = [null, [180, 830], [470, 840], [560, 800], [300, 860], [470, 830], [560, 850], [170, 640]];
const FULL = [null, [0, -52, 900, 942], [30, 40, 880, 860], [0, 0, 900, 880], [0, -70, 900, 970], [10, 20, 860, 850], [80, -40, 780, 930], [10, 0, 880, 890]];
export const portraitBox = (n) => FULL[n].join(' ');
const spotsOn = (num, n) => { const [cx, cy, rx, ry] = FLESH[num], s = Math.min(44, Math.sqrt(rx * ry / n) * .74);
  return Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + num, r = Math.sqrt((i + .5) / n); return [cx + Math.cos(a) * r * rx, cy + Math.sin(a) * r * ry, s]; }); };
const snipShape = ([x, y, s], i) => A.P(A.jit([[x - s, y - s * .2], [x - s * .1, y - s], [x + s, y - s * .3], [x + s * .5, y + s * .9], [x - s * .6, y + s * .8]], s * .4, i + 3));

/** A creature with what is finished cut away. `body` comes from anatomy(). */
export function figure(body, o = {}) {
  const { num, steps, face, at } = body, one = num === 1, uid = ++ids;
  const gone = one ? steps.flatMap((s, i) => (s.done && i < 20 ? [i + 1] : [])) : [];
  const seg = one ? Object.fromEntries(steps.map((s, i) => [i + 1, { k: s.k, cut: s.done ? s.k : s.cut }]).filter(([n]) => n > 10 && n < 16)) : {};
  const h0 = draw[num]({ stage: face, gone, seg, ghost: !o.plain, ...o });
  const list = steps.map((s, i) => ({ ...s, i })).filter((s) => !one || s.i >= 20), holes = spotsOn(num, Math.max(1, list.length));
  const cut = list.map((s, k) => (s.done ? `<path d="${snipShape(holes[k], s.i)}" fill="#000"/>` : '')).join('');
  let out = cut ? `<mask id="cut${uid}" maskUnits="userSpaceOnUse" x="-200" y="-300" width="1400" height="1600"><rect x="-200" y="-300" width="1400" height="1600" fill="#fff"/>${cut}</mask><g mask="url(#cut${uid})">${h0}</g>` : h0;
  if (o.guide && at >= 0) { const s = steps[at], f = (s.cut / s.k) * 100, k = list.findIndex((x) => x.i === at);
    if (k >= 0) { const d = snipShape(holes[k], at); out += `<path d="${d}" fill="none" stroke="${CREAM}" stroke-width="6" stroke-dasharray="10 8"/>${f ? `<path d="${d}" fill="none" stroke="${CREAM}" stroke-width="10" pathLength="100" stroke-dasharray="${f} 200"/>` : ''}`; }
    else if (at > 14 && f) { const i = at - 15, w = [118, 136, 142, 130, 100][i]; out += `<path d="M${430 - w} ${662 + i * 36}h${2 * w * f / 100}" stroke="${DK}" stroke-width="7"/>`; } }
  return out;
}
const prop = (p, num, place, held) => { const [x, y] = [HEAD, FOOT, FOOT][place][num], k = num * 7;
  const at = place === 0 ? [x, y - 34, -8] : place === 1 ? [x, y - 20, 6] : [x + 150, y - 30, -14];
  const thing = p.kind === 'card' ? slip(0, 0, 1.3) : p.kind === 'quest' ? art(num, 'quest', 0, '') : p.kind === 'paper' ? art(num, 'paper', 0) : art(num, 'step', p.index ?? 0);
  return `<g class="prop" data-k="${k}" transform="translate(${at[0]} ${at[1]}) rotate(${at[2]})">${held === false ? '' : thing}</g>`; };

/** Today: the creature as it is now, with today's mood and errand. */
export function creatureScene(body, { mood = 0, lean = 0, errand = null, place = 0, sleep = false, still = false } = {}) {
  const s = board(FULL[body.num], 'creature'), p = PAL[body.num];
  const paint = (b) => A.fill(s.body, `<g transform="rotate(${lean} 430 830)">${figure(b, { mood, sleep, guide: !sleep })}${errand && !sleep ? prop(errand, b.num, place) : ''}</g>`);
  paint(body);
  if (!still) s.body.classList.add('idle');
  if (sleep) s.add([0, 1, 2].map((i) => `<text x="${640 + i * 62}" y="${150 - i * 44}" font-family="Londrina Solid" font-size="${54 + i * 20}" fill="${CREAM}">z</text>`).join('').replace(/^/, '<g>').replace(/$/, '</g>'));
  /** Play what changed since the drawing was last seen here: finished pieces drop off. */
  s.since = async (was) => {
    const old = { ...body, face: was.face ?? body.face, steps: body.steps.map((x, i) => ({ ...x, done: !!was.steps?.[i]?.[0], cut: was.steps?.[i]?.[1] ?? x.cut })) };
    const news = body.steps.flatMap((x, i) => (x.done !== old.steps[i].done || x.cut > old.steps[i].cut ? [i] : []));
    if (!news.length) return;
    paint(old); await wait(500);
    for (const i of news.slice(-6)) { const n = i + 1, x = body.steps[i];
      if (body.num === 1 && i < 20) {
        const whole = s.body.querySelector(`[data-part="${n}"]`); if (!whole) continue;
        let parts = [whole];
        if (n > 10 && n < 16 && !x.done) { const k = Math.max(2, Math.min(8, x.k)); parts = [whole.querySelector('.hand'), ...[...whole.querySelectorAll('[data-seg]')].slice(k - x.cut)].filter(Boolean); }
        s.bump(1.6); await Promise.all(parts.map((e) => fall(e, i % 2 ? 1 : -1))); parts.forEach((e) => { e.style.visibility = 'hidden'; });
      } else if (x.done) { const list = body.num === 1 ? 5 : body.steps.length, q = spotsOn(body.num, list)[body.num === 1 ? i - 20 : i];
        const e = s.add(`<path d="${snipShape(q, i)}" fill="${p.a}"/>`); e.style.transformOrigin = `${q[0]}px ${q[1]}px`; s.bump(1.4); await fall(e, i % 2 ? 1 : -1, 520); e.remove(); }
    }
    paint(body);
  };
  s.play = s.since;
  return s;
}
/** A small still picture of a creature, for lists. */
export const portrait = (body, { shape = false, label } = {}) => { const e = A.svg(FULL[body.num].join(' '), figure(body, { plain: true }), { class: shape ? 'portrait shape' : 'portrait' });
  if (label) { e.removeAttribute('aria-hidden'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', label); } return e; };

/** Recall: one finger for each question. A clean answer cuts it off. */
export function recallScene(body, n, { mood = 0 } = {}) {
  const p = PAL[body.num], N = Math.max(3, n), shift = (N - n) >> 1;
  const free = body.num === 1 && [body.at + 1, 11, 12, 13, 14, 15].find((k) => ARMS[k] && !body.steps[k - 1]?.done && !body.steps[k - 1]?.cut);
  const [hx, hy, ha, hs, sp] = free ? ARMS[free].hand : [610, 330, -2.05, 118, 2.7], k = hs / 92;
  const s = board([hx - 262 * k, hy - 192 * k, 524 * k, 430 * k], 'recall');
  const paint = () => {
    let extra = ''; if (!free) { seed(5000); const a = arm([[1040, 900], [900, 760], [760, 560], [hx + 12, hy + 30]], [170, 140, 110, 92], 5, p.b, p.a, 'r'); extra = `<g class="hand">${hand(hx, hy, ha, hs, p.e, p.d, { id: 1, n: N, sp })}</g>${a.h}`; }
    A.fill(s.body, figure(body, { mood, ...(free ? { aim: free, fingers: N } : {}) }) + extra);
    if (!free) s.body.querySelector('.crea').style.opacity = 1;
  };
  paint();
  const top = s.add(`<g transform="translate(${hx} ${hy}) scale(${k})"></g>`), add = (html) => s.add(html, top);
  const F = (i) => s.body.querySelector(`[data-f="${i + shift}"]`), fa = (i) => ha - sp / 2 + sp * (i + shift) / (N - 1);
  const base = (i) => [Math.cos(fa(i)) * 52, Math.sin(fa(i)) * 52], left = (i) => i + shift < N / 2;
  const slim = Math.min(1, 5.6 / N);
  s.aim = (i) => { top.querySelectorAll('.aim').forEach((e) => e.remove()); s.body.querySelectorAll('.wig').forEach((e) => e.classList.remove('wig'));
    const f = F(i); if (!f || i >= n) return; const b = base(i), a = fa(i) + 1.57, r = 32 * slim + 4; f.style.transformOrigin = `${hx + b[0] * k}px ${hy + b[1] * k}px`; f.classList.add('wig');
    add(`<path class="aim" d="M${b[0] - Math.cos(a) * r} ${b[1] - Math.sin(a) * r}L${b[0] + Math.cos(a) * r} ${b[1] + Math.sin(a) * r}" stroke="${DK}" stroke-width="6" stroke-dasharray="10 7"/>`); };
  s.windup = (sure) => { const m = sure ? 12 : 6; mo(s.body.querySelector(free ? `[data-part="${free}"] .hand` : ':scope > .hand'), [{ transform: 'none' }, { transform: `translate(${m}px,${-m}px)` }, { transform: 'none' }], { d: 240, fill: 'none' }); };
  /** grade: 'clean', 'near' or 'miss'. level 1-4 grows the movement. */
  s.strike = async (i, { g, date, level = 1, streak = 0, slow = false }) => {
    const f = F(i), b = base(i), a = fa(i); if (!f) return; f.classList.remove('wig'); top.querySelectorAll('.aim').forEach((e) => e.remove());
    const card = add(slip(0, 0)), hit = (r) => `translate(${b[0]}px,${b[1]}px) rotate(${r}deg)`;
    await mo(card, [{ transform: `translate(${b[0] + 260}px,${b[1] + 330}px) rotate(80deg)` }, { transform: hit(-10) }], { d: 85, e: 'linear' });
    if (g === 'clean') { const q = a + 1.57, r = 44 + level * 16 + streak * 6;
      const cut = add(`<path d="M${b[0] - Math.cos(q) * r} ${b[1] - Math.sin(q) * r}L${b[0] + Math.cos(q) * r} ${b[1] + Math.sin(q) * r}" stroke="${CREAM}" stroke-width="${5 + level * 2.4}"/>`);
      s.bump(.5 + level * .55); mo(card, [{ transform: hit(-10) }, { transform: `translate(${b[0] - 330}px,${b[1] - 300}px) rotate(-200deg)` }], { d: 240 + level * 20, e: 'linear' }).then(() => card.remove());
      seed(i * 9 + 5); add(ov(Math.cos(a) * 50, Math.sin(a) * 50, 18 * slim, 14 * slim, CREAM, { flat: 1, st: 7, j: 1, r: q })); if (level >= 3) offcuts(s, hx + b[0] * k, hy + b[1] * k, p.e);
      mo(cut, [{ opacity: 1 }, { opacity: 1, offset: .4 }, { opacity: 0 }], { d: 360 }).then(() => cut.remove());
      await mo(f, [{ transform: 'none' }, { transform: `translate(${Math.cos(a) * (20 + level * 9)}px,${Math.sin(a) * (20 + level * 9)}px) rotate(${(i - 2) * 8 - 4}deg)`, offset: .3 }, { transform: `translate(${Math.cos(a) * 50 + (i - 2) * 30}px,640px) rotate(${(i - 1.5) * 60}deg)` }], { d: 620, e: 'cubic-bezier(.4,.1,.8,.6)' }); f.style.visibility = 'hidden';
    } else { const bend = (left(i) ? -1 : 1) * (g === 'near' ? 38 : 30), q = a + bend * Math.PI / 180 * (g === 'near' ? 1 : .5), X0 = b[0] + Math.cos(q) * 70, Y0 = b[1] + Math.sin(q) * 70, end = `translate(${X0}px,${Y0}px) rotate(${left(i) ? -6 : 6}deg)`; card.remove(); s.bump(.6);
      if (g === 'near') mo(f, [{ transform: 'none' }, { transform: `rotate(${bend * 1.2}deg)`, offset: .6 }, { transform: `rotate(${bend}deg)` }], { d: 420 });
      else { /* a missed one grows a copy */ const twin = f.cloneNode(true); twin.removeAttribute('data-f'); f.before(twin); twin.querySelector('.sh')?.setAttribute('fill', p.a);
        mo(twin, [{ transform: 'scale(.1)' }, { transform: `rotate(${bend * 1.25}deg) scale(1.12)`, offset: .65 }, { transform: `rotate(${bend}deg)` }], { d: slow ? 900 : 460, delay: slow ? 260 : 60 }); }
      const t = add(`<g>${tag(0, 0, date)}</g>`); if (slow) s.to([hx - 200 * k, hy - 170 * k, 400 * k, 330 * k], 700);
      await mo(t, [{ transform: hit(-10) }, { transform: end }], { d: slow ? 620 : 420 }); }
  };
  s.rest = () => s.to([hx - 262 * k, hy - 192 * k, 524 * k, 430 * k]);
  return s;
}

/** The week is finished: the creature tries to grow it all back, fails, and its face changes. */
const BUDS = [[[300, 250, -2], [420, 215, -1.6], [540, 235, -1.1]], [[640, 780, .2], [620, 700, -.3]], [[330, 252, -2.2], [262, 430, 3], [232, 612, 2.8], [606, 612, .3], [540, 452, 0]], [[340, 720, 2.6], [430, 760, 1.6], [520, 720, .5]], [[350, 420, -2], [500, 400, -1]]];
export function stageScene(body, last) {
  const s = board(FULL[body.num], 'creature'), p = PAL[body.num], first = body.num === 1;
  const before = { ...body, face: Math.max(1, body.face - 1) };
  A.fill(s.body, figure(body));
  s.play = async () => { A.fill(s.body, figure(before)); s.fx.replaceChildren(); await wait(260); s.bump(3);
    const at = first ? BUDS[last] || BUDS[2] : spotsOn(body.num, 5).map(([x, y], i) => [x, y, i * 1.3 - 2]); seed(6100);
    at.forEach(([x, y, a], i) => { const b = s.add(`<g>${hand(x + Math.cos(a) * 34, y + Math.sin(a) * 34, a, 38, p.e, p.d, { sp: 2.2 })}</g>`); b.style.transformOrigin = `${x}px ${y}px`;
      mo(b, [{ transform: 'scale(0)' }, { transform: 'scale(1.2)', offset: .4 }, { transform: 'scale(1)', offset: .62 }, { transform: 'scale(0) rotate(30deg)' }], { d: 820, delay: i * 60 }).then(() => b.remove()); });
    await wait(760); A.fill(s.body, figure(body)); s.bump(2.4);
    s.body.style.transformOrigin = '430px 830px'; await mo(s.body, [{ transform: 'scale(1.07,.91)' }, { transform: 'scale(.98,1.03)', offset: .5 }, { transform: 'none' }], { d: 460, fill: 'none' }); };
  return s;
}

/** The fight: one cut across the creature for each proof. */
export function fightScene(body, total, met) {
  const s = board([60, 60, 780, 830], 'fight'), p = PAL[body.num], [, y0, , hh] = FULL[body.num];
  const picture = figure(body, { plain: true, stage: 5 }), N = Math.max(1, total);
  const Y = body.num === 1 && N === 6 ? [[745, 870], [665, 745], [590, 665], [488, 590], [312, 488], [40, 312]] : Array.from({ length: N }, (_, i) => { const t = (hh - 60) / N, b = y0 + hh - 30 - i * t; return [i === N - 1 ? -200 : b - t, i ? b : b + 200]; });
  const uid = ++ids, heights = Y.map(([a, b], i) => (i && i < N - 1 ? b - a : i ? 0 : 84));
  A.fill(s.body, Y.map(([a, b], i) => `<g class="strip"><clipPath id="s${uid}-${i}"><path d="M-300 ${a + 6}L1300 ${a - 8}V${b - 7}L-300 ${b + 7}Z"/></clipPath><g clip-path="url(#s${uid}-${i})">${picture.replace(/(id="|url\(#)((?:mo|ms|cut)\d+)/g, `$1f${uid}${i}$2`)}</g></g>`).join(''));
  const strips = [...s.body.children]; let drop = 0;
  const settle = (from) => strips.slice(from).forEach((e) => { e.style.transition = A.reduced() ? 'none' : 'transform .3s cubic-bezier(.5,0,.6,1.3) .12s'; e.style.transform = `translateY(${drop}px)`; });
  /* the camera comes closer as less of it is left */
  const frame = (d) => { const top = y0 + (body.num === 1 ? 190 : 10) + drop, tall = Math.max(340, y0 + hh + 10 - top) + 60; return s.to([430 - tall * .47, y0 + hh + 30 - tall, tall * .94, tall], d); };
  const aim = (i) => { s.fx.replaceChildren(); if (i < N - 1) s.add(`<path d="M150 ${Y[i][0] + drop + 4}L730 ${Y[i][0] + drop - 5}" stroke="${CREAM}" stroke-width="7" stroke-dasharray="14 10"/>`); };
  for (let i = 0; i < Math.min(met, N); i += 1) { strips[i].style.visibility = 'hidden'; drop += heights[i]; } settle(met); aim(met); frame(0);

  /** Cut strip i away. The last one is the finishing cut. */
  s.phase = async (i) => { const y = Y[i][0] + drop, e = strips[i]; s.fx.replaceChildren();
    if (i < N - 1) { await snip(s, p, [700, y - 5], [150, y + 6], 260); s.bump(2.5); const o = `translateY(${drop}px)`; drop += heights[i];
      mo(e, [{ transform: o }, { transform: `${o} translate(${i % 2 ? 60 : -60}px,10px) rotate(${i % 2 ? 5 : -5}deg)`, offset: .3 }, { transform: `${o} translate(${i % 2 ? 900 : -900}px,260px) rotate(${i % 2 ? 60 : -60}deg)` }], { d: 480, e: 'cubic-bezier(.4,.1,.8,.6)' }).then(() => { e.style.visibility = 'hidden'; }); settle(i + 1); aim(i + 1); frame(450); return; }
    const mid = Math.max(100, Y[i][0]) + drop; await snip(s, p, [430, mid - 90], [430, mid + 170], 340, 1.1); s.bump(5);
    await Promise.all([0, 1].map((k) => { const half = s.add(`<g><clipPath id="h${uid}${k}"><rect x="${k ? 430 : -400}" y="-900" width="830" height="2800"/></clipPath><g clip-path="url(#h${uid}${k})"></g></g>`); half.lastElementChild.append(e.cloneNode(true)); e.style.visibility = k ? 'hidden' : ''; half.style.transformOrigin = `430px ${mid}px`;
      return mo(half, [{ transform: 'none' }, { transform: `translateX(${k ? 40 : -40}px) rotate(${k ? 10 : -10}deg)`, offset: .3 }, { transform: `translate(${k ? 460 : -460}px,900px) rotate(${k ? 80 : -80}deg)` }], { d: 680, e: 'cubic-bezier(.4,.1,.8,.6)' }); })); };
  s.windup = () => s.bump(1); s.aim = () => {}; s.strike = async (i, { g }) => { s.bump(g === 'clean' ? 3 : 1); };
  return s;
}
/** Every piece laid back once, on one sheet, with three true numbers under it. */
export function trophyScene(num, plate) {
  const s = board([-60, -110, 1020, 1240], 'trophy'); seed(77);
  const sheet = pc(A.jit([[-30, -90], [920, -100], [936, 1100], [-20, 1112]], 8, 4), CREAM, { sx: 14, sy: 18 });
  A.fill(s.body, `<g class="sheet">${sheet}</g><g class="tro">${draw[num]({ stage: 1 })}</g>`);
  const gap = plate.length === 2 ? 320 : 260, x0 = 450 - ((plate.length - 1) * gap) / 2;
  const words = s.add(`<g><path d="M60 910H840" stroke="${DK}" stroke-width="4"/>${plate.map(([n, t], i) => `<g text-anchor="middle" fill="${DK}"><text x="${x0 + i * gap}" y="1010" font-family="Londrina Solid" font-size="96">${n}</text><text x="${x0 + i * gap}" y="1056" font-family="Familjen Grotesk" font-weight="700" font-size="34">${t}</text></g>`).join('')}</g>`);
  s.play = async () => { mo(s.body.querySelector('.sheet'), [{ transform: 'translateY(1400px) rotate(5deg)' }, { transform: 'none' }], { d: 420 });
    const parts = [...s.body.querySelectorAll(num === 1 ? '.tro [data-part]' : '.tro .crea > *')].filter((e) => e.tagName === 'g').slice(0, 40), r = A.rng(3), stepGap = 700 / Math.max(1, parts.length);
    parts.forEach((e, i) => { const b = e.getBBox(); e.style.transformOrigin = `${b.x + b.width / 2}px ${b.y + b.height / 2}px`;
      mo(e, [{ transform: `translate(${(r() - .5) * 1500}px,${900 + r() * 500}px) rotate(${(r() - .5) * 400}deg)`, opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'scale(1.12)', offset: .8 }, { transform: 'none', opacity: 1 }], { d: 440, delay: 220 + i * stepGap }); });
    await mo(words, [{ opacity: 0, transform: 'translateY(40px)' }, { opacity: 1, transform: 'none' }], { d: 300, delay: 950 }); };
  return s;
}

// ---------- B. the climb ----------
/** The wall for one work block. `before` = blocks already climbed today. */
export function climbScene(num, { before = 0, weather = 0, sight: seen = 0, hour = new Date().getHours() } = {}) {
  const base = -before * BLOCK, end = base - BLOCK, W = 640, mid = (y) => [X - W / 2, y - 400, W, 640], c = PAL[num].a;
  const s = board(mid(base), 'climb');
  A.fill(s.far, sky(num, WEATHER[weather], hour, end - 420));
  A.fill(s.body, `${wall(num, 460, end - 560, before + 2)}${holds(-2, (before + 1) * 6 + 9)}${ledge(num, 128, 3)}${ledge(num, end - 96, before + 9)}${sight(SIGHTS[seen], 660, end - 118, 1.15)}${ahead(base, end - 50)}<g class="line"></g>${Array.from({ length: before }, (_, i) => bolt(-(i + 1) * BLOCK, true, c)).join('')}<g class="next">${bolt(end, false, c)}</g><g class="man"></g>`);
  const man = s.body.querySelector('.man'), rope = s.body.querySelector('.line'); let m = before * 6;
  const pose = (v) => { m = v; const y = -v * HOLD; A.fill(rope, line(130, y + 6)); A.fill(man, climber(gait(v), num)); };
  /** f from 0 to 1: how much of the block is done. */
  s.at01 = (f) => { const v = (before + Math.min(1, f)) * 6; pose(v); s.show(mid(-v * HOLD)); };
  s.at01(0);
  s.clip = async (from = 0) => { A.fill(s.body.querySelector('.next'), bolt(end, false, c)); s.at01(from); await wait(150);
    const a = (before + from) * 6, b = (before + 1) * 6; await A.tween(a, b, 300 + 420 * (1 - from), (v) => { pose(v); s.show(mid(-v * HOLD)); }, (t) => t);
    A.fill(s.body.querySelector('.next'), bolt(end, true, c)); s.bump(1.6); A.fill(man, climber({ ...rest(end - 6), rh: [X + 62, end + 30] }, num));
    await s.to([X - 470, end - 330, 940, Math.max(720, (before + 1) * BLOCK * .72 + 560)], 700); };
  /** The finished picture, for reduced motion and for coming back. */
  s.play = s.clip;
  return s;
}

// ---------- C. the album ----------
/** One act's page. `page` comes from album(); `fresh` is a ref to hold in the hand instead of on the page. */
export function albumScene(body, page, { fresh = null, today = null, mood = 0 } = {}) {
  const num = body.num, s = board([-20, -20, 1240, 840], 'album'), where = spots(num, page.slots);
  seed(8800);
  const paper = pc(A.jit([[0, 0], [600, 4], [1200, 0], [1198, 400], [1200, 800], [600, 796], [0, 800], [3, 400]], 5, 6), 'var(--page)', { sx: 12, sy: 14 });
  const put = (slot) => { const q = where.get(slot.ref), k = slot.sticker; return k ? { ...q, x: k.x * 1200, y: k.y * 800, r: k.rot || 0 } : { ...q, r: [-4, 3, -2, 4, -3][q.i % 5] }; };
  const one = (slot, on) => { const q = put(slot); return `<g data-ref="${A.esc(slot.ref)}" class="${on ? 'on' : `off${slot.ref === today ? ' now' : ''}`}" transform="translate(${q.x} ${q.y}) rotate(${on ? q.r : 0}) scale(${q.s})">${(on ? sticker : empty)(num, slot.kind, q.i, q.n)}</g>`; };
  A.fill(s.body, `${paper}<path d="M600 8V792" stroke="var(--ink)" stroke-width="3" opacity=".25"/><g class="beast" transform="translate(${num === 1 ? 418 : 425} ${num === 1 ? 60 : 130}) scale(.4)">${figure(body, { mood, plain: true })}</g>${page.slots.filter((x) => !x.earned || x.ref === fresh).map((x) => one(x, false)).join('')}${page.slots.filter((x) => x.earned && x.ref !== fresh).map((x) => one(x, true)).join('')}`);
  const slot = page.slots.find((x) => x.ref === fresh); if (!slot) return s;
  const q = where.get(fresh), near = [Math.max(-20, Math.min(620, q.x - 300)), Math.max(-20, Math.min(240, q.y - 330)), 600, 580], big = num === 1 && q.i === 10 && slot.kind === 'step' ? 1.35 : 2.1, start = [Math.max(150, Math.min(1050, q.x + (q.x > 900 ? -170 : 170))), Math.max(130, q.y - 150)];
  s.body.querySelector(`[data-ref="${CSS.escape(fresh)}"]`)?.classList.add('now');
  const inHand = s.add(`<g class="inhand">${sticker(num, slot.kind, q.i, q.n)}</g>`), T = (x, y, k, r) => `translate(${x}px,${y}px) rotate(${r}deg) scale(${k})`;
  let pos = [...start], done = false; const hold = () => { inHand.style.transform = T(pos[0], pos[1], big, -8); };
  s.show(near); hold(); s.play = () => mo(inHand, [{ transform: T(pos[0], pos[1] + 500, big * .8, 24) }, { transform: T(pos[0], pos[1], big, -8) }], { d: 420, fill: 'none' });
  /** Put it down: at the drop point, or with no point in its own place. Resolves to {x, y, rot} as fractions of the page. */
  s.place = async (x, y) => { if (done) return null; done = true; const home = x === undefined || Math.hypot(x - q.x, y - q.y) < 95, to = home ? [q.x, q.y] : [Math.max(40, Math.min(1160, x)), Math.max(40, Math.min(760, y))];
    const rot = Math.round(Math.max(-9, Math.min(9, (to[0] - start[0]) / -26))) || 3; s.svg.style.cursor = '';
    await mo(inHand, [{ transform: T(pos[0], pos[1], big, -8) }, { transform: T(to[0], to[1] - 22, q.s * 1.35, 6), offset: .7 }, { transform: T(to[0], to[1], q.s, rot) }], { d: home && x === undefined ? 460 : 180, e: 'cubic-bezier(.4,0,.3,1)' });
    inHand.style.transform = T(to[0], to[1], q.s, rot); s.bump(1.3); s.body.querySelector('.off.now')?.remove();
    /* a thumb smooths it flat */ seed(8900); const th = s.add(`<g>${pc([[-22, 90], [-24, 6], [-14, -22], [0, -28], [14, -22], [24, 6], [22, 90]], '#A8623A')}${ov(0, -6, 12, 14, '#F0D2B6', { flat: 1, st: 7, j: 1 })}</g>`);
    await mo(th, [{ transform: `translate(${to[0] - 46}px,${to[1] + 12}px) rotate(-14deg)` }, { transform: `translate(${to[0] + 46}px,${to[1] + 8}px) rotate(12deg)` }], { d: 340, e: 'cubic-bezier(.4,0,.6,1)' });
    mo(th, [{ opacity: 1 }, { opacity: 0 }], { d: 120 }).then(() => th.remove()); await s.to([-20, -20, 1240, 840], 600);
    return { x: Math.round(to[0] / 1.2) / 1000, y: Math.round(to[1] / .8) / 1000, rot }; };
  /** Let a hand drag it. `down` is called with the drop point. */
  s.drag = (down) => { let from = null; inHand.style.cursor = 'grab'; inHand.style.touchAction = 'none';
    inHand.addEventListener('pointerdown', (e) => { if (done) return; e.stopPropagation(); A.skip(); from = s.point(e.clientX, e.clientY); from.x -= pos[0]; from.y -= pos[1]; inHand.setPointerCapture(e.pointerId); });
    inHand.addEventListener('pointermove', (e) => { if (!from || done) return; const at = s.point(e.clientX, e.clientY); pos = [at.x - from.x, at.y - from.y]; hold(); });
    const drop = (e) => { if (!from || done) return; from = null; if (e.type === 'pointercancel' || Math.hypot(pos[0] - start[0], pos[1] - start[1]) < 24) { pos = [...start]; hold(); return; } down(pos[0], pos[1]); };
    inHand.addEventListener('pointerup', drop); inHand.addEventListener('pointercancel', drop); };
  return s;
}

// ---------- B. the whole route, for Journey ----------
const PITCH = 420;
/** `list` = [{num, beaten, body}] in order, `now` = index of the current boss, `done` 0..1 of it. */
export function routeScene(list, now, done, { weather = 0, hour = new Date().getHours() } = {}) {
  const top = -list.length * PITCH, here = -(now + done * .8) * PITCH - 40, s = board([0, 0, 1, 1], 'route'), all = [40, top - 230, 860, -top + 420], close = [90, -(now + 1) * PITCH - 210, 760, 720];
  A.fill(s.far, sky(list[now].num, WEATHER[weather], hour, wide() ? top - 200 : close[1]));
  A.fill(s.body, list.map((b, i) => wall(b.num, -i * PITCH + (i ? 60 : 180), -(i + 1) * PITCH, i + 20)).reverse().join('') + list.map((b, i) => { const y = -i * PITCH;
    return `${ledge(b.num, y + 26, i)}<g class="${b.beaten || i === now ? '' : 'later'}" transform="translate(500 ${y - 235}) scale(.29)">${figure(b.body, { plain: true })}</g>${b.beaten ? sight('flag', 180, y + 6, 1.2) : ''}`; }).join('')
    + ahead(here, top) + line(150, here) + climber({ ...rest(here) }, list[now].num));
  s.show(wide() ? all : close);
  return s;
}

