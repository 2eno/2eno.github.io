import { z } from 'astro/zod';
import { describe, expect, it, vi } from 'vitest';
import { collections } from '../src/content.config';

vi.mock('astro:content', () => ({ defineCollection: (config: unknown) => config }));

const schemaOf = (collection: unknown) => (collection as any).schema({ image: () => z.string() });
const apps = schemaOf(collections.apps);
const projects = schemaOf(collections.projects);

const app = (fields: object, privacy: object = {}) => ({
  name: 'Example',
  packageName: 'dev.eno2.example',
  tagline: 'Tagline',
  description: 'Description',
  about: { en: [], de: [] },
  icon: 'icon.png',
  privacy: { lastUpdated: '2026-01-01', collectsPersonalData: false, ...privacy },
  ...fields,
});
const project = (fields: object) => ({
  name: 'Example',
  description: 'Description',
  url: '/example/',
  category: 'Web',
  ...fields,
});
const service = (privacyPolicyUrl: string) => ({
  thirdPartyServices: [{ name: 'API', provider: 'Example', purpose: 'Purpose', privacyPolicyUrl }],
});

const fields: [string, (url: string) => z.ZodSafeParseResult<unknown>][] = [
  ['apps.playStoreUrl', (url) => apps.safeParse(app({ playStoreUrl: url }))],
  ['apps.downloadUrl', (url) => apps.safeParse(app({ downloadUrl: url }))],
  ['apps.repo', (url) => apps.safeParse(app({ repo: url }))],
  ['apps.privacy.thirdPartyServices[].privacyPolicyUrl', (url) => apps.safeParse(app({}, service(url)))],
  ['projects.repo', (url) => projects.safeParse(project({ repo: url }))],
];

describe.each(fields)('%s', (field, parse) => {
  it.each(['https://example.com', 'https://example.com/a?b=c#d'])('accepts %s', (url) => {
    expect(parse(url).success).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'http://example.com',
    'data:text/html,x',
    'https:example.com',
    'https://exa mple.com',
    'https://',
    '//example.com',
    '/repo/',
    '',
  ])('rejects %j with a clear message', (url) => {
    const result = parse(url);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      expect.stringContaining('https://'),
    ]);
  });
});
