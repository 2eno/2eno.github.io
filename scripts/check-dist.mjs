// Prüft den Build-Output in dist/:
//  - Pflichtdateien vorhanden (CNAME, .well-known/assetlinks.json, sitemap.xml, robots.txt, 404.html)
//  - CNAME-Inhalt korrekt, assetlinks.json ist gültiges JSON
//  - alle internen Links/Bilder (href/src/srcset) zeigen auf existierende Dateien,
//    Anker (#id) auf existierende ids; fehlerhafte URLs werden gemeldet
//  - alle URLs in der sitemap.xml existieren, jede Seite ohne noindex ist genau einmal gelistet
//  - app-ads.txt gültig, keine Platzhalter-Fingerprints, title/description je Seite, canonical = eigene URL
//  - Content-Security-Policy je Seite entspricht exakt der erwarteten Policy
//  - keine externen Ressourcen (Skripte, Styles, Fonts, Bilder) eingebunden, auch nicht über CSS (url(), @import)
// Aufruf: npm run check:dist   (nach npm run build)
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPlaceholders } from './placeholders.mjs';

const SITE = 'https://2eno.dev';

// Bewusst eine eigenständige Kopie der Policy aus src/layouts/BaseLayout.astro (nicht importieren):
// Wer die CSP dort lockert, muss sie hier ein zweites Mal ausdrücklich ändern.
const EXPECTED_CSP = new Map([
  ['default-src', "'self'"],
  ['img-src', "'self' data:"],
  ['style-src', "'self' 'unsafe-inline'"],
  ['script-src', "'self'"],
  ['base-uri', "'none'"],
  ['form-action', "'none'"],
]);

/** Vergleicht eine CSP mit EXPECTED_CSP; die Reihenfolge von Direktiven und Quellen ist egal. */
function cspProblems(policy) {
  const problems = [];
  const actual = new Map();
  for (const part of policy.split(';')) {
    const [rawName, ...sources] = part.trim().split(/\s+/);
    if (!rawName) continue;
    const name = rawName.toLowerCase();
    // Browser werten nur das erste Vorkommen einer Direktive aus.
    if (actual.has(name)) problems.push(`CSP-Direktive ${name} mehrfach vorhanden`);
    else actual.set(name, sources.join(' '));
  }
  const normalize = (sources) => [...new Set(sources.split(' '))].sort().join(' ');
  for (const [name, want] of EXPECTED_CSP) {
    const got = actual.get(name);
    if (got === undefined) problems.push(`CSP-Direktive ${name} fehlt, erwartet „${want}“`);
    else if (normalize(got) !== normalize(want)) problems.push(`CSP-Direktive ${name} geändert: „${got}“, erwartet „${want}“`);
  }
  for (const [name, got] of actual) {
    if (!EXPECTED_CSP.has(name)) problems.push(`CSP-Direktive ${name} unerwartet: „${got}“`);
  }
  return problems;
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

// <link>-rel-Werte, die nur verweisen und nichts laden; alles andere gilt als Ressource.
const NAV_RELS = new Set(['canonical', 'alternate', 'me', 'author', 'license', 'help', 'next', 'prev']);

/** Zeigt die URL per http(s) auf einen anderen Host? Relative Pfade und data: sind erlaubt. */
function isExternal(url) {
  if (!URL.canParse(url, SITE)) return false;
  const { protocol, origin } = new URL(url, SITE);
  return /^https?:$/.test(protocol) && origin !== SITE;
}

/** Prüft auf <meta name="robots" content="…noindex…"> (ignoriert Kommentare). */
function isNoindex(html) {
  return [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)].some(([tag]) => {
    const { name = '', content = '' } = attributes(tag);
    return name.toLowerCase() === 'robots' && /noindex/i.test(content);
  });
}

/** Berechnet die öffentliche URL aus dem relativen Dateipfad einer HTML-Datei (apps/index.html → /apps/). */
function expectedUrl(rel) {
  return SITE + '/' + rel.replace(/(^|\/)index\.html$/, '$1');
}

/** Externe Ziele von url() und @import in einem Stück CSS (Kommentare zählen nicht). */
function externalCssUrls(css) {
  const code = css.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\*[\s\S]*?\*\//g, (_, str) => str ?? ' ');
  const re = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s"'();]+))|@import\s*(?:"([^"]*)"|'([^']*)')/gi;
  return [...code.matchAll(re)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? m[5]).filter(isExternal);
}

/** Attribute eines Start-Tags (beliebige Anführungszeichen), häufige Entities dekodiert. */
function attributes(tag) {
  const entities = { '&quot;': '"', '&#34;': '"', '&#x22;': '"', '&apos;': "'", '&#39;': "'", '&#x27;': "'", '&amp;': '&' };
  const out = {};
  for (const [, name, dq, sq, bare] of tag.matchAll(/\s([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    out[name.toLowerCase()] = (dq ?? sq ?? bare ?? '').replace(/&(?:quot|apos|amp|#34|#39|#x22|#x27);/g, (e) => entities[e]);
  }
  return out;
}

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

/**
 * Runs all checks against a dist directory (only reads the file system).
 * @param {{dist: string, projectsDir?: string, strict?: boolean}} opts
 * @returns {Promise<{errors: string[], warnings: string[], htmlCount: number}>}
 */
export async function checkDist({ dist, projectsDir, strict = false }) {
  const DIST = dist;
  const errors = [];
  const warnings = [];

  // Projekt-Landingpages aus anderen Repos (z. B. url: /<reponame>/) liegen nicht in dist/,
  // existieren aber live unter 2eno.dev/<reponame>/ → nicht als tote Links melden.
  const externalProjectPaths = new Set();
  for (const f of projectsDir ? await readdir(projectsDir).catch(() => []) : []) {
    const m = (await readFile(join(projectsDir, f), 'utf8')).match(/^url:\s*['"]?(\/[^'"\s]*)/m);
    if (m) externalProjectPaths.add(m[1]);
  }

  /** Löst einen site-internen Pfad auf eine Datei in dist/ auf (Verzeichnis → index.html), sonst null. */
  async function resolveFile(pathname) {
    const target = join(DIST, decodeURIComponent(pathname));
    const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);
    if (!pathname.endsWith('/') && (await isFile(target))) return target;
    const index = join(target, 'index.html');
    return (await isFile(index)) ? index : null;
  }

  const idCache = new Map();
  /** Alle id-Attribute einer HTML-Datei (pro Datei gecacht). */
  async function idsOf(file) {
    if (!idCache.has(file)) {
      const html = await readFile(file, 'utf8');
      idCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    }
    return idCache.get(file);
  }

  /** Prüft einen internen Link (/pfad, #anker oder SITE-URL); liefert die Fehlerart oder null. */
  async function checkLink(link, fromFile) {
    try {
      const url = link.startsWith(SITE) ? new URL(link) : null;
      const local = url ? url.pathname + url.search + url.hash : link;
      const [beforeHash, fragment = ''] = local.split(/#(.*)/s);
      const pathname = beforeHash.split('?')[0];
      if (externalProjectPaths.has(pathname)) return null;
      const target = pathname ? await resolveFile(pathname) : fromFile;
      if (!target) return 'toter Link';
      const id = decodeURIComponent(fragment);
      // „#“ und „#top“ springen laut HTML-Standard immer zum Seitenanfang
      if (!id || id.toLowerCase() === 'top' || !target.endsWith('.html')) return null;
      return (await idsOf(target)).has(id) ? null : 'Anker fehlt';
    } catch (e) {
      if (e instanceof URIError || e.code === 'ERR_INVALID_URL') return 'ungültige URL';
      throw e;
    }
  }

  // 1. Pflichtdateien
  for (const f of ['CNAME', '.nojekyll', '.well-known/assetlinks.json', 'sitemap.xml', 'robots.txt', '404.html', 'app-ads.txt']) {
    if (!(await exists(join(DIST, f)))) errors.push(`Fehlt: dist/${f}`);
  }
  if ((await readFile(join(DIST, 'CNAME'), 'utf8').catch(() => '')).trim() !== '2eno.dev') {
    errors.push('CNAME enthält nicht „2eno.dev“');
  }
  try {
    const al = JSON.parse(await readFile(join(DIST, '.well-known/assetlinks.json'), 'utf8'));
    if (!Array.isArray(al)) errors.push('assetlinks.json ist kein Array');
    // Einträge existieren nur für Apps mit appLinks.enabled → Platzhalter/leer wäre live wirkungslos.
    const fpRe = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i;
    for (const s of Array.isArray(al) ? al : []) {
      const pkg = s.target?.package_name;
      const fps = s.target?.sha256_cert_fingerprints;
      if (!Array.isArray(fps) || fps.length === 0) {
        errors.push(`assetlinks.json: ${pkg}: sha256_cert_fingerprints ist leer (appLinks.enabled aktiv)`);
        continue;
      }
      for (const fp of fps) {
        if (typeof fp !== 'string' || !fpRe.test(fp)) errors.push(`assetlinks.json: ${pkg}: Platzhalter/ungültiger Fingerprint „${fp}“`);
      }
    }
  } catch (e) {
    errors.push(`assetlinks.json ungültig: ${e.message}`);
  }

  // 1b. app-ads.txt: nicht leer, jede Nicht-Kommentarzeile „domain, id, DIRECT|RESELLER[, tag-id]“
  {
    const txt = await readFile(join(DIST, 'app-ads.txt'), 'utf8').catch(() => null);
    if (txt !== null) {
      if (!txt.trim()) errors.push('app-ads.txt ist leer');
      const lineRe = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}\s*,\s*[^\s,#\[\]]+\s*,\s*(DIRECT|RESELLER)\s*(,\s*[^\s,#]+\s*)?$/i;
      txt.split(/\r?\n/).forEach((raw, i) => {
        const line = raw.replace(/#.*/, '').trim();
        // Variablen wie CONTACT=… / SUBDOMAIN=… sind laut IAB erlaubt
        if (line && !/^[A-Z]+=\S+/i.test(line) && !lineRe.test(line)) errors.push(`app-ads.txt Zeile ${i + 1}: ungültig „${raw.trim()}“`);
      });
    }
  }

  // 2. Interne Links in allen HTML-Dateien
  const allFiles = await walk(DIST);
  const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
  const attrRe = /\s(href|src|srcset|content)="([^"]+)"/g;
  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    for (const [, attr, raw] of html.matchAll(attrRe)) {
      const values = attr === 'srcset' ? raw.split(',').map((s) => s.trim().split(/\s+/)[0]) : [raw];
      for (const v of values) {
        if (attr === 'content' && !v.startsWith(SITE)) continue; // nur og:image/og:url etc.
        const internal = v.startsWith(SITE) || v.startsWith('#') || (v.startsWith('/') && !v.startsWith('//'));
        if (!internal) {
          // externe Ressourcen (nicht Links) sind verboten
          if (/^(https?:)?\/\//.test(v) && attr !== 'href') {
            errors.push(`${relative(DIST, file)}: externe Ressource ${v}`);
          }
          continue;
        }
        const problem = await checkLink(v, file);
        if (problem) errors.push(`${relative(DIST, file)}: ${problem} ${v}`);
      }
    }
    // Externe Ressourcen über <link href>: jedes rel außer rein navigierenden
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
      const { rel = '', href = '' } = attributes(tag);
      const rels = rel.toLowerCase().split(/\s+/).filter(Boolean);
      const navigational = rels.length > 0 && rels.every((r) => NAV_RELS.has(r));
      if (!navigational && isExternal(href)) errors.push(`${relative(DIST, file)}: externe <link>-Ressource: ${tag}`);
    }
    // Externe url()/@import in <style>-Blöcken und style-Attributen
    const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]);
    for (const [tag] of html.matchAll(/<[a-z](?:"[^"]*"|'[^']*'|[^'">])*>/gi)) css.push(attributes(tag).style ?? '');
    for (const url of css.flatMap(externalCssUrls)) errors.push(`${relative(DIST, file)}: externe Ressource in CSS: ${url}`);
  }

  // 2b. Externe url()/@import in CSS-Dateien
  for (const file of allFiles.filter((f) => f.endsWith('.css'))) {
    for (const url of externalCssUrls(await readFile(file, 'utf8'))) errors.push(`${relative(DIST, file)}: externe Ressource in CSS: ${url}`);
  }

  // 3. CSP und Sprachen: CSP-Meta entspricht EXPECTED_CSP, <html lang> passt zum Pfad, jede Seite hat ihr Gegenstück in der anderen Sprache
  for (const file of htmlFiles) {
    const rel = relative(DIST, file);
    const html = await readFile(file, 'utf8');
    const policies = [...html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/g)];
    if (!policies.length) errors.push(`${rel}: CSP-Meta fehlt`);
    for (const [, policy] of policies) errors.push(...cspProblems(policy).map((p) => `${rel}: ${p}`));
    if (rel === '404.html') continue;
    const lang = html.match(/<html lang="([a-z]+)"/)?.[1];
    const expected = rel.startsWith('de/') ? 'de' : 'en';
    if (lang !== expected) errors.push(`${rel}: <html lang="${lang}">, erwartet "${expected}"`);
    if (!isNoindex(html)) {
      for (const want of ['en', 'de']) {
        if (!html.includes(`hreflang="${want}"`)) errors.push(`${rel}: hreflang="${want}" fehlt`);
      }
    }
  }

  // 3b. Metadaten: genau ein <title>, genau eine meta description, canonical = exakte eigene URL
  for (const file of htmlFiles) {
    const rel = relative(DIST, file);
    const html = await readFile(file, 'utf8');
    const titles = [...html.matchAll(/<title>([^<]*)<\/title>/g)];
    if (titles.length !== 1 || !titles[0][1].trim()) errors.push(`${rel}: erwartet genau einen nicht leeren <title>, gefunden ${titles.length}`);
    const descs = [...html.matchAll(/<meta\b[^>]*\bname="description"[^>]*>/g)];
    if (descs.length !== 1 || !/\bcontent="[^"]+"/.test(descs[0][0])) errors.push(`${rel}: erwartet genau eine nicht leere meta description, gefunden ${descs.length}`);
    if (rel === '404.html' || isNoindex(html)) continue; // noindex → kein canonical erforderlich
    const canon = [...html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*>/g)];
    const href = canon[0]?.[0].match(/\bhref="([^"]*)"/)?.[1];
    const expectedCanonical = expectedUrl(rel);
    const actualCanonical = href || 'keiner';
    if (canon.length !== 1 || href !== expectedCanonical) {
      errors.push(`${rel}: canonical fehlt/mehrfach oder falsch (erwartet ${expectedCanonical}, gefunden ${actualCanonical})`);
    }
  }

  // 4. Sitemap: URLs existieren UND jede indexierbare Seite ist genau einmal gelistet
  const sitemap = await readFile(join(DIST, 'sitemap.xml'), 'utf8').catch(() => '');
  const sitemapLocs = [];
  for (const [, loc] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (!loc.startsWith(SITE + '/')) errors.push(`sitemap: fremde URL ${loc}`);
    else {
      sitemapLocs.push(loc);
      const problem = await checkLink(loc);
      if (problem) errors.push(`sitemap: ${problem === 'toter Link' ? 'Seite fehlt' : problem} ${loc}`);
    }
  }
  // Reverse check: jede indexierbare Seite muss genau einmal in der sitemap.xml gelistet sein.
  for (const file of htmlFiles) {
    const rel = relative(DIST, file);
    if (rel === '404.html') continue;
    const html = await readFile(file, 'utf8');
    if (isNoindex(html)) continue;
    const url = expectedUrl(rel);
    const count = sitemapLocs.filter((loc) => loc === url).length;
    if (count !== 1) errors.push(`sitemap: Seite ${count ? 'mehrfach gelistet' : 'fehlt'}: ${url} (in ${rel})`);
  }

  // 5. Unfilled [PLACEHOLDER] values (imprint/privacy) → warning; error with --strict / CHECK_STRICT_PLACEHOLDERS=1
  const placeholderPages = [];
  for (const file of htmlFiles) {
    const found = findPlaceholders(await readFile(file, 'utf8'));
    if (found.length) placeholderPages.push(`${relative(DIST, file)}: ${found.join(', ')}`);
  }
  if (placeholderPages.length) {
    const msg = `${placeholderPages.length} Seite(n) enthalten unausgefüllte Platzhalter (src/site.config.ts, src/content/apps/):\n` + placeholderPages.map((e) => `  - ${e}`).join('\n');
    if (strict) errors.push(msg);
    else warnings.push(`⚠ WARNUNG: ${msg}\n  (Mit CHECK_STRICT_PLACEHOLDERS=1 oder --strict wird das zum Fehler.)`);
  }

  return { errors, warnings, htmlCount: htmlFiles.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const strict = process.argv.includes('--strict') || process.env.CHECK_STRICT_PLACEHOLDERS === '1';
  const { errors, warnings, htmlCount } = await checkDist({
    dist: new URL('../dist/', import.meta.url).pathname,
    projectsDir: new URL('../src/content/projects/', import.meta.url).pathname,
    strict,
  });
  for (const w of warnings) console.warn(w);
  if (errors.length) {
    console.error(`✗ ${errors.length} Problem(e) gefunden:\n` + errors.map((e) => `  - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log(`✓ dist/ geprüft: ${htmlCount} HTML-Seiten, Pflichtdateien vorhanden, keine toten internen Links.`);
}
