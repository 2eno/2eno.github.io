import { describe, it, expect } from 'vitest';
import { safeJsonLd } from '../src/lib/jsonLd';

describe('safeJsonLd', () => {
  it('escapes < > & in string values', () => {
    const result = safeJsonLd({ name: 'Test</script><img onerror=alert(1)>', value: 'a&b' });
    expect(result).toContain('&lt;/script&gt;');
    expect(result).toContain('&lt;img');
    expect(result).toContain('&amp;');
  });

  it('returns normal JSON for safe input', () => {
    const result = safeJsonLd({ name: 'Safe App', desc: 'A description' });
    expect(result).toBe('{"name":"Safe App","desc":"A description"}');
  });

  it('escapes nested objects recursively', () => {
    const result = safeJsonLd({
      author: { name: 'Alice</script>' },
      array: ['x<y'],
    });
    expect(result).toContain('&lt;/script&gt;');
    expect(result).toContain('&lt;y');
  });

  it('does not alter structural JSON characters', () => {
    const result = safeJsonLd({ a: 'b' });
    // braces and brackets must remain
    expect(result).toMatch(/^\{.*\}$/);
  });
});
