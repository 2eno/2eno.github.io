/**
 * Content-Schema für Apps und Projekte.
 *
 * Neue App = neue Datei `src/content/apps/<appname>.md` (Vorlage: `_vorlage.md`).
 * Der Dateiname (ohne .md) wird zum URL-Slug: /apps/<appname>/ bzw. /de/apps/<appname>/
 *
 * Übersetzbare Felder (Typ `text` unten) sind entweder ein einfacher String
 * (gilt für beide Sprachen, z. B. „Kotlin“) oder ein Objekt `{ en: …, de: … }`.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import {
  FINGERPRINT_RE,
  HTTPS_URL_RE,
  PACKAGE_NAME_RE,
  PROJECT_URL_RE,
  isNonBlankText,
} from './content-patterns';

/** Sprachneutraler String oder { en, de } */
const text = z.union([z.string(), z.object({ en: z.string(), de: z.string() })]);
/** Wie `text`, aber nicht leer: Leere Rechtsangaben würden sonst ohne [Platzhalter] veröffentlicht. */
const nonEmpty = z.string().trim().min(1);
const legalText = z.union([nonEmpty, z.object({ en: nonEmpty, de: nonEmpty })]);
/** Text, der mindestens ein sichtbares Zeichen enthalten muss */
const nonBlankText = text.refine(isNonBlankText, 'Erwartet einen nicht-leeren Text.');
/** Nur Date (YAML ohne Anführungszeichen) oder YYYY-MM-DD. z.coerce.date() machte aus leeren Werten und Zahlen 1970. */
const isoDate = z.union([z.date(), z.iso.date().transform((s) => new Date(s))], {
  error: 'Erwartet ein Datum im Format YYYY-MM-DD.',
});
/** Absätze für längere Texte (Inline-Markdown: **fett**, `code`, [Link](url)) */
const paragraphs = z.object({ en: z.array(z.string()), de: z.array(z.string()) });

/** Externe URL, nur https. z.url() allein akzeptiert auch javascript: und http:. */
const httpsUrlError = 'Erwartet eine vollständige URL, die mit https:// beginnt.';
const httpsUrl = z.url({ error: httpsUrlError, abort: true }).regex(HTTPS_URL_RE, httpsUrlError);

/** SHA-256-Zertifikats-Fingerprint im Format „AB:CD:…“ (32 Byte) oder ein Platzhalter in [eckigen Klammern]. */
const fingerprint = z
  .string()
  .regex(
    FINGERPRINT_RE,
    'Erwartet SHA-256-Fingerprint wie „AB:CD:…“ (32 Hex-Paare, Großbuchstaben) oder einen [Platzhalter].',
  );

const apps = defineCollection({
  // Dateien mit _ am Anfang (z. B. _vorlage.md) werden ignoriert.
  loader: glob({ pattern: '[^_]*.md', base: './src/content/apps' }),
  schema: ({ image }) =>
    z.object({
      /** Anzeigename der App */
      name: z.string(),
      /** Android-Paketname (applicationId), Schema dev.eno2.<appname> */
      packageName: z
        .string()
        .regex(PACKAGE_NAME_RE, 'Paketname muss dem Schema dev.eno2.<appname> folgen.'),
      /** Ein knackiger Satz fürs Hero */
      tagline: text,
      /** Kurzbeschreibung (Hero, Karte, Meta-Description), ideal max. ~160 Zeichen */
      description: text,
      /** Ausführliche Beschreibung als Absätze */
      about: paragraphs,
      /** Link zum Play-Store-Eintrag. Weglassen, solange die App nicht im Play Store ist. */
      playStoreUrl: httpsUrl.optional(),
      /** Download außerhalb von Google Play, z. B. GitHub Releases */
      downloadUrl: httpsUrl.optional(),
      status: z.enum(['released', 'beta', 'in-development', 'coming-soon']).default('released'),
      /** Akzentfarbe der App-Seite (Hex), z. B. aus dem App-Icon */
      accent: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .default('#6366f1'),
      /** App-Icon, relativ zur Markdown-Datei (z. B. ../../assets/apps/<appname>/icon.png) */
      icon: image(),
      /** Mindestversion, z. B. „Android 8.0“ */
      minAndroid: z.string().optional(),
      license: z.string().optional(),
      /** Voraussetzungen, z. B. Root-Zugriff */
      requirements: z.array(text).default([]),
      /** Optionaler Link zum Quellcode */
      repo: httpsUrl.optional(),
      tags: z.array(text).default([]),
      /** Auf der Startseite groß hervorheben */
      featured: z.boolean().default(false),
      /** Sortierung (kleiner = weiter vorne) */
      order: z.number().default(100),
      /** Ausblenden, ohne die Datei zu löschen */
      draft: z.boolean().default(false),
      features: z.array(z.object({ title: text, description: text })).default([]),
      screenshots: z
        .array(
          z.object({
            src: image(),
            /** Pflicht: beschreibender Alt-Text (Barrierefreiheit) */
            alt: nonBlankText,
          }),
        )
        .default([]),
      /** Android App Links → erzeugt Eintrag in /.well-known/assetlinks.json */
      appLinks: z
        .object({
          enabled: z.boolean().default(false),
          sha256CertFingerprints: z.array(fingerprint).default([]),
        })
        .default({ enabled: false, sha256CertFingerprints: [] }),
      /** Datenschutzrelevante Angaben → /apps/<appname>/privacy/ */
      privacy: z.object({
        /** Stand der Datenschutzerklärung */
        lastUpdated: isoDate,
        /** Werden personenbezogene Daten verarbeitet (durch die App selbst oder eingebundene Dienste)? */
        collectsPersonalData: z.boolean(),
        /** Erhält der Entwickler (also du) irgendwelche Daten? */
        developerReceivesData: z.boolean().default(false),
        dataCollected: z
          .array(
            z.object({
              type: nonBlankText,
              purpose: nonBlankText,
              /** Wo werden die Daten verarbeitet/gespeichert */
              storage: nonBlankText,
              sharedWithThirdParties: z.boolean().default(false),
              optional: z.boolean().default(false),
            }),
          )
          .default([]),
        /** Geprüfte Rechtsgrundlagen (ganze Sätze); ersetzt den Standardtext samt [Platzhalter]. Nur bei collectsPersonalData sichtbar. */
        legalBasis: legalText.optional(),
        permissions: z.array(z.object({ name: nonEmpty, reason: nonBlankText })).default([]),
        thirdPartyServices: z
          .array(
            z.object({
              name: nonEmpty,
              provider: nonBlankText,
              purpose: nonBlankText,
              privacyPolicyUrl: httpsUrl,
              /** Rechtsgrundlage, Drittlandübermittlung (auch „keine“) und Speicherdauer; fehlende Angaben erscheinen als [Platzhalter] */
              legalBasis: legalText.optional(),
              thirdCountryTransfer: legalText.optional(),
              retention: legalText.optional(),
            }),
          )
          .default([]),
        containsAds: z.boolean().default(false),
        encryptedInTransit: z.boolean().default(true),
        /** Erläuterung zur Übertragung (überschreibt den Standardtext) */
        transportNote: nonBlankText.optional(),
        /** Wie können Nutzer:innen ihre Daten löschen? */
        dataDeletion: nonBlankText.optional(),
        /** Freitext für Besonderheiten */
        notes: nonBlankText.optional(),
      }).superRefine((p, ctx) => {
        // Combinations that would make the privacy page (src/views/AppPrivacy.astro) contradict itself.
        const reject = (path: (string | number)[], message: string) =>
          ctx.addIssue({ code: 'custom', path, message });
        if (p.containsAds && p.thirdPartyServices.length === 0) {
          reject(['thirdPartyServices'], 'containsAds is true: list the ad networks in thirdPartyServices or set containsAds to false.');
        }
        if (p.collectsPersonalData && p.dataCollected.length === 0) {
          reject(['dataCollected'], 'collectsPersonalData is true: list the data in dataCollected or set collectsPersonalData to false.');
        }
        if (p.developerReceivesData && p.dataCollected.length === 0) {
          reject(['dataCollected'], 'developerReceivesData is true: list the data in dataCollected or set developerReceivesData to false.');
        }
        p.dataCollected.forEach((d, i) => {
          if (d.sharedWithThirdParties && p.thirdPartyServices.length === 0) {
            reject(
              ['dataCollected', i, 'sharedWithThirdParties'],
              'sharedWithThirdParties is true: list the recipients in thirdPartyServices or set sharedWithThirdParties to false.',
            );
          }
        });
      }),
    }),
});

const projects = defineCollection({
  loader: glob({ pattern: '[^_]*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      name: text,
      description: text,
      /** Ziel der Karte: Landingpage (z. B. /<reponame>/) oder Repo-URL */
      url: z.string().regex(PROJECT_URL_RE, 'URL muss mit https:// beginnen oder ein site-relativer Pfad wie /repo/ sein.'),
      repo: httpsUrl.optional(),
      /** Hauptsprache, z. B. „Kotlin“ (farbiger Punkt wie auf GitHub) */
      language: z.string().optional(),
      license: z.string().optional(),
      category: z.enum(['Android', 'Modding', 'Hardware', 'Smart Home', 'CLI', 'Web']),
      /** Optionales Vorschaubild */
      image: image().optional(),
      imageAlt: nonBlankText.optional(),
      tags: z.array(text).default([]),
      /** Größere Karte auf der Startseite */
      featured: z.boolean().default(false),
      order: z.number().default(100),
      draft: z.boolean().default(false),
    }),
});

export const collections = { apps, projects };
