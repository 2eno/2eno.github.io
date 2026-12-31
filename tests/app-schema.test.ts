import { describe, expect, it } from 'vitest';
import { z } from 'astro/zod';
import { collections } from '../src/content.config';

// The real app schema; image() is only available inside a content build.
const schema = (collections.apps.schema as unknown as (ctx: { image: () => z.ZodString }) => z.ZodType)({
  image: () => z.string(),
});

const entry = { type: 'Token', purpose: 'Sign-in', storage: 'On the device' };
const service = { name: 'API', provider: 'Example', purpose: 'Sync', privacyPolicyUrl: 'https://example.com/privacy' };

const parse = (privacy: Record<string, unknown>) =>
  schema.safeParse({
    name: 'My App',
    packageName: 'dev.eno2.myapp',
    tagline: 'Tagline',
    description: 'Description',
    about: { en: [], de: [] },
    icon: 'icon.png',
    privacy: { lastUpdated: '2026-01-01', collectsPersonalData: false, ...privacy },
  });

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

describe('app privacy texts', () => {
  const paths = (privacy: Record<string, unknown>) =>
    parse(privacy).error?.issues.map((i) => i.path.join('.'));

  const permission = { name: 'Internet', reason: 'Sync' };
  // Each builder returns a privacy block that is valid apart from the given value.
  const localized: [string, (v: unknown) => Record<string, unknown>][] = [
    ['dataCollected.0.type', (v) => ({ dataCollected: [{ ...entry, type: v }] })],
    ['dataCollected.0.purpose', (v) => ({ dataCollected: [{ ...entry, purpose: v }] })],
    ['dataCollected.0.storage', (v) => ({ dataCollected: [{ ...entry, storage: v }] })],
    ['permissions.0.reason', (v) => ({ permissions: [{ ...permission, reason: v }] })],
    ['thirdPartyServices.0.provider', (v) => ({ thirdPartyServices: [{ ...service, provider: v }] })],
    ['thirdPartyServices.0.purpose', (v) => ({ thirdPartyServices: [{ ...service, purpose: v }] })],
    ['transportNote', (v) => ({ transportNote: v })],
    ['dataDeletion', (v) => ({ dataDeletion: v })],
    ['notes', (v) => ({ notes: v })],
  ];
  const names: typeof localized = [
    ['permissions.0.name', (v) => ({ permissions: [{ ...permission, name: v }] })],
    ['thirdPartyServices.0.name', (v) => ({ thirdPartyServices: [{ ...service, name: v }] })],
  ];

  describe.each(localized)('%s', (field, build) => {
    it.each(['', '  ', { en: 'Text', de: '' }])('rejects %j', (value) => {
      expect(paths(build(value))).toEqual([`privacy.${field}`]);
    });

    it('accepts text', () => {
      expect(parse(build({ en: 'Text', de: 'Text' })).error).toBeUndefined();
    });
  });

  describe.each(names)('%s', (field, build) => {
    it.each(['', '  '])('rejects %j', (value) => {
      expect(paths(build(value))).toEqual([`privacy.${field}`]);
    });
  });

  it.each([null, 2026, true, 'not-a-date', '2026-02-30', '', new Date('invalid')])(
    'rejects %s as lastUpdated',
    (lastUpdated) => {
      expect(paths({ lastUpdated })).toEqual(['privacy.lastUpdated']);
    },
  );

  it.each([new Date('2026-01-01'), '2026-01-01'])('accepts %s as lastUpdated', (lastUpdated) => {
    const result = parse({ lastUpdated });
    expect(result.error).toBeUndefined();
    expect((result.data as { privacy: { lastUpdated: Date } }).privacy.lastUpdated).toEqual(
      new Date('2026-01-01'),
    );
  });
});
