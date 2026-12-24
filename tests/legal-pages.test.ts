import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findPlaceholders } from '../scripts/placeholders.mjs';
import { isPlaceholder } from '../src/lib/legal';

const state = vi.hoisted(() => ({ apps: [] as unknown[] }));
vi.mock('astro:content', () => ({
  defineCollection: (config: unknown) => config,
  getCollection: async () => state.apps,
}));

const langs = ['en', 'de'] as const;
const text = (name: string) => ({ en: `${name} (en)`, de: `${name} (de)` });

const service = {
  name: 'Example API',
  provider: 'Example, Inc.',
  purpose: text('service purpose'),
  privacyPolicyUrl: 'https://example.com/privacy',
};
const privacy = {
  lastUpdated: '2026-01-01',
  collectsPersonalData: true,
  dataCollected: [{ type: 'Data', purpose: 'Purpose', storage: 'Storage' }],
  thirdPartyServices: [service],
};
const filledPrivacy = {
  ...privacy,
  legalBasis: text('app legal basis'),
  thirdPartyServices: [
    {
      ...service,
      legalBasis: text('service legal basis'),
      thirdCountryTransfer: text('service transfer'),
      retention: text('service retention'),
    },
  ],
};

/** Own placeholders, so the tests keep passing once the owner fills in src/site.config.ts. */
const placeholders = {
  contact: {
    name: '[Name]',
    street: '[Street]',
    city: '[City]',
    email: '[Email]',
    phone: '[Phone – optional]',
  },
  legal: {
    privacyLastUpdated: '[Date]',
    supervisoryAuthority: { en: '[Authority en]', de: '[Authority de]' },
    githubCertification: { en: '[GitHub en]', de: '[GitHub de]' },
    cloudflareCertification: { en: '[Cloudflare en]', de: '[Cloudflare de]' },
    imprintExtra: { en: '[Imprint extra en]', de: '[Imprint extra de]' },
  },
};
const unfilled = (site: any) => ({
  ...site,
  cloudflareProxy: true,
  legalReviewed: false,
  contact: { ...site.contact, ...placeholders.contact },
  legal: { ...site.legal, ...placeholders.legal },
});

/** Replaces every [placeholder] in the config, so fields added later are covered too. */
function fill(value: unknown): unknown {
  if (typeof value === 'string') return isPlaceholder(value) ? `Filled ${value.slice(1, -1)}` : value;
  if (Array.isArray(value)) return value.map(fill);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v)]));
  }
  return value;
}

async function render(lang: 'en' | 'de', appPrivacy: object, overrides: (site: any) => object) {
  vi.resetModules();
  const { site } = await vi.importActual<typeof import('../src/site.config')>('../src/site.config');
  vi.doMock('../src/site.config', () => ({ site: overrides(site) }));
  // Parse through the real schema: fields missing there would be dropped in the build, too.
  const { collections } = await import('../src/content.config');
  const { z } = await import('astro/zod');
  const schema = (collections.apps as any).schema({ image: () => z.string() });
  const app = {
    id: 'example',
    data: schema.parse({
      name: 'Example',
      packageName: 'dev.eno2.example',
      tagline: 'Tagline',
      description: 'Description',
      about: { en: [], de: [] },
      icon: 'icon.png',
      privacy: appPrivacy,
    }),
  };
  state.apps = [app];

  const container = await AstroContainer.create();
  const page = async (view: any, props: object) => container.renderToString(view, { props: { lang, ...props } });
  return {
    imprint: await page((await import('../src/views/Imprint.astro')).default, {}),
    sitePrivacy: await page((await import('../src/views/SitePrivacy.astro')).default, {}),
    appPrivacy: await page((await import('../src/views/AppPrivacy.astro')).default, { app }),
  };
}

const complete = (site: any) => {
  const filled = fill(unfilled(site)) as any;
  return { ...filled, legalReviewed: true, legal: { ...filled.legal, privacyLastUpdated: '2026-01-31' } };
};

afterEach(() => vi.doUnmock('../src/site.config'));

describe.each(langs)('legal pages (%s)', (lang) => {
  it('contain no placeholders once everything is filled in and reviewed', async () => {
    const pages = await render(lang, filledPrivacy, complete);
    for (const [name, html] of Object.entries(pages)) {
      expect(findPlaceholders(html), name).toEqual([]);
      expect(html, name).not.toContain('class="notice"');
      expect(html.includes('translation-note'), name).toBe(lang === 'en');
    }
    expect(pages.sitePrivacy).toContain(lang === 'en' ? '31 January 2026' : '31. Januar 2026');
    expect(pages.sitePrivacy).toContain(`Filled Cloudflare ${lang}`);
    for (const value of ['app legal basis', 'service legal basis', 'service transfer', 'service retention']) {
      expect(pages.appPrivacy).toContain(`${value} (${lang})`);
    }
  });

  it('report every missing value while nothing is filled in', async () => {
    const pages = await render(lang, privacy, unfilled);
    const { contact, legal } = placeholders;
    const expected = {
      imprint: [contact.name, contact.street, contact.city, contact.email, legal.imprintExtra[lang]],
      sitePrivacy: [
        contact.name,
        legal.privacyLastUpdated,
        legal.githubCertification[lang],
        legal.cloudflareCertification[lang],
        legal.supervisoryAuthority[lang],
      ],
      appPrivacy: [
        contact.name,
        legal.supervisoryAuthority[lang],
        ...(lang === 'en'
          ? ['[Review legal bases and adjust if necessary]', '[Add legal basis]', '[Add any third-country transfer, e.g. USA]', '[Add retention period]']
          : ['[Rechtsgrundlagen prüfen und ggf. anpassen]', '[Rechtsgrundlage ergänzen]', '[Ggf. Drittlandübermittlung ergänzen, z. B. USA]', '[Speicherdauer ergänzen]']),
      ],
    };
    for (const name of ['imprint', 'sitePrivacy', 'appPrivacy'] as const) {
      expect(findPlaceholders(pages[name]), name).toEqual(expect.arrayContaining(expected[name]));
      expect(pages[name], name).toContain('class="notice"');
      expect(pages[name].includes('translation-note'), name).toBe(lang === 'en');
    }
  });

  it('omits the extra imprint paragraph when it is set to an empty string', async () => {
    const { imprint } = await render(lang, privacy, (site) => {
      const filled = complete(site);
      return { ...filled, legal: { ...filled.legal, imprintExtra: { en: '', de: '' } } };
    });
    expect(imprint).not.toContain('<p class="muted"></p>');
    expect(imprint).not.toContain('Imprint extra');
  });
});

it.each(['', '  ', { en: 'Filled', de: '' }])('rejects empty legal details of an app (%j)', async (empty) => {
  await expect(render('en', { ...filledPrivacy, legalBasis: empty }, unfilled)).rejects.toThrow();
  for (const field of ['legalBasis', 'thirdCountryTransfer', 'retention']) {
    const services = [{ ...service, [field]: empty }];
    await expect(render('en', { ...privacy, thirdPartyServices: services }, unfilled), field).rejects.toThrow();
  }
});
