// The repo landing page template links into the main site with root-absolute URLs.
// check-dist only looks at dist/, so these links are checked against the source tree here.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const html = readFileSync(join(root, 'templates/repo-landing/docs/index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const links = [...new Set([...html.matchAll(/\b(?:href|src)="(\/(?!\/)[^"]*)"/g)].map((m) => m[1]))];

const isFile = (file) => existsSync(file) && statSync(file).isFile();

/** Source of an .astro file plus all .astro files it imports (views, layout, components). */
function astroSources(file, seen = new Set()) {
  if (seen.has(file)) return '';
  seen.add(file);
  const source = readFileSync(file, 'utf8');
  const imports = [...source.matchAll(/from '(\.[^']*\.astro)'/g)];
  return source + imports.map((m) => astroSources(resolve(dirname(file), m[1]), seen)).join('');
}

/** Returns why a link is broken, or null if it resolves. */
function problem(link) {
  const [path, fragment] = link.split('#');
  if (isFile(join(root, 'public', path))) return null;
  if (!path.endsWith('/')) return 'no such public file (page links need a trailing slash)';
  const page = [`${path}index.astro`, `${path.slice(0, -1)}.astro`]
    .map((candidate) => join(root, 'src/pages', candidate))
    .find(isFile);
  if (!page) return 'no such page';
  if (!path.startsWith('/de/')) return 'German template links to a non-German page';
  if (fragment && !astroSources(page).includes(`id="${fragment}"`)) return `no element with id="${fragment}"`;
  return null;
}

describe('repo landing page template', () => {
  it('has root-absolute links to check', () => {
    expect(links.length).toBeGreaterThan(0);
  });

  it.each(links)('%s resolves in the source tree', (link) => {
    expect(problem(link)).toBeNull();
  });
});
