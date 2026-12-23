import { describe, expect, it } from 'vitest';
import { createNumbering, overviewSentence } from '../src/lib/app-privacy';
import source from '../src/views/AppPrivacy.astro?raw';

const none = { collectsPersonalData: false, dataCollected: [], thirdPartyServices: [] };
const entry = {};

describe('overviewSentence', () => {
  it('claims no processing only without data entries and third-party services', () => {
    expect(overviewSentence(none, 'en')).toBe('It does not process any personal data.');
    expect(overviewSentence(none, 'de')).toBe('Sie verarbeitet keine personenbezogenen Daten.');
  });

  it.each([
    ['data entries', { ...none, dataCollected: [entry] }],
    ['third-party services', { ...none, thirdPartyServices: [entry] }],
    ['both', { ...none, dataCollected: [entry], thirdPartyServices: [entry] }],
  ])('points to the sections below with %s', (_, privacy) => {
    expect(overviewSentence(privacy, 'en')).toBe(
      'I do not collect any personal data. The sections below describe which data is processed and which third-party services are involved.',
    );
    expect(overviewSentence(privacy, 'de')).toBe(
      'Ich erhebe keine personenbezogenen Daten. Welche Daten verarbeitet werden und welche Drittanbieter beteiligt sind, steht in den folgenden Abschnitten.',
    );
  });

  it('keeps the on-device wording when the app collects personal data', () => {
    const privacy = { ...none, collectsPersonalData: true, dataCollected: [entry] };
    expect(overviewSentence(privacy, 'en')).toBe(
      'The app processes the data listed below only on your device, or transmits it only to destinations you choose yourself.',
    );
    expect(overviewSentence(privacy, 'de')).toBe(
      'Die App verarbeitet die unten aufgeführten Daten ausschließlich auf deinem Gerät bzw. überträgt sie nur an die Ziele, die du selbst festlegst.',
    );
  });
});

describe('section numbering', () => {
  it('counts consecutively and starts over for each page', () => {
    const num = createNumbering();
    expect([num(), num(), num()]).toEqual(['1.', '2.', '3.']);
    expect(createNumbering()()).toBe('1.');
  });

  // Conditional sections only call num() when rendered, so no gaps can occur
  // as long as every h2 takes its number from the counter.
  it('numbers every h2 of the app privacy page with the counter', () => {
    const headings = source.match(/<h2[^>]*>.*?<\/h2>/gs) ?? [];
    expect(headings.length).toBeGreaterThan(0);
    expect(headings.filter((h) => !h.startsWith('<h2>{num()} '))).toEqual([]);
  });
});
