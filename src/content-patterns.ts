/** Muster aus dem Content-Schema; eigene Datei, damit sie ohne `astro:content` testbar sind. */

/** SHA-256-Zertifikats-Fingerprint „AB:CD:…“ (32 Byte) oder Platzhalter in [eckigen Klammern]. */
export const FINGERPRINT_RE = /^(([0-9A-F]{2}:){31}[0-9A-F]{2}|\[.+\])$/;

/** Android-Paketname nach Schema dev.eno2.<appname> */
export const PACKAGE_NAME_RE = /^dev\.eno2\.[a-z][a-z0-9_]*$/;

/** Sichere Project-URL: https://… oder /site-relativ (kein javascript:, //host, leer) */
export const PROJECT_URL_RE = /^(https:\/\/\S+|\/[^/].*|\/)$/;
