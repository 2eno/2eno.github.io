// Finds unfilled [PLACEHOLDER] values in built HTML (see src/site.config.ts).
// Values marked "optional" (e.g. the phone number) are allowed to stay unfilled.
const MARK_RE = /<mark\b[^>]*\bclass="[^"]*\bplaceholder\b[^"]*"[^>]*>([^<]*)<\/mark>/g;
const TEXT_RE = /\[[A-ZÄÖÜ][^\]]{2,}\]/g;

export function findPlaceholders(html) {
  const found = new Set();
  const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, ' ');
  for (const [, v] of html.matchAll(MARK_RE)) found.add(v.trim());
  for (const [v] of text.matchAll(TEXT_RE)) found.add(v);
  return [...found].filter((v) => !/optional/i.test(v));
}
