/**
 * Serialisiert JSON-LD für die Ausgabe per set:html in einem <script>-Tag.
 *
 * Der Inhalt von <script> ist Rohtext: `</script>` oder `<!--` in einem Wert
 * würde ausbrechen, HTML-Entities würden dagegen nicht dekodiert. Deshalb
 * werden <, > und & erst nach dem Serialisieren als JSON-Unicode-Escapes
 * geschrieben. JSON.parse() liefert unverändert die Originalwerte.
 */
export function safeJsonLd(data: object): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
