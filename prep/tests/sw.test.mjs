// Offline shell guard: every cached file exists, and every imported module or asset is cached.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = posix.join(dirname(fileURLToPath(import.meta.url)).replaceAll('\\', '/'), '..');
const read = (rel) => readFileSync(`${ROOT}/${rel}`, 'utf8');

function parseShell() {
  const src = read('sw.js');
  const cache = src.match(/const\s+CACHE\s*=\s*['"]([^'"]+)['"]/)?.[1];
  const block = src.match(/const\s+SHELL\s*=\s*\[([\s\S]*?)\];/)?.[1];
  assert.ok(cache && cache.startsWith('prep-shell'), 'CACHE must start with prep-shell so old caches are cleaned');
  assert.ok(block, 'SHELL list missing in sw.js');
  return [...block.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
}

function walkImports(entry, late = true) {
  const seen = new Set();
  const queue = [entry];
  const pattern = /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g;
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    assert.ok(existsSync(`${ROOT}/${file}`), `imported module missing on disk: ${file}`);
    const dir = posix.dirname(file);
    for (const m of read(file).matchAll(pattern)) {
      if (!m[1] && !late) continue;
      const next = posix.normalize(posix.join(dir, m[1] || m[2]));
      if (!seen.has(next)) queue.push(next);
    }
  }
  return seen;
}

test('every file listed in sw.js exists and the first load stays within 400 KB', () => {
  const shell = parseShell();
  assert.ok(shell.includes('./') && shell.includes('index.html'), 'sw.js must cache ./ and index.html');
  assert.equal(new Set(shell).size, shell.length, 'duplicate entries in SHELL');
  // Files reached only by import() come later and are cached in the background. They do not slow the first load.
  const first = walkImports('app.js', false);
  let bytes = 0, later = 0;
  for (const item of shell) {
    const rel = item === './' ? 'index.html' : item.replace(/^\.\//, '');
    const full = `${ROOT}/${rel}`;
    assert.ok(existsSync(full) && statSync(full).isFile(), `SHELL entry missing on disk: ${item}`);
    if (item === './') continue;
    if (rel.endsWith('.js') && !first.has(rel) && walkImports('app.js').has(rel)) later += statSync(full).size;
    else bytes += statSync(full).size;
  }
  assert.ok(bytes <= 400 * 1024, `first load exceeds 400 KB (${Math.round(bytes / 1024)} KB)`);
  assert.ok(later <= 100 * 1024, `late modules exceed 100 KB (${Math.round(later / 1024)} KB)`);
});

test('every module imported from app.js and every local shell asset is listed in sw.js', () => {
  const shell = new Set(parseShell().map((p) => p.replace(/^\.\//, '')));
  for (const mod of walkImports('app.js')) {
    assert.ok(shell.has(mod), `module imported by app.js is missing from sw.js SHELL: ${mod}`);
  }
  for (const m of read('index.html').matchAll(/\b(?:src|href)=["']([^"':#]+)["']/g)) {
    assert.ok(shell.has(m[1].replace(/^\.\//, '')), `index.html asset missing from sw.js SHELL: ${m[1]}`);
  }
  for (const m of read('app.css').matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    if (!m[1].startsWith('data:')) {
      assert.ok(shell.has(m[1].replace(/^\.\//, '')), `app.css asset missing from sw.js SHELL: ${m[1]}`);
    }
  }
});
