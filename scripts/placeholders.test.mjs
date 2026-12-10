import test from 'node:test';
import assert from 'node:assert/strict';
import { findPlaceholders } from './placeholders.mjs';

test('detects placeholders', () => {
  const html = '<p><mark class="placeholder" data-astro-cid-x>[E-MAIL-ADRESSE]</mark></p>';
  assert.deepEqual(findPlaceholders(html), ['[E-MAIL-ADRESSE]']);
});
test('skips optional placeholders', () => {
  assert.deepEqual(findPlaceholders('<mark class="placeholder">[TELEFON – optional]</mark>'), []);
});
test('no warning for filled values, scripts or short brackets', () => {
  assert.deepEqual(findPlaceholders('<p>Jane Doe [1]</p><script>var a=[ABC1];</script>'), []);
});
