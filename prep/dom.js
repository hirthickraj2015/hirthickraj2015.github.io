// Tiny safe DOM builder. Text only ever goes in as text nodes.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') Object.entries(v).forEach(([p, x]) => el.style.setProperty(p, x));
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}

export function link(url, label, attrs = {}) {
  if (!/^https:\/\//i.test(url || '')) return label ? h('span', attrs, label) : null;
  return h('a', { ...attrs, href: url, target: '_blank', rel: 'noopener noreferrer' }, label);
}

export const btn = (label, onclick, cls = 'quiet', attrs = {}) =>
  h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs }, label);

export const duration = (hours) => (hours < 1 ? 'under an hour' : `${hours} h`);
