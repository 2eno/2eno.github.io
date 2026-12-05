# 2eno.github.io

Persönliche Website 2eno.dev und App-Landingpages: Astro, statisch gebaut, gehostet auf GitHub Pages.
Zweisprachig: Englisch ist Standard (ohne Präfix), Deutsch unter `/de/`. Siehe `PRODUCT.md` und `README.md`.

## Befehle
- `npm ci` – Abhängigkeiten installieren (Node laut `.nvmrc`, >= 22.23.4)
- `npm run build` – `astro check` + statischer Build nach `dist/` (geprüft: grün, ca. 11 s)
- `npm run check:dist` – prüft `dist/` (Pflichtdateien, interne Links, Sitemap, keine externen Ressourcen)
- `npm run dev` – Dev-Server auf http://localhost:4321
- Vor jedem PR: `npm run build && npm run check:dist` (CI `deploy.yml` macht dasselbe)

## Struktur
- `src/site.config.ts` – Name, Links, Kontaktdaten, `cloudflareProxy`
- `src/content/apps/`, `src/content/projects/` – eine Markdown-Datei je App/Projekt (`_`-Präfix = Vorlage, ignoriert)
- `src/content.config.ts` – Schema der Inhalte
- `src/i18n/` – Sprachen und feste UI-Texte (`ui.ts`, en/de)
- `src/views/` – Seiteninhalte, einmal für beide Sprachen; `src/pages/` – dünne Routen (`de/` für Deutsch)
- `src/components/`, `src/layouts/`, `src/lib/`, `src/styles/` – UI-Bausteine
- `src/assets/` – Bilder, werden beim Build optimiert; `public/` – wird 1:1 kopiert (CNAME, Favicons, OG-Bild)
- `scripts/` – `check-dist.mjs`, Bildgenerator; `templates/repo-landing/` – Vorlage für Repo-Landingpages
- `.github/workflows/deploy.yml` – Build, Prüfung, Deployment

## Harte Regeln
- Keine Tracker, keine Cookies, keine externen Ressourcen: keine CDNs, keine externen Fonts, keine eingebetteten Fremdskripte (Schrift Inter kommt über `@fontsource-variable/inter`). `check:dist` muss grün bleiben.
- Jeder sichtbare Text in beiden Sprachen (EN und DE); fehlende Schlüssel in `ui.ts` brechen den Build.
- `packageName` einer App muss `dev.eno2.<appname>` sein; `privacy`-Block muss wahrheitsgemäß sein.
- Rechtstexte (Impressum, Datenschutz), `[PLATZHALTER]` in `site.config.ts`, `public/CNAME`, `assetlinks.json`-Fingerprints nicht ohne Auftrag ändern.
- `.github/workflows/` nicht ändern; `include-hidden-files: true` beim Pages-Upload muss bleiben (`.well-known`).
- `node_modules/`, `dist/`, `.astro/` nie committen. Keine Secrets.
- Nie auf `main` pushen; Änderungen per PR.

Themenregeln: `.claude/rules/`.
