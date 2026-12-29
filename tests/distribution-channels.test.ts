import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it, vi } from 'vitest';
import AppActions from '../src/components/AppActions.astro';
import AppPrivacy from '../src/views/AppPrivacy.astro';

vi.mock('astro:content', () => ({ getCollection: async () => [] }));

const playStoreUrl = 'https://play.google.com/store/apps/details?id=dev.eno2.example';
const downloadUrl = 'https://github.com/2eno/example/releases';

const text = {
  en: {
    heading: 'Distribution',
    play: 'The app is distributed via Google Play.',
    github: 'The app is provided via GitHub',
  },
  de: {
    heading: 'Bezug der App',
    play: 'Die App wird über Google Play vertrieben.',
    github: 'Die App wird über GitHub bereitgestellt',
  },
};

type Channel = 'play' | 'github';
interface Case {
  name: string;
  data: { playStoreUrl?: string; downloadUrl?: string; status: string };
  buttons: Channel[];
  named: Channel[];
}

const cases: Case[] = [
  { name: 'Play only', data: { playStoreUrl, status: 'released' }, buttons: ['play'], named: ['play'] },
  { name: 'download only', data: { downloadUrl, status: 'released' }, buttons: ['github'], named: ['github'] },
  { name: 'Play and download', data: { playStoreUrl, downloadUrl, status: 'released' }, buttons: ['play', 'github'], named: ['play', 'github'] },
  { name: 'coming soon with Play URL and download', data: { playStoreUrl, downloadUrl, status: 'coming-soon' }, buttons: ['github'], named: ['github'] },
  // No button at all: the page keeps the GitHub paragraph as fallback (#52),
  // also when a Play URL is already set but not active yet.
  { name: 'coming soon with Play URL only', data: { playStoreUrl, status: 'coming-soon' }, buttons: [], named: ['github'] },
  { name: 'no channel', data: { status: 'in-development' }, buttons: [], named: ['github'] },
];

describe.each(['en', 'de'] as const)('distribution channels (%s)', (lang) => {
  it.each(cases)('$name', async ({ data, buttons, named }) => {
    const app = {
      id: 'example',
      data: {
        name: 'Example',
        packageName: 'dev.eno2.example',
        ...data,
        privacy: {
          lastUpdated: new Date('2026-01-01'),
          developerReceivesData: false,
          collectsPersonalData: false,
          containsAds: false,
          encryptedInTransit: true,
          dataCollected: [],
          permissions: [],
          thirdPartyServices: [],
        },
      },
    };
    const container = await AstroContainer.create();
    const actions = await container.renderToString(AppActions, { props: { app, lang } });
    const page = await container.renderToString(AppPrivacy, { props: { app, lang } });
    const { heading, play, github } = text[lang];
    const section = page.split(`${heading}</h2>`)[1].split('<h2')[0];

    expect(actions.includes(`href="${playStoreUrl}"`)).toBe(buttons.includes('play'));
    expect(actions.includes(`href="${downloadUrl}"`)).toBe(buttons.includes('github'));
    expect(section.includes(play)).toBe(named.includes('play'));
    expect(section.includes(github)).toBe(named.includes('github'));
    expect(section.match(/<p[ >]/g)).toHaveLength(named.length);
  });
});
