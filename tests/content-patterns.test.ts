import { describe, expect, it } from 'vitest';
import { FINGERPRINT_RE, PACKAGE_NAME_RE, PROJECT_URL_RE, isNonBlankText } from '../src/content-patterns';
import { z } from 'astro/zod';

const validFp = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':');

describe('FINGERPRINT_RE', () => {
  it('akzeptiert 32 Hex-Paare in Großbuchstaben', () => {
    expect(FINGERPRINT_RE.test(validFp)).toBe(true);
  });
  it('akzeptiert Platzhalter in eckigen Klammern', () => {
    expect(FINGERPRINT_RE.test('[SHA-256 hier eintragen]')).toBe(true);
  });
  it('lehnt Kleinbuchstaben und falsche Länge ab', () => {
    expect(FINGERPRINT_RE.test(validFp.toLowerCase())).toBe(false);
    expect(FINGERPRINT_RE.test(validFp.slice(0, -3))).toBe(false);
    expect(FINGERPRINT_RE.test('')).toBe(false);
  });
});

describe('PACKAGE_NAME_RE', () => {
  it('akzeptiert dev.eno2.<app>', () => {
    expect(PACKAGE_NAME_RE.test('dev.eno2.myapp')).toBe(true);
  });
  it('lehnt falsches Präfix, Großbuchstaben und Ziffer am Anfang ab', () => {
    for (const bad of ['com.example.app', 'dev.eno2.', 'dev.eno2.App', 'dev.eno2.1app', 'dev.eno2.a.b']) {
      expect(PACKAGE_NAME_RE.test(bad)).toBe(false);
    }
  });
});

describe('PROJECT_URL_RE', () => {
  it('lehnt leere Zeichenkette ab', () => {
    expect(PROJECT_URL_RE.test('')).toBe(false);
  });
  it('lehnt javascript:-URLs ab', () => {
    expect(PROJECT_URL_RE.test('javascript:alert(1)')).toBe(false);
  });
  it('lehnt protocol-relative URLs ab', () => {
    expect(PROJECT_URL_RE.test('//host')).toBe(false);
  });
  it('lehnt backslash-relative URLs ab', () => {
    expect(PROJECT_URL_RE.test('\\/evil.com')).toBe(false);
  });
  it('lehnt tab nach erstem Slash ab', () => {
    expect(PROJECT_URL_RE.test('/\t/evil.com')).toBe(false);
  });
  it('lehnt http://-URLs ab (nur https erlaubt)', () => {
    expect(PROJECT_URL_RE.test('http://example.com')).toBe(false);
  });
  it('lehnt URLs mit Leerzeichen ab', () => {
    expect(PROJECT_URL_RE.test('https://example.com/hello world')).toBe(false);
  });
  it('akzeptiert https://-URLs', () => {
    expect(PROJECT_URL_RE.test('https://example.com')).toBe(true);
    expect(PROJECT_URL_RE.test('https://github.com/2eno/test')).toBe(true);
  });
  it('akzeptiert site-relative Pfade', () => {
    expect(PROJECT_URL_RE.test('/repo/')).toBe(true);
    expect(PROJECT_URL_RE.test('/')).toBe(true);
    expect(PROJECT_URL_RE.test('/path/to/page')).toBe(true);
  });
});

describe('nonBlankText (via isNonBlankText predicate)', () => {
  // The predicate is reused by the schema in content.config.ts.
  // We test the predicate directly (no astro:content dependency).
  const text = z.union([z.string(), z.object({ en: z.string(), de: z.string() })]);
  const nonBlankText = text.refine(isNonBlankText, 'Erwartet einen nicht-leeren Text.');

  // string form
  it('lehnt leeren String ab', () => {
    expect(nonBlankText.safeParse('').success).toBe(false);
  });
  it('lehnt Whitespaces-only ab', () => {
    expect(nonBlankText.safeParse('   ').success).toBe(false);
  });
  it('akzeptiert nicht-leeren String', () => {
    expect(nonBlankText.safeParse('screenshot').success).toBe(true);
  });

  // { en, de } form
  it('lehnt leeren en ab', () => {
    const r = nonBlankText.safeParse({ en: '', de: 'Bild' });
    expect(r.success).toBe(false);
  });
  it('lehnt leeren de ab', () => {
    const r = nonBlankText.safeParse({ en: 'image', de: '' });
    expect(r.success).toBe(false);
  });
  it('lehnt Whitespaces-only en/de ab', () => {
    expect(nonBlankText.safeParse({ en: '  ', de: 'text' }).success).toBe(false);
    expect(nonBlankText.safeParse({ en: 'text', de: '  ' }).success).toBe(false);
  });
  it('akzeptiert nicht-leere en/de', () => {
    expect(nonBlankText.safeParse({ en: 'screenshot', de: 'Screenshot' }).success).toBe(true);
  });
});
