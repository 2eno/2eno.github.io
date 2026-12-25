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

// ---------- fixture loaders ----------

const cwd = process.cwd();

/**
 * Load a CSS file, returning helpers that operate on that file.
 */
function loadFixture(relative) {
  const cssText = fs.readFileSync(path.join(cwd, relative), 'utf8');

  /** Extract a `:root` colour variable value (e.g. "#f7f7fb") from the light :root block. */
  function extractVar(name) {
    const light = cssText.split('@media')[0];
    const m = new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i').exec(light);
    return m ? `#${m[1]}` : null;
  }

  /** Extract a `:root` colour variable value from the dark :root block. */
  function extractVarDark(name) {
    const dark = cssText.slice(cssText.lastIndexOf('@media (prefers-color-scheme: dark)') + 1);
    const m = new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i').exec(dark);
    return m ? `#${m[1]}` : null;
  }

  /**
   * Extract badge status colours.
   * Light-mode rules sit outside @media blocks.
   * Dark-mode rules are inside the final @media (prefers-color-scheme: dark) block.
   */
  function extractStatusColorsLight() {
    const darkIdx = cssText.lastIndexOf('@media (prefers-color-scheme: dark)');
    const beforeDark = cssText.slice(0, darkIdx);
    const blocks = beforeDark.match(/\.badge\[data-status='([^']+)'\]\s*\{[^}]*--accent:\s*#([0-9a-f]{6})[^}]*\}/gi) ?? [];
    const out = {};
    for (const block of blocks) {
      const m = /^\.badge\[data-status='([^']+)'\]\s*\{[^}]*--accent:\s*#([0-9a-f]{6})/i.exec(block);
      if (m) out[m[1]] = `#${m[2]}`;
    }
    return out;
  }

  function extractStatusColorsDark() {
    const dark = cssText.slice(cssText.lastIndexOf('@media (prefers-color-scheme: dark)') + 1);
    const blocks = dark.match(/\.badge\[data-status='([^']+)'\]\s*\{[^}]*--accent:\s*#([0-9a-f]{6})[^}]*\}/gi) ?? [];
    const out = {};
    for (const block of blocks) {
      const m = /^\.badge\[data-status='([^']+)'\]\s*\{[^}]*--accent:\s*#([0-9a-f]{6})/i.exec(block);
      if (m) out[m[1]] = `#${m[2]}`;
    }
    return out;
  }

  /** Extract every `--name: <value>` from the light :root block. */
  function extractLightVars() {
    const light = cssText.split('@media')[0];
    const m = light.matchAll(/(--[\w-]+):\s*([^;]+)/g);
    const out = {};
    for (const [, name, val] of m) {
      const trimmed = val.trim();
      // Only record hash-colour values (ignore color-mix, var(), etc.)
      const hm = /^#([0-9a-f]{6})$/i.exec(trimmed);
      if (hm) out[name] = `#${hm[1]}`;
    }
    return out;
  }

  /** Extract every `--name: <value>` from the dark :root block. */
  function extractDarkVars() {
    const dark = cssText.slice(cssText.lastIndexOf('@media (prefers-color-scheme: dark)') + 1);
    const m = dark.matchAll(/(--[\w-]+):\s*([^;]+)/g);
    const out = {};
    for (const [, name, val] of m) {
      const trimmed = val.trim();
      const hm = /^#([0-9a-f]{6})$/i.exec(trimmed);
      if (hm) out[name] = `#${hm[1]}`;
    }
    return out;
  }

  return {
    cssText,
    extractVar,
    extractVarDark,
    extractStatusColorsLight,
    extractStatusColorsDark,
    extractLightVars,
    extractDarkVars,
  };
}

// ---------- load both fixtures ----------

const main = loadFixture('src/styles/global.css');
const template = loadFixture('templates/repo-landing/docs/style.css');

// ---------- :root variable drift detection ----------

describe(':root colour variables must match between main site and template', () => {
  const mainLight = main.extractLightVars();
  const templateLight = template.extractLightVars();
  const mainDark = main.extractDarkVars();
  const templateDark = template.extractDarkVars();

  for (const [name, val] of Object.entries(mainLight)) {
    it(`light ${name} matches`, () => {
      expect(templateLight[name]).toBeDefined();
      expect(templateLight[name]).toBe(val);
    });
  }

  for (const [name, val] of Object.entries(mainDark)) {
    it(`dark ${name} matches`, () => {
      expect(templateDark[name]).toBeDefined();
      expect(templateDark[name]).toBe(val);
    });
  }

  // Ensure template has no extra colour vars the main site lacks.
  for (const name of Object.keys(templateLight)) {
    if (!(name in mainLight)) {
      it(`template light ${name} should not exist`, () => {
        expect(name).toBe(undefined);
      });
    }
  }
  for (const name of Object.keys(templateDark)) {
    if (!(name in mainDark)) {
      it(`template dark ${name} should not exist`, () => {
        expect(name).toBe(undefined);
      });
    }
  }
});

// ---------- badge contrast (WCAG AA ≥ 4.5:1) ----------

/**
 * Run contrast checks for a single fixture and push scenarios into an array.
 */
function runContrastFor(fixture, scenarios) {
  const bgLight = fixture.extractVar('bg');
  const bgElevatedLight = fixture.extractVar('bg-elevated');
  const bgLightDark = fixture.extractVarDark('bg') || '#09090f';
  const bgElevatedLightDark = fixture.extractVarDark('bg-elevated') || '#12131c';

  const lightColors = fixture.extractStatusColorsLight();
  const darkColors = fixture.extractStatusColorsDark();

  for (const [status, accent] of Object.entries(lightColors)) {
    scenarios.push({ status, mode: 'light', accent, bg: bgLight, label: fixture.label });
    scenarios.push({ status, mode: 'light', accent, bg: bgElevatedLight, label: fixture.label });
  }
  for (const [status, accent] of Object.entries(darkColors)) {
    scenarios.push({ status, mode: 'dark', accent, bg: bgLightDark, label: fixture.label });
    scenarios.push({ status, mode: 'dark', accent, bg: bgElevatedLightDark, label: fixture.label });
  }
}

describe('badge contrast (WCAG AA ≥ 4.5:1)', () => {
  const scenarios = [];
  main.label = 'src/styles/global.css';
  template.label = 'templates/repo-landing/docs/style.css';

  runContrastFor(main, scenarios);
  runContrastFor(template, scenarios);

  it('reports every known status for light mode', () => {
    expect(Object.keys(main.extractStatusColorsLight()).sort()).toEqual(Object.keys(template.extractStatusColorsLight()).sort());
    expect(Object.keys(main.extractStatusColorsLight()).sort()).toContain('released');
    expect(Object.keys(main.extractStatusColorsLight()).sort()).toContain('beta');
  });

  it('reports every known status for dark mode', () => {
    expect(Object.keys(main.extractStatusColorsDark()).sort()).toEqual(Object.keys(template.extractStatusColorsDark()).sort());
    expect(Object.keys(main.extractStatusColorsDark()).sort()).toContain('released');
    expect(Object.keys(main.extractStatusColorsDark()).sort()).toContain('beta');
  });

  it('badge status colours match between main site and template', () => {
    const mainLightColors = main.extractStatusColorsLight();
    const templateLightColors = template.extractStatusColorsLight();
    const mainDarkColors = main.extractStatusColorsDark();
    const templateDarkColors = template.extractStatusColorsDark();

    for (const [status, accent] of Object.entries(mainLightColors)) {
      expect(templateLightColors[status]).toBe(accent);
    }
    for (const [status, accent] of Object.entries(mainDarkColors)) {
      expect(templateDarkColors[status]).toBe(accent);
    }
  });

  // Check text (accent) on badge-background (10% tint).
  it.each(scenarios)(
    '$label — $status ($mode) accent $accent on tint over $bg ≥ 4.5:1',
    ({ accent, bg }) => {
      const tint = mixTint(accent, 10, bg);
      const ratio = contrastRatio(accent, tint);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    },
  );
});
