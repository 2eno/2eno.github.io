/**
 * Sichert JSON-LD gegen HTML-Injection, wenn es per set:html
 * in ein <script>-Tag eingefügt wird.
 *
 * JSON.stringify() liefert kein HTML-sicheres Ergebnis,
 * wenn ein Stringwert die Sequenz </script> oder HTML-Kommentare
 * enthält. Diese Funktion ersetzt <, > und & in allen
 * JSON-Zeichenketten-Werten.
 */
export function safeJsonLd(obj: unknown): string {
  const replacer = (_key: string, value: unknown): unknown => {
    if (typeof value === 'string') {
      return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
    return value;
  };
  return JSON.stringify(obj, replacer);
}
