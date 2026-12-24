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

// ---------- fixture ----------

const cssText = fs.readFileSync(
  path.join(process.cwd(), 'src', 'styles', 'global.css'),
  'utf8',
);

// Extract hex values from CSS variable assignments.
function extractVar(name) {
  // Match #--name: #<hex>; but only the first (light-mode) occurrence before any @media block.
  // For dark-mode vars inside @media (prefers-color-scheme: dark) we search separately.
  const light = cssText.split('@media')[0];
  const m = new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i').exec(light);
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

/** Extract dark-mode badge accent colours from inside the @media (prefers-color-scheme: dark) block. */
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

// ---------- tests ----------

describe('badge contrast (WCAG AA ≥ 4.5:1)', () => {
  const bgLight = extractVar('bg');
  const bgElevatedLight = extractVar('bg-elevated');
  const bgLightDark = '#09090f'; // from dark :root
  const bgElevatedLightDark = '#12131c'; // from dark :root

  const lightColors = extractStatusColorsLight();
  const darkColors = extractStatusColorsDark();

  it('reports every known status for light mode', () => {
    expect(Object.keys(lightColors).sort()).toContain('released');
    expect(Object.keys(lightColors).sort()).toContain('beta');
  });

  it('reports every known status for dark mode', () => {
    expect(Object.keys(darkColors).sort()).toContain('released');
    expect(Object.keys(darkColors).sort()).toContain('beta');
  });

  // Build all scenarios with status included.
  const scenarios = [];
  for (const [status, accent] of Object.entries(lightColors)) {
    scenarios.push({ status, mode: 'light', accent, bg: bgLight });
    scenarios.push({ status, mode: 'light', accent, bg: bgElevatedLight });
  }
  for (const [status, accent] of Object.entries(darkColors)) {
    scenarios.push({ status, mode: 'dark', accent, bg: bgLightDark });
    scenarios.push({ status, mode: 'dark', accent, bg: bgElevatedLightDark });
  }

  // Check text (accent) on badge-background (10% tint).
  it.each(scenarios)(
    '$status ($mode) accent $accent on tint over $bg ≥ 4.5:1',
    ({ status, mode, accent, bg }) => {
      const tint = mixTint(accent, 10, bg);
      const ratio = contrastRatio(accent, tint);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    },
  );
});
