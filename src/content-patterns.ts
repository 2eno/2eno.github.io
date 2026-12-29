/** Muster aus dem Content-Schema; eigene Datei, damit sie ohne `astro:content` testbar sind. */

/** SHA-256-Zertifikats-Fingerprint „AB:CD:…“ (32 Byte) oder Platzhalter in [eckigen Klammern]. */
export const FINGERPRINT_RE = /^(([0-9A-F]{2}:){31}[0-9A-F]{2}|\[.+\])$/;

/** Android-Paketname nach Schema dev.eno2.<appname> */
export const PACKAGE_NAME_RE = /^dev\.eno2\.[a-z][a-z0-9_]*$/;

/** Sichere Project-URL: https://… oder /site-relativ (kein javascript:, //host, \host, leer) */
export const PROJECT_URL_RE = /^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*|[\/])$/;

/** Nur https://… (für externe Links: kein javascript:, http:, //host oder relativer Pfad) */
export const HTTPS_URL_RE = /^https:\/\/[^\s\\]+$/;

/** Prüft, ob ein Wert (String oder { en, de }) mindestens ein sichtbares Zeichen enthält. */
export function isNonBlankText(
  v: string | { en: string; de: string },
): boolean {
  return (
    typeof v === 'string'
      ? v.trim().length > 0
      : v.en.trim().length > 0 && v.de.trim().length > 0
  );
}
