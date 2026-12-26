import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { checkDist } from '../scripts/check-dist.mjs';

const FP = Array.from({ length: 32 }, () => 'AB').join(':');
const SITE = 'https://2eno.dev';

const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'none'";

const page = (o = {}) => {
  const { lang = 'en', path = '/', extra = '', csp = CSP, title = 'Home' } = o;
  return `<!doctype html><html lang="${lang}"><head>
${csp ? `<meta http-equiv="Content-Security-Policy" content="${csp}">` : ''}
<title>${title}</title><meta name="description" content="desc">
<link rel="canonical" href="${SITE}${path}">
<link rel="alternate" hreflang="en" href="${SITE}/"><link rel="alternate" hreflang="de" href="${SITE}/de/">
</head><body>${extra}</body></html>`;
};

/** Seite ohne hreflang-Links – für Tests, die das Fehlen prüfen müssen. */
const nohreflangPage = (o = {}) => {
  const { lang = 'en', path = '/', extra = '', csp = CSP, title = 'Home' } = o;
  return `<!doctype html><html lang="${lang}"><head>
${csp ? `<meta http-equiv="Content-Security-Policy" content="${csp}">` : ''}
<title>${title}</title><meta name="description" content="desc">
<link rel="canonical" href="${SITE}${path}">
</head><body>${extra}</body></html>`;
};

const base = {
  CNAME: '2eno.dev\n',
  '.nojekyll': '',
  '.well-known/assetlinks.json': JSON.stringify([{ target: { package_name: 'a.b', sha256_cert_fingerprints: [FP] } }]),
  'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url></urlset>`,
  'robots.txt': 'User-agent: *\n',
  '404.html': page({ title: '404' }).replace('</head>', '<meta name="robots" content="noindex"></head>').replace(/<link rel="canonical"[^>]*>/, ''),
  'app-ads.txt': '# comment\nexample.com, pub-123, DIRECT, f08c47fec0942fa0\nCONTACT=a@b.c\n',
  'index.html': page(),
  'de/index.html': page({ lang: 'de', path: '/de/' }),
};

let dir;
async function make(overrides = {}) {
  const files = { ...base, ...overrides };
  for (const [f, c] of Object.entries(files)) {
    if (c === null) continue;
    await mkdir(dirname(join(dir, f)), { recursive: true });
    await writeFile(join(dir, f), c);
  }
  return checkDist({ dist: dir });
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'check-dist-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('checkDist', () => {
  it('passes on a valid dist', async () => {
    const r = await make();
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.htmlCount).toBe(3);
  });

  it('reports a missing required file', async () => {
    const r = await make({ 'robots.txt': null });
    expect(r.errors).toContain('Fehlt: dist/robots.txt');
  });

  it('reports a wrong CNAME', async () => {
    const r = await make({ CNAME: 'example.org' });
    expect(r.errors.some((e) => e.startsWith('CNAME'))).toBe(true);
  });

  it('reports invalid assetlinks.json', async () => {
    const r = await make({ '.well-known/assetlinks.json': '{not json' });
    expect(r.errors.some((e) => e.startsWith('assetlinks.json ungültig'))).toBe(true);
  });

  it('reports placeholder and empty assetlinks fingerprints', async () => {
    const r = await make({
      '.well-known/assetlinks.json': JSON.stringify([
        { target: { package_name: 'p.one', sha256_cert_fingerprints: ['[SHA256]'] } },
        { target: { package_name: 'p.two', sha256_cert_fingerprints: [] } },
      ]),
    });
    expect(r.errors.some((e) => e.includes('p.one') && e.includes('Fingerprint'))).toBe(true);
    expect(r.errors.some((e) => e.includes('p.two') && e.includes('leer'))).toBe(true);
  });

  it('reports invalid and empty app-ads.txt', async () => {
    const bad = await make({ 'app-ads.txt': 'not a valid line\n' });
    expect(bad.errors.some((e) => e.startsWith('app-ads.txt Zeile 1'))).toBe(true);
    await rm(dir, { recursive: true, force: true });
    dir = await mkdtemp(join(tmpdir(), 'check-dist-'));
    const empty = await make({ 'app-ads.txt': '  \n' });
    expect(empty.errors).toContain('app-ads.txt ist leer');
  });

  it('reports dead internal links but accepts existing ones', async () => {
    const r = await make({ 'index.html': page({ extra: '<a href="/de/">ok</a><a href="/missing/">x</a>' }) });
    expect(r.errors).toEqual(['index.html: toter Link /missing/']);
  });

  it('skips links to external project paths from content files', async () => {
    const projects = await mkdtemp(join(tmpdir(), 'check-dist-projects-'));
    await writeFile(join(projects, 'x.md'), "---\nurl: '/other-repo/'\n---\n");
    await make({ 'index.html': page({ extra: '<a href="/other-repo/">p</a><a href="/other-repo/#features">f</a>' }) });
    const r = await checkDist({ dist: dir, projectsDir: projects });
    await rm(projects, { recursive: true, force: true });
    expect(r.errors).toEqual([]);
  });

  it('accepts valid same-page anchors, the empty fragment and #top', async () => {
    const extra = '<a href="#main">a</a><a href="#">b</a><a href="#top">c</a><a href="#%C3%BCber">d</a><main id="main"></main><p id="über"></p>';
    const r = await make({ 'index.html': page({ extra }) });
    expect(r.errors).toEqual([]);
  });

  it('reports a missing same-page anchor', async () => {
    const r = await make({ 'index.html': page({ extra: '<a href="#gone">x</a><main id="main" data-id="gone"></main>' }) });
    expect(r.errors).toEqual(['index.html: Anker fehlt #gone']);
  });

  it('accepts valid anchors on another page', async () => {
    const r = await make({
      'index.html': page({ extra: `<a href="/de/#projects">a</a><a href="/de/?q=1#projects">b</a><a href="${SITE}/de/#projects">c</a>` }),
      'de/index.html': page({ lang: 'de', path: '/de/', extra: '<section id="projects"></section>' }),
    });
    expect(r.errors).toEqual([]);
  });

  it('reports missing anchors on another page', async () => {
    const r = await make({
      'index.html': page({ extra: `<a href="/de/#projects">a</a><a href="${SITE}/de/#projects">b</a><section id="projects"></section>` }),
    });
    expect(r.errors).toEqual(['index.html: Anker fehlt /de/#projects', `index.html: Anker fehlt ${SITE}/de/#projects`]);
  });

  it('does not check fragments of non-HTML files', async () => {
    const r = await make({ 'index.html': page({ extra: '<img src="/icons.svg#star">' }), 'icons.svg': '<svg></svg>' });
    expect(r.errors).toEqual([]);
  });

  it('reports malformed URLs with their file and keeps checking', async () => {
    const r = await make({
      'index.html': page({ extra: `<a href="/foo%/">a</a><a href="#%zz">b</a><a href="${SITE}:x/">c</a><a href="/missing/">d</a>` }),
      'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url><url><loc>${SITE}/bar%/</loc></url></urlset>`,
    });
    expect(r.errors).toEqual([
      'index.html: ungültige URL /foo%/',
      'index.html: ungültige URL #%zz',
      `index.html: ungültige URL ${SITE}:x/`,
      'index.html: toter Link /missing/',
      `sitemap: ungültige URL ${SITE}/bar%/`,
    ]);
  });

  it('reports external resources but allows external hyperlinks', async () => {
    const r = await make({
      'index.html': page({ extra: '<a href="https://example.com">ok</a><img src="https://cdn.example.com/a.png">' }),
    });
    expect(r.errors).toEqual(['index.html: externe Ressource https://cdn.example.com/a.png']);
  });

  it('reports sitemap URLs that do not exist or are foreign', async () => {
    const r = await make({
      'sitemap.xml': `<urlset><url><loc>${SITE}/gone/</loc></url><url><loc>https://other.org/</loc></url></urlset>`,
    });
    expect(r.errors).toContain(`sitemap: Seite fehlt ${SITE}/gone/`);
    expect(r.errors).toContain('sitemap: fremde URL https://other.org/');
  });

  it('reports a missing CSP meta tag', async () => {
    const r = await make({ 'index.html': page({ csp: null }) });
    expect(r.errors).toEqual(['index.html: CSP-Meta fehlt']);
  });

  it('accepts the policy currently defined in BaseLayout.astro', async () => {
    const layout = await readFile(new URL('../src/layouts/BaseLayout.astro', import.meta.url), 'utf8');
    const csp = layout.match(/const csp = "([^"]+)";/)?.[1];
    expect(csp).toBeTruthy();
    const r = await make({ 'index.html': page({ csp }) });
    expect(r.errors).toEqual([]);
  });

  it('ignores directive order, source order, whitespace and a trailing semicolon', async () => {
    const csp = "form-action 'none';base-uri 'none'; script-src 'self';  style-src 'unsafe-inline' 'self'; img-src data: 'self'; default-src 'self';";
    const r = await make({ 'index.html': page({ csp }) });
    expect(r.errors).toEqual([]);
  });

  it.each([
    ['an external script-src', CSP.replace("script-src 'self'", 'script-src *'), "CSP-Direktive script-src geändert: „*“, erwartet „'self'“"],
    ["'unsafe-inline' in script-src", CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"), "CSP-Direktive script-src geändert: „'self' 'unsafe-inline'“, erwartet „'self'“"],
    ['a missing base-uri', CSP.replace("base-uri 'none'; ", ''), "CSP-Direktive base-uri fehlt, erwartet „'none'“"],
    ['an additional directive', `${CSP}; script-src-elem *`, 'CSP-Direktive script-src-elem unerwartet: „*“'],
    // Browsers use the first occurrence and ignore later ones.
    ['a duplicate directive', `script-src *; ${CSP}`, 'CSP-Direktive script-src mehrfach vorhanden'],
  ])('reports a CSP with %s', async (_name, csp, message) => {
    const r = await make({ 'de/index.html': page({ lang: 'de', path: '/de/', csp }) });
    expect(r.errors).toContain(`de/index.html: ${message}`);
  });

  it('does not count a commented-out CSP meta tag', async () => {
    const html = page().replace(/<meta http-equiv[^>]*>/, '<!-- $& -->');
    const r = await make({ 'index.html': html });
    expect(r.errors).toEqual(['index.html: CSP-Meta fehlt']);
  });

  it('reports a wrong html lang and missing hreflang', async () => {
    const r = await make({ 'de/index.html': page({ lang: 'en', path: '/de/' }).replace(/<link rel="alternate" hreflang="de"[^>]*>/, '') });
    expect(r.errors.some((e) => e.includes('de/index.html') && e.includes('erwartet "de"'))).toBe(true);
    expect(r.errors).toContain('de/index.html: hreflang="de" fehlt');
  });

  it('reports missing title, duplicate description and bad canonical', async () => {
    const html = page({ title: '' }).replace('<meta name="description" content="desc">', '<meta name="description" content="a"><meta name="description" content="b">').replace(SITE + '/"', 'https://evil.example/"');
    const r = await make({ 'index.html': html });
    expect(r.errors.some((e) => e.includes('<title>'))).toBe(true);
    expect(r.errors.some((e) => e.includes('meta description'))).toBe(true);
    expect(r.errors.some((e) => e.includes('canonical'))).toBe(true);
  });

  describe('external resources in CSS and <link> tags', () => {
    const ext = 'https://cdn.example.com/x';
    const html = (extra) => ({ 'index.html': page({ extra }) });
    const cases = {
      'url() in a CSS file': { 'a.css': `body{background:url(${ext})}` },
      '@import in a CSS file': { 'a.css': `@import "${ext}";` },
      '@import without whitespace (double-quoted)': { 'a.css': `@import"${ext}";` },
      '@import without whitespace (single-quoted)': { 'a.css': `@import'${ext}';` },
      'url() with inner whitespace (double-quoted)': { 'a.css': `a{background:url( "${ext}" )}` },
      'url() with inner whitespace (single-quoted)': { 'a.css': `a{background:url('${ext}' )}` },
      'url() with inner whitespace (bare)': { 'a.css': `a{background:url(${ext} )}` },
      'bare url() containing a semicolon': { 'a.css': `@import url(${ext}?a;b);` },
      '@import url() in a CSS file (double-quoted)': { 'a.css': `@import url("${ext}");` },
      '@import url() in a CSS file (single-quoted)': { 'a.css': `@import url('${ext}');` },
      '@import url() in a CSS file (bare)': { 'a.css': `@import url(${ext});` },
      'url() in an inline style': html(`<p style="background:url(&quot;${ext}&quot;)">x</p>`),
      'rel=icon': html(`<link rel="icon" href="${ext}">`),
      'rel=dns-prefetch': html(`<link rel="dns-prefetch" href="//cdn.example.com/x">`),
      'multi-value rel': html(`<link rel="shortcut icon" href="${ext}">`),
      'url() in a <style> block': html(`<style>@font-face{src:url('${ext}')}</style>`),
      '@import url() in a <style> block': html(`<style>@import url("${ext}");</style>`),
      'alternate stylesheet': html(`<link rel="alternate stylesheet" href="${ext}">`),
    };

    it.each(Object.entries(cases))('reports external %s', async (_name, files) => {
      const r = await make(files);
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0]).toContain('cdn.example.com/x');
    });

    it('allows navigational links, data: and same-origin URLs', async () => {
      const r = await make({
        'a.css': `/* url(${ext}) */ @import "/b.css"; a{background:url(data:image/png;base64,AA==)} b{background:url("${SITE}/i.png")} c{background:url(../i.png)}`,
        ...html(`<link rel="me" href="https://example.com/@x"><p style="background:url('data:image/svg+xml,<svg/>')">x</p>`),
      });
      expect(r.errors).toEqual([]);
    });
  });

  describe('sitemap completeness', () => {
    it('reports a page missing from the sitemap', async () => {
      // Add a new page but don't add it to the sitemap
      const r = await make({
        'apps/index.html': page({ lang: 'en', path: '/apps/', title: 'Apps' }),
        'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url></urlset>`,
      });
      expect(r.errors).toContain(`sitemap: Seite fehlt: ${SITE}/apps/ (in apps/index.html)`);
    });

    it('reports a page listed more than once in the sitemap', async () => {
      const r = await make({
        'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url></urlset>`,
      });
      expect(r.errors).toEqual([`sitemap: Seite mehrfach gelistet: ${SITE}/ (in index.html)`]);
    });

    it('exempts a noindex page from the reverse sitemap check', async () => {
      // A noindex page not in sitemap.xml must NOT be flagged by the reverse check.
      // Uses a non-404 filename to prove the isNoindex check (not a filename
      // whitelist) is what causes the exemption.
      const r = await make({
        'private.html': page({ extra: '', title: 'Private' }).replace('</head>', '<meta name="robots" content="noindex">').replace(/<link rel="canonical"[^>]*>/, ''),
        'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url></urlset>`,
      });
      expect(r.errors).toEqual([]);
    });
  });

  describe('canonical accuracy', () => {
    it('expects a non-index HTML file under its file name', async () => {
      const r = await make({
        'foo.html': page({ path: '/foo.html', title: 'Foo' }),
        'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url><url><loc>${SITE}/foo.html</loc></url></urlset>`,
      });
      expect(r.errors).toEqual([]);
    });

    it('reports a canonical pointing to another page', async () => {
      const r = await make({
        'index.html': page({ extra: '', path: '/apps/' }), // canonical says /apps/ but file is index.html
        'apps/index.html': page({ lang: 'en', path: '/apps/', title: 'Apps' }),
        'sitemap.xml': `<urlset><url><loc>${SITE}/</loc></url><url><loc>${SITE}/de/</loc></url><url><loc>${SITE}/apps/</loc></url></urlset>`,
      });
      expect(r.errors).toEqual([`index.html: canonical fehlt/mehrfach oder falsch (erwartet ${SITE}/, gefunden ${SITE}/apps/)`]);
    });

    it('reports a canonical on a foreign host with the same prefix', async () => {
      // page() would create a double-prefix URL, so we build the HTML manually.
      const html = `<!doctype html><html lang="en"><head>
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>Home</title><meta name="description" content="desc">
<link rel="canonical" href="https://2eno.dev.example.org/">
<link rel="alternate" hreflang="en" href="${SITE}/"><link rel="alternate" hreflang="de" href="${SITE}/de/">
</head><body></body></html>`;
      const r = await make({ 'index.html': html });
      expect(r.errors).toEqual([`index.html: canonical fehlt/mehrfach oder falsch (erwartet ${SITE}/, gefunden https://2eno.dev.example.org/)`]);
    });
  });

  describe('noindex detection', () => {
    it.each([
      '<meta name="robots" content="noindex" />',
      '<meta content="noindex, follow" name="robots">',
    ])('recognises %s', async (meta) => {
      const r = await make({ 'index.html': nohreflangPage().replace('</head>', `${meta}</head>`) });
      expect(r.errors).toEqual([]);
    });

    it('reports missing hreflang and sitemap even when body text contains "noindex"', async () => {
      // Page has "noindex" only in body text (no meta tag), is missing hreflang,
      // and is absent from the sitemap. Without the fix the reverse sitemap check
      // would wrongly skip it (matching "noindex" in body text).
      // Uses nohreflangPage so the page lacks hreflang links, ensuring the test
      // asserts that validation errors ARE still reported.
      const sitemap = `<urlset><url><loc>${SITE}/de/</loc></url></urlset>`;
      const r = await make({
        'index.html': nohreflangPage({ extra: '<p>This page uses a noindex policy.</p>' }),
        'sitemap.xml': sitemap,
      });
      // Body text "noindex" must NOT suppress any validation.
      expect(r.errors).toContain('index.html: hreflang="en" fehlt');
      expect(r.errors).toContain('index.html: hreflang="de" fehlt');
      expect(r.errors).toContain(`sitemap: Seite fehlt: ${SITE}/ (in index.html)`);
    });

    it('exempts pages with a noindex meta tag from hreflang check', async () => {
      // nohreflangPage has no hreflang links. Without the noindex exemption the
      // hreflang check would report errors, so this test proves the exemption
      // is what allows it to pass.
      const html = nohreflangPage()
        .replace('</head>', '<meta name="robots" content="noindex">');
      const r = await make({ 'index.html': html });
      // noindex page should not be checked for hreflang
      expect(r.errors).toEqual([]);
    });
  });

  describe('unfilled placeholders', () => {
    const ph = { 'index.html': page({ extra: '<mark class="placeholder">[E-MAIL-ADRESSE]</mark>' }) };

    it('warns by default', async () => {
      const r = await make(ph);
      expect(r.errors).toEqual([]);
      expect(r.warnings).toHaveLength(1);
      expect(r.warnings[0]).toContain('[E-MAIL-ADRESSE]');
    });

    it('fails in strict mode', async () => {
      await make(ph);
      const r = await checkDist({ dist: dir, strict: true });
      expect(r.warnings).toEqual([]);
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0]).toContain('[E-MAIL-ADRESSE]');
    });
  });
});
