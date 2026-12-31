import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { collections } from '../src/content.config';

// The real app schema; image() is only available inside a content build.
const schema = (collections.apps.schema as unknown as (ctx: { image: () => z.ZodString }) => z.ZodType)({
  image: () => z.string(),
});

const entry = { type: 'Token', purpose: 'Sign-in', storage: 'On the device' };
const service = { name: 'API', provider: 'Example', purpose: 'Sync', privacyPolicyUrl: 'https://example.com/privacy' };

const projectSchema = (collections.projects.schema as unknown as (ctx: { image: () => z.ZodString }) => z.ZodType)({
  image: () => z.string(),
});

const app = {
  name: 'My App',
  packageName: 'dev.eno2.myapp',
  tagline: 'Tagline',
  description: 'Description',
  about: { en: [], de: [] },
  icon: 'icon.png',
};
const declaration = { lastUpdated: '2026-01-01', collectsPersonalData: false };

const parse = (privacy: Record<string, unknown>, fields: Record<string, unknown> = {}) =>
  schema.safeParse({ ...app, privacy: { ...declaration, ...privacy }, ...fields });

// What YAML makes of `{ en: Locally, encrypted with a key, de: Lokal }`.
const truncated = { en: 'Locally', 'encrypted with a key': null, de: 'Lokal' };

describe('app privacy declaration', () => {
  it.each([
    ['ads without a third-party service', { containsAds: true }, 'privacy.thirdPartyServices'],
    ['personal data without a data entry', { collectsPersonalData: true }, 'privacy.dataCollected'],
    ['developer receiving data without a data entry', { developerReceivesData: true }, 'privacy.dataCollected'],
    [
      'shared data without a third-party service',
      { dataCollected: [entry, { ...entry, sharedWithThirdParties: true }] },
      'privacy.dataCollected.1.sharedWithThirdParties',
    ],
  ])('rejects %s', (_, privacy, path) => {
    const paths = parse(privacy).error?.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual([path]);
  });

  it('accepts a consistent declaration', () => {
    const result = parse({
      containsAds: true,
      collectsPersonalData: true,
      developerReceivesData: true,
      dataCollected: [{ ...entry, sharedWithThirdParties: true }],
      thirdPartyServices: [service],
    });
    expect(result.error).toBeUndefined();
  });
});

describe('unknown keys', () => {
  it.each([
    ['at top level', {}, { playstoreUrl: 'https://example.com' }],
    ['in privacy', { containAds: true }, {}],
    ['in a dataCollected entry', { dataCollected: [{ ...entry, optinal: true }] }, {}],
    ['in an { en, de } text', { dataCollected: [{ ...entry, storage: truncated }] }, {}],
    ['in a permission', { permissions: [{ name: 'INTERNET', reason: 'Sync', raison: null }] }, {}],
    ['in a third-party service', { thirdPartyServices: [{ ...service, retension: 'None' }] }, {}],
    ['in a legal text', { legalBasis: { en: 'Consent', de: 'Einwilligung', 'Art. 6': null } }, {}],
    ['in about', {}, { about: { en: [], de: [], fr: [] } }],
    ['in a feature', {}, { features: [{ title: 'Title', description: 'Description', icon: 'x' }] }],
    ['in a screenshot', {}, { screenshots: [{ src: 'a.png', alt: 'Start', caption: 'x' }] }],
    ['in a screenshot alt text', {}, { screenshots: [{ src: 'a.png', alt: truncated }] }],
    ['in appLinks', {}, { appLinks: { enable: true } }],
  ])('rejects one %s', (_, privacy, fields) => {
    expect(parse(privacy, fields).success).toBe(false);
  });

  const project = { name: 'Project', description: 'Description', url: '/project/', category: 'Web' };

  it.each([
    ['at top level', { licence: 'MIT' }],
    ['in an { en, de } text', { description: truncated }],
  ])('rejects one in a project %s', (_, fields) => {
    expect(projectSchema.safeParse({ ...project, ...fields }).success).toBe(false);
  });

  it('accepts the entries without them', () => {
    expect(parse({}).error).toBeUndefined();
    expect(projectSchema.safeParse(project).error).toBeUndefined();
  });
});
