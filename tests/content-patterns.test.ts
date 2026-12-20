import { describe, expect, it } from 'vitest';
import { FINGERPRINT_RE, PACKAGE_NAME_RE } from '../src/content-patterns';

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
