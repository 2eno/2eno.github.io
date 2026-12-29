# 2eno.dev

Persönliche Website und App-Landingpages – statisch gebaut mit [Astro](https://astro.build),
gehostet auf GitHub Pages. Keine Tracker, keine Cookies, keine externen Fonts/CDNs
(die Schrift Inter wird über `@fontsource-variable/inter` mitgebaut und selbst gehostet).

## Lokale Entwicklung

Voraussetzung: Node.js ≥ 22.23.4 (siehe `.nvmrc`).

```bash
npm install
npm run dev          # Dev-Server auf http://localhost:4321
npm test             # Unit-Tests (Vitest)
npm run build        # astro check + statischer Build nach dist/
npm run check:dist   # prüft dist/: Pflichtdateien, interne Links, Sitemap, keine externen Ressourcen, warnt vor unausgefüllten `[PLATZHALTER]`-Werten
npm run preview      # gebauten Stand lokal ansehen
```

**Platzhalter-Check:** `check:dist` listet Seiten mit unausgefüllten `[PLATZHALTER]`-Werten
(Impressum, Datenschutz) als Warnung auf, ohne den Deploy zu blockieren. Das optionale
Telefonfeld (`[… optional]`) wird ignoriert. Sobald alle
[Rechtsangaben](#rechtsangaben-ausfüllen) ausgefüllt sind und `legalReviewed: true` gesetzt ist,
den Check scharf stellen: in `.github/workflows/deploy.yml` beim Schritt „Build-Output prüfen“
`env: CHECK_STRICT_PLACEHOLDERS: '1'` setzen (oder lokal `npm run check:dist -- --strict`);
dann bricht er mit Exit-Code 1 ab. Tests der Erkennung: `npm test` (läuft auf alle `scripts/*.test.mjs`).

`npm run images` erzeugt Favicon-PNGs und das Standard-Open-Graph-Bild neu
(nur nötig, wenn du `public/favicon.svg` oder das Design änderst).

## Struktur

```
├── .github/workflows/deploy.yml   Build + Deployment auf GitHub Pages
├── public/                        wird 1:1 kopiert (CNAME, .nojekyll, app-ads.txt, Favicons, OG-Bild)
├── scripts/                       Prüfskript für dist/, Bildgenerator
├── src/
│   ├── site.config.ts             Name, Intro, Links, Kontaktdaten (Platzhalter!), cloudflareProxy
│   ├── content.config.ts          Schema für Apps und Projekte
│   ├── i18n/                      Sprachen, UI-Texte (en/de), Hilfsfunktionen
│   ├── content/
│   │   ├── apps/<appname>.md      ← eine Datei pro App
│   │   └── projects/<name>.md     ← eine Datei pro Projekt-Karte
│   ├── assets/apps/<appname>/     Icon + Screenshots (werden beim Build optimiert)
│   ├── components/ layouts/ lib/ styles/
│   ├── views/                     Seiteninhalte, einmal geschrieben, für beide Sprachen
│   └── pages/                     dünne Routen-Dateien (Englisch ohne Präfix, Deutsch unter de/)
│       ├── index.astro, apps/…, imprint.astro, privacy.astro
│       ├── de/index.astro, de/apps/…, de/impressum.astro, de/datenschutz.astro
│       ├── 404.astro              zweisprachig (GitHub Pages kennt nur eine 404-Seite)
│       ├── .well-known/assetlinks.json.ts   generiert aus den Apps
│       └── sitemap.xml.ts, robots.txt.ts
└── templates/repo-landing/        Vorlage für 2eno.dev/<reponame>/ (siehe dortige README)
```

## Neue App hinzufügen

1. Bilder ablegen unter `src/assets/apps/<appname>/`:
   - `icon.png` – quadratisch, 512×512
   - Screenshots im Hochformat (werden automatisch zu WebP verkleinert und im Handy-Rahmen gezeigt)
2. `src/content/apps/_vorlage.md` nach `src/content/apps/<appname>.md` kopieren und ausfüllen
   (Dateien mit `_` am Anfang werden ignoriert). Der Dateiname wird zur URL:
   `https://2eno.dev/apps/<appname>/` (Englisch) und `https://2eno.dev/de/apps/<appname>/`.
   - **Texte zweisprachig:** Jedes Textfeld ist entweder ein String (gilt für beide Sprachen,
     z. B. `Kotlin`) oder `{ en: …, de: … }`. Der Beschreibungstext `about` besteht aus Absätzen
     je Sprache und versteht `**fett**`, `*kursiv*`, `` `code` `` und `[Link](https://…)`.
   - `packageName` muss `dev.eno2.<appname>` sein (wird beim Build geprüft).
   - `playStoreUrl` für Google Play und/oder `downloadUrl` für GitHub Releases.
   - `accent`: Akzentfarbe der App-Seite, am besten aus dem Icon.
   - `featured: true` zeigt die App als große Karte mit dem ersten Screenshot.
   - Jeder Screenshot braucht einen `alt`-Text.
   - Den `privacy`-Block wahrheitsgemäß ausfüllen; bei Play-Apps muss er zum
     **Datensicherheit-Formular** der Play Console passen.
   - Für Android App Links `appLinks.enabled: true` und den SHA-256-Fingerprint eintragen
     (Play Console → *Testen und veröffentlichen → App-Integrität → App-Signatur*).
3. `npm run build && npm run check:dist`
4. Committen und pushen – fertig. Startseiten-Karte, App-Seite und Datenschutzerklärung in
   beiden Sprachen, Sitemap-Einträge und `assetlinks.json` entstehen automatisch.
5. Bei Play-Apps in der Play Console als Datenschutzerklärung
   `https://2eno.dev/apps/<appname>/privacy/` (Englisch) eintragen.

Feste Oberflächentexte (Buttons, Überschriften, Navigation) stehen in `src/i18n/ui.ts`;
TypeScript meldet beim Build, wenn ein Schlüssel in einer Sprache fehlt.

**Projekte** (z. B. Repos) funktionieren genauso über `src/content/projects/<name>.md`
mit `name`, `description`, `url`, `category`, optional `repo`, `language`, `license`, `image`,
`tags`, `featured`, `order`.

### Google-Play-Badge

Statt des offiziellen Badge-Bildes wird ein eigener Button verwendet. Wer das offizielle Badge
möchte: unter <https://play.google.com/intl/de/badges/> herunterladen, **lokal** ablegen
(nicht von Google-Servern einbinden) und in `src/components/AppActions.astro` einsetzen.
Dabei die Markenrichtlinien von Google beachten.

## Vor dem Livegang

- [ ] Alle `[PLATZHALTER]` ersetzen, siehe [Rechtsangaben ausfüllen](#rechtsangaben-ausfüllen).
      Auf der Website sind verbliebene Platzhalter gelb markiert.
- [ ] Impressum, Datenschutzerklärung und App-Datenschutzerklärungen sind **Vorlagen** –
      ergänzen, **rechtlich prüfen lassen** und anschließend in `src/site.config.ts`
      `legalReviewed: true` setzen (blendet die gelbe Hinweisbox aus).
- [ ] App-Texte und Datenschutzangaben unter `src/content/apps/` gegenlesen – sie sind aus den
      READMEs und Manifesten der Repos abgeleitet.
- [ ] `assetlinks.json` ist leer (`[]`), bis eine App `appLinks.enabled: true` setzt.
- [ ] `public/app-ads.txt` nur befüllen, wenn eine App Werbung zeigt.

### Rechtsangaben ausfüllen

Texte jeweils als `{ en: …, de: … }`. Was fehlt, erscheint auf der Website als gelber
Platzhalter und wird von `check:dist` gemeldet.

In `src/site.config.ts`:

| Feld | Inhalt |
|------|--------|
| `contact.name`, `street`, `city`, `email` | Anbieter und Verantwortlicher |
| `contact.phone` | optional |
| `legal.privacyLastUpdated` | Stand der Website-Datenschutzerklärung als ISO-Datum (`2026-01-31`) |
| `legal.supervisoryAuthority` | zuständige Aufsichtsbehörde mit Artikel (en „the …“, de „bei der …“ / „beim …“) |
| `legal.githubCertification` | geprüfter Zertifizierungsstatus von GitHub (ganze Sätze) |
| `legal.cloudflareCertification` | Zertifizierungsstatus und Auftragsverarbeitung bei Cloudflare (ganze Sätze; nur bei `cloudflareProxy: true` sichtbar) |
| `legal.imprintExtra` | weitere Impressumsangaben (z. B. USt-ID); `''` in beiden Sprachen, wenn nichts zutrifft |
| `legalReviewed` | `true`, sobald alle Rechtstexte ausgefüllt und geprüft sind |

Pro App in `src/content/apps/<appname>.md` unter `privacy`:

| Feld | Inhalt |
|------|--------|
| `legalBasis` | geprüfte Rechtsgrundlagen (ganze Sätze), ersetzt den Standardtext; nötig bei `collectsPersonalData: true` mit Einträgen in `dataCollected` |
| `thirdPartyServices[].legalBasis` | Rechtsgrundlage des Dienstes |
| `thirdPartyServices[].thirdCountryTransfer` | Drittlandübermittlung; auch angeben, wenn keine stattfindet |
| `thirdPartyServices[].retention` | Speicherdauer |

## Manuelle Schritte (GitHub & Cloudflare)

Diese Schritte lassen sich nicht aus dem Repo heraus erledigen:

### 1. GitHub Pages aktivieren
- [ ] Repo → **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
- [ ] Repo → **Settings → Environments → `github-pages` → Deployment branches and tags**:
      `main` erlauben. War Pages vorher auf „Deploy from a branch“ gestellt, ist hier nur der
      alte Branch eingetragen, und jedes Deployment von `main` scheitert mit
      *„Branch "main" is not allowed to deploy to github-pages“*.
- [ ] Auf `main` pushen (oder den Workflow „Deploy to GitHub Pages“ manuell starten) und
      warten, bis er grün ist.

### 2. Domain bei GitHub verifizieren (schützt vor Domain-Übernahme)
- [ ] GitHub → **Profilbild → Settings → Pages → Add a domain** → `2eno.dev`.
- [ ] GitHub zeigt einen TXT-Record an, etwa
      `_github-pages-challenge-2eno.2eno.dev` → `<Code>`.
- [ ] Diesen TXT-Record bei Cloudflare anlegen (siehe unten), dann bei GitHub **Verify** klicken.

### 3. DNS bei Cloudflare (Zone `2eno.dev`)
Zunächst alle Einträge auf **„DNS only“ (graue Wolke)**, damit GitHub das TLS-Zertifikat
ausstellen kann. Für die Sprachweiche nach Land werden A/AAAA danach auf „Proxied“ umgestellt
(siehe [Sprache nach Land](#sprache-nach-land-cloudflare)).

| Typ   | Name                               | Inhalt                  |
|-------|------------------------------------|-------------------------|
| A     | `@`                                | `185.199.108.153`       |
| A     | `@`                                | `185.199.109.153`       |
| A     | `@`                                | `185.199.110.153`       |
| A     | `@`                                | `185.199.111.153`       |
| AAAA  | `@`                                | `2606:50c0:8000::153`   |
| AAAA  | `@`                                | `2606:50c0:8001::153`   |
| AAAA  | `@`                                | `2606:50c0:8002::153`   |
| AAAA  | `@`                                | `2606:50c0:8003::153`   |
| CNAME | `www` (optional)                   | `2eno.github.io`        |
| TXT   | `_github-pages-challenge-2eno`     | Code aus Schritt 2      |

Die IP-Adressen vor dem Eintragen mit der
[GitHub-Doku](https://docs.github.com/de/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#configuring-an-apex-domain)
abgleichen. `.dev` ist HSTS-preloaded – die Seite ist nur per HTTPS erreichbar.

### 4. Custom Domain im Repo eintragen
- [ ] Repo → **Settings → Pages → Custom domain**: `2eno.dev` → Save
      (die Datei `public/CNAME` ist bereits vorhanden).
- [ ] Warten, bis der DNS-Check grün ist und das Zertifikat ausgestellt wurde (Minuten bis ~24 h).
- [ ] **„Enforce HTTPS“** aktivieren.

### 5. Sprache nach Land einrichten
- [ ] Siehe [Sprache nach Land](#sprache-nach-land-cloudflare).

### 6. Kontrolle
- [ ] `https://2eno.dev/` lädt, `https://eno2.dev/irgendwas` leitet auf `https://2eno.dev/irgendwas` weiter.
- [ ] Aus Deutschland/Österreich/Schweiz landet `https://2eno.dev/` auf `/de/`; der Knopf „EN“
      führt zurück auf die englische Startseite, ohne erneut umgeleitet zu werden.
- [ ] `https://2eno.dev/.well-known/assetlinks.json` liefert JSON (nicht 404).
- [ ] `https://2eno.dev/sitemap.xml` ggf. in der Google Search Console einreichen.
- [ ] Nach dem Eintragen echter Fingerprints: App-Links mit
      `adb shell pm get-app-links dev.eno2.<appname>` bzw. dem
      [Statement List Tester](https://developers.google.com/digital-asset-links/tools/generator) prüfen.

## Sprachen

- **Englisch ist Standard** und liegt ohne Präfix unter `/`, Deutsch unter `/de/`.
- Jede Seite verweist per `hreflang` auf ihre andere Sprachfassung (`x-default` = Englisch),
  auch in der `sitemap.xml`. Der Knopf **EN/DE** im Header springt zur gleichen Seite in der
  anderen Sprache.
- Rechtstexte: `/imprint/` und `/privacy/` (Englisch, als Übersetzung gekennzeichnet),
  `/de/impressum/` und `/de/datenschutz/` (Deutsch, maßgeblich).

### Sprache nach Land (Cloudflare)

GitHub Pages liefert nur statische Dateien aus und kann die IP-Adresse nicht auswerten.
Die Weiterleitung von Besucher:innen aus **Deutschland, Österreich und der Schweiz** auf
`/de/` übernimmt deshalb Cloudflare. Dafür muss der Verkehr über den Cloudflare-Proxy laufen:

1. Erst wenn GitHub das Zertifikat ausgestellt hat und „Enforce HTTPS“ aktiv ist:
   bei Cloudflare die **A- und AAAA-Records von `@` auf „Proxied“ (orange Wolke)** stellen.
2. **SSL/TLS → Overview → Encryption mode: „Full (strict)“** (sonst Weiterleitungsschleifen).
3. **Rules → Redirect Rules → Create rule** („Single Redirect“):
   - *If incoming requests match* → **Custom filter expression** → *Edit expression*:
     ```
     (http.host eq "2eno.dev" and http.request.uri.path eq "/" and ip.src.country in {"DE" "AT" "CH"} and not http.request.uri.query contains "lang=en")
     ```
   - *Then*: **Static**, URL `https://2eno.dev/de/`, Status **302**, *Preserve query string* aus.
4. In `src/site.config.ts` steht `cloudflareProxy: true` – die Datenschutzerklärung beschreibt
   damit die Verarbeitung durch Cloudflare. **Stellst du den Proxy nicht ein, setze den Wert auf
   `false`**, damit der Text stimmt.

Warum nur die Startseite? Wer direkt auf eine Unterseite verlinkt wird (z. B. die englische
Datenschutzerklärung aus der Play Console), soll genau diese Seite sehen. Der Sprachknopf auf
`/de/` verlinkt `/?lang=en` – die Regel ignoriert diesen Parameter, so kommt man aus DACH
trotzdem auf die englische Startseite. Es wird kein Cookie gesetzt.

Hinweis: Hinter dem Proxy erneuert GitHub das Zertifikat ggf. nicht mehr automatisch. Falls
GitHub Pages später Zertifikatsfehler meldet, die Records kurz auf „DNS only“ stellen, bis das
Zertifikat erneuert ist.

## Hinweise zu `.well-known/`

GitHub Pages liefert Ordner mit Punkt nur aus, wenn sie im Deployment-Artefakt enthalten sind.
Dafür sorgen zwei Dinge:
- `include-hidden-files: true` bei `actions/upload-pages-artifact` (Standard ist `false`!),
- `.nojekyll` in `public/` (zusätzliche Absicherung, falls jemals Jekyll im Spiel ist).

Der Workflow bricht ab, wenn `dist/.well-known/assetlinks.json` fehlt.

## Repo-Landingpages

Siehe [`templates/repo-landing/README.md`](templates/repo-landing/README.md): Vorlage für
Projektseiten anderer Repos, die automatisch unter `https://2eno.dev/<reponame>/` erscheinen.
