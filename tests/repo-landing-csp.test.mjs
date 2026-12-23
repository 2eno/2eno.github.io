import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const html = readFileSync(join(root, 'templates/repo-landing/docs/index.html'), 'utf8');
const body = html.replace(/<!--[\s\S]*?-->/g, '');

const expectedCsp = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'none'";

describe('repo-landing CSP', () => {
  it('has a CSP meta tag matching the main-site policy', () => {
    const tag = body.match(
      /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*\/?>/i,
    );
    expect(tag, 'CSP meta tag must be present').toBeTruthy();
    expect(tag[1]).toBe(expectedCsp);
  });

  it('does not reference external scripts, stylesheets or embedded images', () => {
    // Match src/href attributes on <script>, <link> (stylesheets), and <img> tags.
    // Only flag values that are absolute (protocol-relative or http(s)://) —
    // relative and root-relative paths are fine.
    const relevantTags = body.matchAll(/<(script|link|img)\b([^>]*)\/?>/gi);
    const violations = [];

    for (const m of relevantTags) {
      const tag = m[1].toLowerCase();
      const attrs = m[2];
      let url = '';

      if (tag === 'script') {
        const src = attrs.match(/\bsrc="([^"]*)"/i);
        if (src) url = src[1];
      } else if (tag === 'link') {
        const rel = attrs.match(/\brel="stylesheet"\b/i);
        if (rel) {
          const href = attrs.match(/\bhref="([^"]*)"/i);
          if (href) url = href[1];
        }
      } else if (tag === 'img') {
        const src = attrs.match(/\bsrc="([^"]*)"/i);
        if (src) url = src[1];
      }

      // Only flag absolute URLs (protocol-relative or http(s)://)
      if (url.startsWith('//') || /^https?:\/\//i.test(url)) {
        violations.push(url);
      }
    }

    expect(violations, `external resources found: ${violations.join(', ')}`).toHaveLength(0);
  });
});
