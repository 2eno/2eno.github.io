import { describe, expect, it } from 'vitest';
import { inlineMd, switchHref } from '../src/i18n';

describe('inlineMd', () => {
  it('escaped <script>', () => {
    const out = inlineMd('<script>alert(1)</script>');
    expect(out).not.toContain('<script');
    expect(out).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  it('escaped & zu &amp;', () => {
    expect(inlineMd('Tom & Jerry')).toBe('Tom &amp; Jerry');
  });
  it('escaped doppelte Anführungszeichen', () => {
    expect(inlineMd('say "hi"')).toBe('say &quot;hi&quot;');
  });
  it('escaped HTML-Attribut-Injection im Text', () => {
    const out = inlineMd('<img src=x onerror="alert(1)">');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('"');
  });
  it('macht aus javascript:-Links keinen Link', () => {
    const out = inlineMd('[x](javascript:alert(1))');
    expect(out).not.toContain('<a');
    expect(out).not.toContain('href=');
  });
  it('lehnt data:- und Großschreibungs-Varianten ab', () => {
    expect(inlineMd('[x](data:text/html;base64,AAA)')).not.toContain('<a');
    expect(inlineMd('[x](JaVaScRiPt:alert(1))')).not.toContain('<a');
  });
  it('dokumentiert: protokollrelative Links (//host) werden als Pfad-Link gebaut', () => {
    // Dokumentiert aktuelles Verhalten: "//host" beginnt mit "/" und wird als Pfad-Link gebaut.
    expect(inlineMd('[x](//evil.example)')).toContain('<a href="//evil.example">');
  });
  it('baut https-Links mit rel=noopener', () => {
    expect(inlineMd('[Doku](https://example.com/a)')).toBe(
      '<a href="https://example.com/a" rel="noopener">Doku</a>',
    );
  });
  it('baut interne Links ohne rel', () => {
    expect(inlineMd('[Datenschutz](/privacy/)')).toBe('<a href="/privacy/">Datenschutz</a>');
  });
  it('Link-URL mit ) wird am ersten ) beendet', () => {
    expect(inlineMd('[x](https://a.example/b)c)')).toBe(
      '<a href="https://a.example/b" rel="noopener">x</a>c)',
    );
  });
  it('Anführungszeichen in URL können das href nicht verlassen', () => {
    const out = inlineMd('[x](https://a.example/"onmouseover="alert(1))');
    expect(out).not.toMatch(/href="[^"]*"[^>]*onmouseover=/);
    expect(out).not.toContain('"onmouseover');
  });
  it('fett, kursiv, code', () => {
    expect(inlineMd('**fett**')).toBe('<strong>fett</strong>');
    expect(inlineMd('*kursiv*')).toBe('<em>kursiv</em>');
    expect(inlineMd('`a<b`')).toBe('<code>a&lt;b</code>');
  });
  it('verschachtelt: ***x*** und **a *b* c** liefern wohlgeformtes HTML', () => {
    for (const input of ['***x***', '**a *b* c**', '*a **b** c*']) {
      const out = inlineMd(input);
      const open = (out.match(/<(strong|em)>/g) ?? []).length;
      const close = (out.match(/<\/(strong|em)>/g) ?? []).length;
      expect(open).toBe(close);
      expect(out).not.toContain('<script');
    }
  });
  it('Label eines Links wird escaped', () => {
    const out = inlineMd('[<b>x</b>](https://a.example)');
    expect(out).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(out).not.toContain('<b>');
  });

  it('Code-Spans mit Sternchen: `*.apk` und `*.aab` bleiben literal', () => {
    const out = inlineMd('`*.apk` und `*.aab`');
    expect(out).toBe('<code>*.apk</code> und <code>*.aab</code>');
  });

  it('Code-Span mit Asterismen: `a ** b ** c`', () => {
    const out = inlineMd('`a ** b ** c`');
    expect(out).toBe('<code>a ** b ** c</code>');
  });

  it('Code-Span mit Markdown-Link-Syntax: `[x](/y)`', () => {
    const out = inlineMd('`[x](/y)`');
    expect(out).toBe('<code>[x](/y)</code>');
  });
});

describe('switchHref', () => {
  it("switchHref('en','/') hängt ?lang=en an", () => {
    expect(switchHref('en', '/')).toBe('/?lang=en');
  });
  it('lässt andere Pfade und de unverändert', () => {
    expect(switchHref('en', '/apps/')).toBe('/apps/');
    expect(switchHref('de', '/')).toBe('/');
  });
});
