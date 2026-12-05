---
paths:
  - "src/content/**"
  - "src/assets/**"
---
# Apps und Projekte
- Neue App: `src/content/apps/_vorlage.md` kopieren; Dateiname wird zur URL.
- Textfelder: String (beide Sprachen) oder `{ en: …, de: … }`. `about` versteht `**fett**`, `*kursiv*`, `` `code` ``, `[Link](https://…)`.
- Icon `icon.png` 512x512; Screenshots im Hochformat, jeder mit `alt`-Text, unter `src/assets/apps/<appname>/`.
- `privacy`-Block muss zum Play-Console-Datensicherheit-Formular passen.
- Projekte: `name`, `description`, `url`, `category`; optional `repo`, `language`, `license`, `image`, `tags`, `featured`, `order`.
