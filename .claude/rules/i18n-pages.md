---
paths:
  - "src/pages/**"
  - "src/views/**"
  - "src/i18n/**"
  - "src/components/**"
---
# Seiten und Sprachen
- Inhalt gehört nach `src/views/`; `src/pages/` bleibt dünn, Deutsch-Routen unter `src/pages/de/` spiegeln die englischen.
- Feste UI-Texte nur in `src/i18n/ui.ts`, immer en und de.
- Jede Seite braucht `hreflang`-Verweise (`x-default` = Englisch) und Sitemap-Eintrag.
- Keine externen URLs für Bilder, Fonts, Skripte oder Styles; keine Cookies/`localStorage` für Tracking.
