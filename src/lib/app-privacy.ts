/** Wording and numbering logic of the app privacy pages (src/views/AppPrivacy.astro). */
import type { Lang } from '../i18n';

interface ShownData {
  collectsPersonalData: boolean;
  dataCollected: readonly unknown[];
  thirdPartyServices: readonly unknown[];
}

/**
 * Last sentence of the overview if the developer receives no data. "No personal
 * data is processed" is only claimed if the page lists neither data nor services.
 */
export function overviewSentence(p: ShownData, lang: Lang): string {
  const tx = (english: string, german: string) => (lang === 'en' ? english : german);
  if (p.collectsPersonalData) {
    return tx(
      'The app processes the data listed below only on your device, or transmits it only to destinations you choose yourself.',
      'Die App verarbeitet die unten aufgeführten Daten ausschließlich auf deinem Gerät bzw. überträgt sie nur an die Ziele, die du selbst festlegst.',
    );
  }
  if (p.dataCollected.length > 0 || p.thirdPartyServices.length > 0) {
    return tx(
      'I do not collect any personal data. The sections below describe which data is processed and which third-party services are involved.',
      'Ich erhebe keine personenbezogenen Daten. Welche Daten verarbeitet werden und welche Drittanbieter beteiligt sind, steht in den folgenden Abschnitten.',
    );
  }
  return tx('It does not process any personal data.', 'Sie verarbeitet keine personenbezogenen Daten.');
}

/** Returns a counter for consecutive section numbers: "1.", "2.", … */
export function createNumbering(): () => string {
  let n = 0;
  return () => `${++n}.`;
}
