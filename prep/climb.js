// The climb, cut from the same paper as the creatures: one wall per act, a climber, the weather, a sight on the ledge.
import { A } from './art.js';
import { bl, limbPiece, ov, pc, seed, tri, DK } from './creatures.js';
const CREAM = '#FFF6E4', SKIN = '#A8623A';
/* rock, light side, dark side, shirt, trousers */
export const ROCK = [null, ['#2C7A5F', '#4F9A7C', '#17614A', '#D81E5B', '#F9B208'], ['#7C58B0', '#A083CF', '#54308A', '#D81E5B', '#FFE45C'],
  ['#D9713A', '#F2A06A', '#A94716', '#4A1942', '#FFD23F'], ['#C95F8A', '#EA95B5', '#9C3D68', '#0B6B52', '#FFC928'],
  ['#2F8A86', '#5DB0A8', '#176463', '#E8562A', '#F9C22E'], ['#9159AB', '#B98ACD', '#6B2D8B', '#FF7A30', '#F7A6C4'],
  ['#5673DB', '#8EA3F2', '#3650B4', '#FF6B3D', '#FFC928']];
export const HOLD = 52, BLOCK = HOLD * 6, X = 430;
const wob = (r, k) => (r() - .5) * k;

/** A stretch of wall from y0 (low) up to y1, sheets of paper laid over each other. */
export function wall(n, y0, y1, s = 1, box = [150, 770]) {
  const [rock, hi, sh] = ROCK[n], r = A.rng(s * 31 + n), L = [], Rr = [];
  for (let y = y0; y >= y1; y -= 90) { L.push([box[0] + wob(r, 74), y]); Rr.unshift([box[1] + wob(r, 74), y]); }
  const face = [...A.curve(L, 40, true), ...A.curve(Rr, 40, true)];
  seed(n * 900 + s);
  const id = `w${n}-${s}-${Math.round(y1)}`;
  let h = pc(face, rock, { sx: 14, sy: 10 }) + `<clipPath id="${id}"><path d="${A.P(face)}"/></clipPath><g clip-path="url(#${id})">`;
  const strip = (x, w, c) => { const a = [], b = []; for (let y = y0 + 60; y >= y1 - 60; y -= 130) { a.push([x + wob(r, 90), y]); b.unshift([x + w + wob(r, 70), y]); } h += pc([...A.curve(a, 34, true), ...A.curve(b, 34, true)], c, { sx: 5, sy: 7 }); };
  strip(box[0] - 120, 170, hi); strip(box[1] - 130, 260, sh);
  for (let y = y0 - 60; y > y1; y -= 150) {
    const left = r() < .5, x = left ? box[0] + 90 + r() * 60 : box[1] - 190 - r() * 40, w = 70 + r() * 70;
    h += pc(A.jit([[x, y], [x + w * .5, y - 26], [x + w, y - 10], [x + w * .9, y + 40 + r() * 50], [x + w * .3, y + 70 + r() * 40]], 14, Math.round(y) & 1023), r() < .5 ? hi : sh, { sx: 4, sy: 6 });
  }
  /* the crack the route follows */
  const c = []; for (let y = y0 + 60; y >= y1 - 60; y -= 110) c.push([X + 4 + wob(r, 22), y]);
  const k = A.curve(c, 26, true);
  h += `<path d="${A.P([...k.map(([x, y], i) => [x - 7 - (i % 3), y]), ...k.map(([x, y], i) => [x + 7 + (i % 2) * 2, y]).reverse()])}" fill="${DK}" opacity=".62"/>`;
  return h + '</g>';
}
export const holdAt = (j) => [X + (j % 2 ? 58 : -54), -j * HOLD];
export function holds(from, to) {
  let h = ''; seed(77);
  for (let j = from; j <= to; j += 1) { const [x, y] = holdAt(j); h += ov(x, y, 21, 14, CREAM, { sx: 3, sy: 5, n: 7, st: 12 }); }
  return h;
}
export const ledge = (n, y, s = 1) => { seed(s * 13 + n); const [, hi, sh] = ROCK[n];
  return pc(A.jit([[120, y + 8], [300, y - 6], [520, y + 6], [800, y - 4], [806, y + 40], [540, y + 58], [300, y + 46], [118, y + 54]], 8, s), sh) + pc(A.jit([[112, y - 16], [300, y - 26], [520, y - 14], [810, y - 24], [812, y + 12], [520, y + 22], [300, y + 10], [112, y + 20]], 6, s + 3), hi, { sx: 3, sy: 5 }); };
export const bolt = (y, clipped, c) => { seed(Math.round(Math.abs(y)) % 97 + 5);
  return `<g class="bolt">${ov(X + 62, y, 11, 11, CREAM, { sx: 2, sy: 3, st: 7, j: 1 })}${clipped ? `<path d="M${X + 62} ${y + 4}v44" stroke="${c}" stroke-width="13"/><path d="M${X + 52} ${y + 50}q0-12 10-12t10 12v14q0 12-10 12t-10-12z" fill="none" stroke="${DK}" stroke-width="6"/>` : ''}</g>`; };
/** The line climbed so far: a strip of cream paper up the crack. */
export const line = (y0, y1, cls = '') => { const p = []; for (let y = y0; y > y1; y -= 40) p.push([X + Math.sin(y / 70) * 5, y]); p.push([X + Math.sin(y1 / 70) * 5, y1]);
  const d = A.P(p, 1); return `<g class="rope ${cls}"><path d="${d}" stroke="${DK}" stroke-width="13" fill="none" opacity=".25" transform="translate(4 6)"/><path d="${d}" stroke="${CREAM}" stroke-width="13" fill="none"/></g>`; };
export const ahead = (y0, y1) => `<path d="M${X} ${y0}V${y1}" stroke="${CREAM}" stroke-width="7" stroke-dasharray="6 20" fill="none" opacity=".9"/>`;

/* two-bone limbs from hand and foot positions, so every pose is a real reach */
const ik = (a, b, l1, l2, s) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(l1 + l2 - .5, Math.hypot(dx, dy) || 1), q = Math.atan2(dy, dx), k = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))); return [[a[0] + Math.cos(q + k * s) * l1, a[1] + Math.sin(q + k * s) * l1], [a[0] + Math.cos(q) * d, a[1] + Math.sin(q) * d]]; };
export function climber(c, n, o = {}) {
  const [, , , shirt, pants] = ROCK[n], [hx, hy] = c.hip, lean = c.lean || 0, sx = hx + Math.sin(lean) * 62, sy = hy - Math.cos(lean) * 62;
  seed(4000);
  const arm = (a, b, s) => { const [e, w] = ik(a, b, 48, 48, s); return limbPiece([a, e, w], [25, 21, 17], SKIN) + ov(w[0], w[1], 12, 12, SKIN, { sx: 2, sy: 3, st: 7, j: 1 }); };
  const leg = (a, b, s) => { const [e, w] = ik(a, b, 54, 54, s); return limbPiece([a, e, w], [32, 26, 20], pants) + bl([[w[0] - 13, w[1] - 8], [w[0] + 6, w[1] - 11], [w[0] + 20, w[1] + 3], [w[0] + 4, w[1] + 11], [w[0] - 14, w[1] + 8]], DK, { st: 9, j: 1, flat: 1 }); };
  const [tx, ty] = [sx + (c.hx || 0), sy - 26 + (c.hy || 0)];
  return `<g class="climber">${arm([sx - 19, sy + 5], c.lh, -1)}${leg([hx - 10, hy], c.lf, 1)}${leg([hx + 10, hy], c.rf, -1)}
  ${bl([[sx - 30, sy - 4], [sx, sy - 14], [sx + 30, sy - 4], [hx + 24, hy - 14], [hx + 20, hy + 12], [hx, hy + 17], [hx - 20, hy + 12], [hx - 24, hy - 14]], shirt, { st: 18, j: 2 })}
  ${pc(A.jit([[hx - 23, hy - 6], [hx + 23, hy - 8], [hx + 22, hy + 3], [hx - 22, hy + 5]], 1, 9), DK, { flat: 1 })}
  ${arm([sx + 19, sy + 5], c.rh, 1)}
  ${ov(tx, ty + 6, 15, 17, '#2A160E', { flat: 1 })}${bl([[tx - 23, ty + 2], [tx - 17, ty - 18], [tx, ty - 26], [tx + 17, ty - 18], [tx + 23, ty + 2], [tx, ty + 8]], o.hat || CREAM, { st: 12, j: 1.5, sx: 3, sy: 4 })}${pc(A.jit([[tx - 4, ty - 24], [tx + 4, ty - 24], [tx + 3, ty + 5], [tx - 3, ty + 5]], 1, 4), shirt, { flat: 1 })}</g>`;
}
const soft = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** The pose after `m` moves (a real number). Hands and feet take turns; the hips never stop. */
export function gait(m) {
  const k = Math.floor(m), f = m - k, side = k % 2, y = (j) => -j * HOLD, x = (j) => X + (((j % 2) + 2) % 2 ? 58 : -54);
  const at = (a, b, t) => [x(a) + Math.sin(Math.PI * t) * (((a % 2) + 2) % 2 ? 20 : -20), y(a) + (y(b) - y(a)) * t];
  const still = [x(k + 2), y(k + 2)], move = at(k + 1, k + 3, soft((f - .08) / .5));
  const fs = [x(k) * .6 + X * .4, y(k - 1.2)], fm = [x(k + 1) * .6 + X * .4, y(k - 2.2) + (y(k - .2) - y(k - 2.2)) * soft((f - .5) / .42)];
  const odd = (k + 1) % 2; /* the moving hand is on this side: 1 right, 0 left */
  return { hip: [X + Math.sin(m * Math.PI) * 7, y(m)], lh: odd ? still : move, rh: odd ? move : still, lf: odd ? fs : fm, rf: odd ? fm : fs, lean: (odd ? .05 : -.05) * Math.sin(Math.PI * f), side };
}
export const rest = (y) => ({ hip: [X, y], lh: [X - 36, y - 26], rh: [X + 36, y - 22], lf: [X - 30, y + 100], rf: [X + 34, y + 96], hy: 6 });

/* ---------- the day ---------- */
export const WEATHER = ['clear', 'cloud', 'rain', 'wind', 'snow', 'birds'];
/** Sky behind the wall. `hour` is the clock on the wall of the person looking. Everything here is still. */
export function sky(n, kind, hour, top) {
  seed(60 + n); let h = ''; const sun = hour < 6 || hour > 20;
  const sy = top + (hour < 6 || hour > 20 ? 120 : hour < 11 ? 330 : hour < 16 ? 90 : 420), sx = hour < 13 ? 40 : 850;
  h += sun ? ov(sx, sy, 62, 62, CREAM, { sx: 5, sy: 6 }) + ov(sx + 26, sy - 14, 52, 52, 'var(--g)', { flat: 1 }) + [[-60, 60], [30, 210], [-30, 340], [900, 150], [960, 330]].map(([x, y]) => tri([[x, top + y], [x + 9, top + y - 24], [x + 18, top + y], [x + 9, top + y + 24]], CREAM, { flat: 1 })).join('')
    : ov(sx, sy, 72, 72, hour >= 16 ? '#F07A2B' : '#FFE07A', { sx: 5, sy: 6 });
  const cloud = (x, y, s, c = CREAM) => bl([[x - 90 * s, y + 20 * s], [x - 60 * s, y - 14 * s], [x - 20 * s, y - 34 * s], [x + 30 * s, y - 26 * s], [x + 80 * s, y - 2 * s], [x + 100 * s, y + 24 * s], [x, y + 32 * s]], c, { st: 20 * s });
  if (kind !== 'clear') h += cloud(10, top + 240, .9) + cloud(900, top + 330, 1.1);
  if (kind === 'rain') for (let i = 0; i < 26; i += 1) { const x = i < 13 ? -130 + i * 21 : 790 + (i - 13) * 21, y = top + 290 + (i * 97) % 330; h += `<path d="M${x} ${y}l-12 40" stroke="#2F7FB5" stroke-width="7"/>`; }
  if (kind === 'snow') for (let i = 0; i < 22; i += 1) h += ov(i < 11 ? -120 + i * 25 : 800 + (i - 11) * 25, top + 90 + (i * 131) % 560, 8, 8, CREAM, { flat: 1, st: 6, j: 2 });
  if (kind === 'wind') for (let i = 0; i < 6; i += 1) { const x = i % 2 ? 790 : -140, y = top + 90 + i * 105; h += `<path d="M${x} ${y}q70-30 130 0q34 16 40-10q0-24-24-18" fill="none" stroke="${CREAM}" stroke-width="9"/>`; }
  if (kind === 'birds') [[-40, 120], [40, 170], [870, 200], [940, 130], [900, 480]].forEach(([x, y]) => { h += `<path d="M${x - 34} ${top + y}q18-22 34 0q18-24 36-2" fill="none" stroke="${DK}" stroke-width="9"/>`; });
  return h;
}
const S = {
  goat: () => pc(A.jit([[-34, 0], [-28, -44], [34, -46], [40, 0], [30, 0], [24, -20], [-18, -20], [-24, 0]], 2, 3), CREAM) + bl([[24, -44], [40, -78], [64, -74], [72, -58], [50, -48]], CREAM, { st: 14 }) + tri([[42, -76], [30, -108], [52, -80]], DK, { flat: 1 }) + tri([[54, -78], [52, -108], [62, -76]], DK, { flat: 1 }) + ov(56, -64, 4, 4, DK, { flat: 1, st: 5, j: 1 }) + tri([[62, -52], [66, -34], [54, -48]], DK, { flat: 1 }),
  kettle: () => bl([[-36, 0], [-42, -30], [-20, -54], [20, -54], [42, -30], [36, 0]], '#2F7FB5', { st: 16 }) + tri([[36, -34], [68, -56], [62, -40], [42, -18]], '#2F7FB5') + `<path d="M-24 -54q24-40 48 0" fill="none" stroke="${DK}" stroke-width="9"/><path d="M70 -66q12-12 2-26" fill="none" stroke="${CREAM}" stroke-width="7"/>`,
  boot: () => bl([[-26, -70], [14, -70], [16, -30], [54, -20], [58, 0], [-30, 0]], '#A94716', { st: 24 }) + pc([[-32, -4], [60, -6], [62, 8], [-32, 8]], DK, { flat: 1 }) + `<path d="M-8 -54l22-2M-8 -38l24-2" stroke="${CREAM}" stroke-width="6"/>`,
  nest: () => ov(-14, -26, 15, 20, CREAM) + ov(16, -28, 15, 20, '#9BD7E8') + bl([[-54, -26], [0, -14], [54, -28], [40, 2], [-38, 4]], '#8A4A1C', { st: 14, j: 6 }),
  snail: () => bl([[-50, 0], [-40, -12], [30, -14], [44, -46], [58, -42], [54, 0]], '#F2B08A', { st: 16 }) + ov(-6, -32, 34, 32, '#D81E5B') + ov(-6, -32, 18, 17, CREAM, { flat: 1 }) + ov(-6, -32, 8, 8, '#D81E5B', { flat: 1 }) + `<path d="M46 -46l-6-22M54 -44l10-20" stroke="${DK}" stroke-width="5"/>`,
  tent: () => tri([[-70, 0], [0, -92], [70, 0]], '#F07A2B') + tri([[-18, 0], [0, -56], [20, 0]], DK, { flat: 1 }) + tri([[0, -92], [70, 0], [36, 0]], '#C94F10', { flat: 1 }),
  cat: () => ov(0, -20, 44, 24, DK) + ov(34, -32, 20, 18, DK) + tri([[20, -44], [22, -66], [36, -50]], DK, { flat: 1 }) + tri([[36, -50], [48, -66], [52, -42]], DK, { flat: 1 }) + `<path d="M26 -32q6 6 12 0M42 -32q5 5 10 0" stroke="${CREAM}" stroke-width="4" fill="none"/>` + limbPiece([[-34, -14], [-66, -4], [-72, -30]], [14, 12, 8], DK),
  flag: () => pc([[-6, 0], [-4, -108], [6, -108], [6, 0]], DK, { flat: 1 }) + bl([[6, -106], [40, -96], [74, -104], [70, -60], [38, -56], [6, -62]], '#FFC21A', { st: 24 }),
  radio: () => pc(A.jit([[-46, 0], [-46, -50], [46, -52], [46, 0]], 3, 6), '#D81E5B') + ov(-18, -25, 17, 17, CREAM, { flat: 1 }) + ov(-18, -25, 7, 7, DK, { flat: 1, st: 6 }) + `<path d="M12 -34h24M12 -20h24M30 -52l22-44" stroke="${DK}" stroke-width="6"/>`,
};
export const SIGHTS = Object.keys(S);
export const sight = (k, x, y, s = 1) => { seed(k.length * 71 + 9); return `<g class="sight" transform="translate(${x} ${y}) scale(${s})">${S[k]()}</g>`; };

