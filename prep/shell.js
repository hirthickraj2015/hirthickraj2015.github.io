// The one layout every screen uses: a drawn stage beside (or above) a panel, and one row of actions in one place.
import { btn, h } from './dom.js';
import { artNum, bossName, fit } from './look.js';
import { portrait } from './scene.js';

/**
 * split(app, scene, children, options)
 *   scene    what a *Scene() function returned, or null
 *   options  back: label of the way out of a sheet (null hides it); act: 1-7 colours, default the current boss;
 *            mode: 'day' | 'focus' | 'night'; play: false to leave the movement for later; cls: extra class on the panel
 */
export function split(app, scene, children, { back = null, act = '', mode = 'day', play = true, cls = '' } = {}) {
  const el = h('div', { class: `split${scene ? '' : ' bare'}`, 'data-wear': `${act} ${mode}` },
    scene?.el, h('div', { class: `panel ${cls}` }, back && h('p', { class: 'way' }, btn(back, () => app.close(), 'or')), children));
  if (play && scene?.play) queueMicrotask(() => scene.play());
  return el;
}
/** Calm paper for anything with a list or much to read: one column, with an optional narrow one beside it. */
export function sheet(app, children, { side = null, back = null, act = '', cls = '' } = {}) {
  return h('div', { class: `calm ${cls}`, 'data-wear': `${act} calm` },
    h('div', { class: 'col' }, back && h('p', { class: 'way' }, btn(back, () => app.close(), 'or')), children), side && h('aside', { class: 'side' }, side));
}
/** The creature on a patch of its own colour. */
export const patch = (scene, attrs = {}) => h('div', { class: 'patch', ...attrs }, scene.el);
/** The primary action, then quiet ones under it. Always the last thing in a panel. */
export const acts = (main, ...others) => h('div', { class: 'acts' }, main, others.flat().filter(Boolean).length > 0 && h('div', { class: 'row' }, others));
export const go = (label, fn, attrs) => btn(label, fn, 'go', attrs);
export const or = (label, fn, attrs) => btn(label, fn, 'or', attrs);
export const title = (text, cls = '') => h('h1', { tabindex: -1, class: cls }, text);

/** A boss as a still picture, from what bosses() gives. */
export const bodyOf = (boss) => ({ num: artNum(boss), at: -1, beaten: !!boss.beaten, face: Math.min(5, 1 + (boss.stage || 0)),
  steps: fit(artNum(boss), (boss.stages || []).flatMap((s) => s.core).map((c) => ({ id: c.id, title: c.title, done: !!c.done && !boss.beaten, k: 4, cut: 0 }))) });
export const bossArt = (boss, options = {}) => portrait(bodyOf(boss), { label: bossName(boss), ...options });
