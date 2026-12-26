import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// ---------- helpers ----------

/** Parse a hex color string to {r, g, b} in 0–255. */
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) throw new Error(`cannot parse hex: ${hex}`);
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

/** sRGB channel (0–255) → linear (0–1). */
function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Relative luminance from a hex colour. */
function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

/** WCAG 2 contrast ratio between two hex colours. */
function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Simulate `color-mix(in srgb, <accent> <pct>%, transparent)` over a background.
 * Returns the resulting hex colour.
 */
function mixTint(accent, pct, bg) {
  const a = hexToRgb(accent);
  const b = hexToRgb(bg);
  const f = pct / 100;
  const r = Math.round(a.r * f + b.r * (1 - f));
  const g = Math.round(a.g * f + b.g * (1 - f));
  const bl = Math.round(a.b * f + b.b * (1 - f));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

// ---------- stylesheets ----------

const MAIN = 'src/styles/global.css';
const TEMPLATE = 'templates/repo-landing/docs/style.css';
const DARK_MEDIA = /@media \(prefers-color-scheme: dark\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;

/** Map each selector to its declarations. Later rules win, as in the cascade. */
function parseRules(css) {
  const rules = {};
  for (const [, selectors, body] of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const declarations = Object.fromEntries(
      [...body.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)].map(([, name, value]) => [name, value.trim()]),
    );
    for (const selector of selectors.split(',')) {
      const key = selector.trim();
      rules[key] = { ...rules[key], ...declarations };
    }
  }
  return rules;
}

/** `:root` colours, badge status colours and badge tint of a stylesheet, per colour scheme. */
function loadStylesheet(file) {
  const css = fs.readFileSync(path.join(process.cwd(), file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const light = parseRules(css.replace(DARK_MEDIA, ''));
  const dark = parseRules([...css.matchAll(DARK_MEDIA)].map(([, inner]) => inner).join('\n'));

  const colourVars = (rules) =>
    Object.fromEntries(
      Object.entries(rules[':root'] ?? {}).filter(
        ([name, value]) => name.startsWith('--') && /#[0-9a-f]{3}|rgba?\(|hsla?\(|color-mix\(/i.test(value),
      ),
    );
  const statusColours = (rules) =>
    Object.fromEntries(
      Object.entries(rules).flatMap(([selector, declarations]) => {
        const status = /^\.badge\[data-status='([^']+)'\]$/.exec(selector)?.[1];
        return status ? [[status, declarations['--accent']]] : [];
      }),
    );

  return {
    file,
    tint: /^color-mix\(in srgb, var\(--accent\) (\d+)%, transparent\)$/.exec(light['.badge']?.background)?.[1],
    light: { vars: colourVars(light), statuses: statusColours(light) },
    dark: { vars: colourVars(dark), statuses: statusColours(dark) },
  };
}

const main = loadStylesheet(MAIN);
const template = loadStylesheet(TEMPLATE);
const modes = ['light', 'dark'];

// ---------- drift between main site and template ----------

describe('repo landing template matches global.css', () => {
  it.each(modes)('has the same :root colour variables (%s)', (mode) => {
    expect(main[mode].vars).toHaveProperty('--bg');
    expect(template[mode].vars).toEqual(main[mode].vars);
  });

  it.each(modes)('has the same badge status colours (%s)', (mode) => {
    expect(template[mode].statuses).toEqual(main[mode].statuses);
  });

  it('has the same badge background tint', () => {
    expect(template.tint).toBe(main.tint);
  });
});

// ---------- badge contrast (WCAG AA ≥ 4.5:1) ----------

describe.each([main, template])('badge contrast (WCAG AA ≥ 4.5:1) in $file', (sheet) => {
  it('uses a tinted badge background', () => {
    expect(sheet.tint).toBeDefined();
  });

  it.each(modes)('reports every known status (%s)', (mode) => {
    expect(Object.keys(sheet[mode].statuses)).toEqual(
      expect.arrayContaining(['released', 'beta', 'in-development', 'coming-soon']),
    );
  });

  const scenarios = modes.flatMap((mode) =>
    Object.entries(sheet[mode].statuses).flatMap(([status, accent]) =>
      ['--bg', '--bg-elevated'].map((name) => ({ status, mode, accent, bg: sheet[mode].vars[name] })),
    ),
  );

  // Check text (accent) on badge background (tint over the page background).
  it.each(scenarios)('$status ($mode) accent $accent on tint over $bg ≥ 4.5:1', ({ accent, bg }) => {
    const tint = mixTint(accent, Number(sheet.tint), bg);
    expect(contrastRatio(accent, tint)).toBeGreaterThanOrEqual(4.5);
  });
});
