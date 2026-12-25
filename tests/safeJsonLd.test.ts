import { describe, expect, it } from 'vitest';
import { safeJsonLd } from '../src/lib/jsonLd';

describe('safeJsonLd', () => {
  const hostile = {
    name: 'App</script><img src=x onerror=alert(1)>',
    description: '<!-- <script> & "quotes" \\u003c',
    installUrl: 'https://play.google.com/store/apps/details?id=x&hl=en',
    author: { name: 'A</script>' },
    list: ['x<y'],
    'key</script>&': 'value',
  };

  it('emits no raw <, > or & in values or keys', () => {
    expect(safeJsonLd(hostile)).not.toMatch(/[<>&]/);
  });

  it('round-trips to the original data', () => {
    expect(JSON.parse(safeJsonLd(hostile))).toEqual(hostile);
  });

  it('leaves harmless data identical to JSON.stringify', () => {
    const data = { '@type': 'MobileApplication', name: 'Safe App' };
    expect(safeJsonLd(data)).toBe(JSON.stringify(data));
  });
});
