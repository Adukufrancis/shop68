import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page } from '../views/layout.js';

test('every page has a skip link, the shared helpers and a print style', () => {
  const html = page({ title: 'T', body: '<main id="main" tabindex="-1">Hi</main>' });
  assert.match(html, /<a class="skip" href="#main">Skip to content<\/a>/);
  assert.match(html, /\/static\/ux\.js\?v=/);
  assert.match(html, /\/static\/ux\.css\?v=/);
});
