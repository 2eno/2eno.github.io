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
