// Checks that --text-subtle meets WCAG AA (4.5:1) on every surface it is used on, including tinted ones.
// Colours and mix ratios are read from the sources, so a new app or theme change is covered too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

/** First capture group of `re`; fails loudly if the source no longer matches. */
function capture(source, re, what) {
  const match = source.match(re);
  assert.ok(match, `could not find ${what}`);
  return match[1];
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** color-mix(in srgb, a <share>%, b) */
const mix = (a, b, share) => a.map((v, i) => (v * share + b[i] * (100 - share)) / 100);

function luminance(color) {
  const [r, g, b] = color.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const css = read('src/styles/global.css');
const card = read('src/components/AppCard.astro');

const footerShare = Number(
  capture(
    read('src/components/Footer.astro'),
    /\.site-footer\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--bg-muted\) (\d+)%, var\(--bg\)\)/,
    'footer background mix',
  ),
);
// The glow is strongest in its corner while the card is hovered (element opacity 1).
const glowShare =
  Number(
    capture(card, /\.glow\s*\{[^}]*color-mix\(in srgb, var\(--app\) (\d+)%, transparent\)/, 'card glow mix'),
  ) * Number(capture(card, /\.app-card:hover \.glow\s*\{\s*opacity:\s*([\d.]+)/, 'hovered glow opacity'));
// The glow lies on the card background.
const cardSurface = capture(css, /^\.card\s*\{[^}]*background:\s*var\((--[\w-]+)\)/m, 'card background');

const defaultAccent = capture(
  read('src/content.config.ts'),
  /accent: z[^,]*?\.default\('(#[0-9a-f]{6})'\)/i,
  'default accent',
);
const apps = readdirSync(new URL('../src/content/apps/', import.meta.url))
  .filter((file) => file.endsWith('.md') && !file.startsWith('_'))
  .map((file) => {
    const source = read(`src/content/apps/${file}`);
    const accent = /^accent:/m.test(source)
      ? capture(source, /^accent:\s*['"]?(#[0-9a-f]{6})\b/im, `accent in ${file}`)
      : defaultAccent;
    return { file, accent };
  });

test('there are apps to check', () => assert.ok(apps.length > 0));

const themes = [
  ['light', /^:root\s*\{([^}]*)\}/m],
  ['dark', /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/],
];

for (const [name, rootRe] of themes) {
  test(`--text-subtle has at least 4.5:1 on every surface in ${name} mode`, () => {
    const root = capture(css, rootRe, `${name} :root block`);
    const color = (prop) => rgb(capture(root, new RegExp(`${prop}:\\s*(#[0-9a-f]{6});`, 'i'), `${name} ${prop}`));
    const surfaces = {
      '--bg': color('--bg'),
      '--bg-elevated': color('--bg-elevated'),
      footer: mix(color('--bg-muted'), color('--bg'), footerShare),
      ...Object.fromEntries(
        apps.map(({ file, accent }) => [
          `card glow of ${file}`,
          mix(rgb(accent), color(cardSurface), glowShare),
        ]),
      ),
    };

    const failures = Object.entries(surfaces)
      .map(([surface, background]) => [surface, contrast(color('--text-subtle'), background)])
      .filter(([, ratio]) => ratio < 4.5)
      .map(([surface, ratio]) => `${ratio.toFixed(2)}:1 against ${surface}`);
    assert.deepEqual(failures, []);
  });
}

test('the breadcrumb does not use --text-subtle', () => {
  // It sits on the app-coloured hero backdrop, which is darker than the surfaces checked above.
  const crumbs = capture(read('src/views/AppDetail.astro'), /\.crumbs\s*\{([^}]*)\}/, '.crumbs rule');
  assert.match(crumbs, /color:\s*var\(--text-muted\)/);
});
