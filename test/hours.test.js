// Opening hours are always worked out in Lagos time (WAT, UTC+1), whatever the server's time zone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { hoursStatus } from '../public/hours.js';
import { openNow } from '../views/store.js';

// Lagos wall-clock time → the moment in time. 2026-12-22 is a Tuesday.
const at = (iso) => new Date(Date.parse(iso + 'Z') - 3600000);
const WEEK = (o, c) => [null, ...Array(5).fill({ open: o, close: c }), { open: '10:00', close: '16:00' }]; // Sun closed, Sat short
const ADIRE = WEEK('09:00', '18:00');

test('before, at, during, at closing and after closing', () => {
  assert.equal(hoursStatus(ADIRE, at('2026-12-22T06:00')).text, 'Closed · opens today at 9:00am');
  assert.equal(hoursStatus(ADIRE, at('2026-12-22T08:30')).text, 'Closed · opens in 30 min, at 9:00am');
  assert.equal(hoursStatus(ADIRE, at('2026-12-22T08:00')).text, 'Closed · opens in 1 hour, at 9:00am');
  const opening = hoursStatus(ADIRE, at('2026-12-22T09:00'));
  assert.equal(opening.open, true, 'open exactly at opening time'); assert.equal(opening.text, 'Open now · closes 6:00pm');
  assert.equal(hoursStatus(ADIRE, at('2026-12-22T11:04')).open, true);
  assert.equal(hoursStatus(ADIRE, at('2026-12-22T17:59')).open, true);
  const closing = hoursStatus(ADIRE, at('2026-12-22T18:00'));
  assert.equal(closing.open, false, 'closed exactly at closing time'); assert.equal(closing.text, 'Closed · opens tomorrow at 9:00am');
  assert.equal(hoursStatus(ADIRE, at('2026-12-22T23:30')).text, 'Closed · opens tomorrow at 9:00am');
});

test('closed days and the days around them', () => {
  assert.equal(hoursStatus(ADIRE, at('2026-12-26T17:00')).text, 'Closed · opens Monday at 9:00am', 'Saturday after its early close');
  assert.equal(hoursStatus(ADIRE, at('2026-12-27T12:00')).text, 'Closed · opens tomorrow at 9:00am', 'Sunday is closed');
  assert.equal(hoursStatus(ADIRE, at('2026-12-26T12:00')).text, 'Open now · closes 4:00pm', 'Saturday has its own hours');
  assert.equal(hoursStatus([null, null, null, null, null, null, null], at('2026-12-22T12:00')).text, 'Closed');
  assert.equal(hoursStatus(null, at('2026-12-22T12:00')).text, 'Closed', 'no hours at all');
});

test('midnight: the day changes at Lagos midnight, not the server\'s', () => {
  // 23:59 Friday Lagos is still Friday; 00:01 is Saturday, with Saturday's hours.
  assert.equal(hoursStatus(ADIRE, at('2026-12-25T23:59')).text, 'Closed · opens tomorrow at 10:00am');
  assert.equal(hoursStatus(ADIRE, at('2026-12-26T00:01')).text, 'Closed · opens today at 10:00am');
  // 23:30 UTC on Monday is already Tuesday 00:30 in Lagos.
  assert.equal(hoursStatus(ADIRE, new Date('2026-12-21T23:30:00Z')).text, 'Closed · opens today at 9:00am');
});

test('open past midnight', () => {
  const late = [null, null, null, null, null, { open: '18:00', close: '02:00' }, null]; // Friday 6pm to Saturday 2am
  assert.equal(hoursStatus(late, at('2026-12-25T17:00')).text, 'Closed · opens in 1 hour, at 6:00pm');
  assert.equal(hoursStatus(late, at('2026-12-25T23:00')).text, 'Open now · closes 2:00am (after midnight)');
  assert.equal(hoursStatus(late, at('2026-12-26T01:30')).text, 'Open now · closes 2:00am', 'still open early Saturday');
  assert.equal(hoursStatus(late, at('2026-12-26T02:00')).open, false);
});

test('the same answer whatever time zone the server or visitor is in', () => {
  const code = "import('./public/hours.js').then(m => process.stdout.write(m.hoursStatus(" + JSON.stringify(ADIRE) + ", Date.parse('2026-12-22T07:30:00Z')).text))";
  const answers = ['UTC', 'America/Chicago', 'Asia/Tokyo', 'Africa/Lagos'].map((TZ) => execFileSync(process.execPath, ['-e', code], { env: { ...process.env, TZ } }).toString());
  assert.deepEqual(new Set(answers).size, 1, answers.join(' | '));
  assert.equal(answers[0], 'Closed · opens in 30 min, at 9:00am');
});

test('the server and the page use one function', () => {
  const when = at('2026-12-22T08:30');
  assert.deepEqual(openNow({ hours: ADIRE }, when), hoursStatus(ADIRE, when));
});
