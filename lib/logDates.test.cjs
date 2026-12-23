const a = require('node:assert/strict'), { test } = require('node:test');
const { latestPast, notAhead } = require('./logDates.ts');
const { lastFeedAt } = require('./kids.ts');
const D = (d, h, m) => new Date(2026, 11, d, h, m);
const F = ['bottle', 'nurseL', 'nurseR'];

test('11:13 PM picked at 1:11 AM means last night', () => a.equal(+latestPast(D(23, 1, 11), 23, 13, +D(23, 1, 11)), +D(22, 23, 13)));
test('an earlier time today stays today', () => a.equal(+latestPast(D(23, 1, 11), 0, 40, +D(23, 1, 11)), +D(23, 0, 40)));
test('a day picked by hand is kept', () => a.equal(+latestPast(D(20, 9, 0), 23, 13, +D(23, 1, 11)), +D(20, 23, 13)));
test('phones a few minutes apart do not move an entry', () => a.equal(+latestPast(D(23, 10, 3), 10, 3, +D(23, 10, 0)), +D(23, 10, 3)));
test('month start rolls back to the last day of the month before', () => a.equal(+latestPast(new Date(2027, 0, 1), 23, 0, +new Date(2027, 0, 1, 1, 0)), +D(31, 23, 0)));
test('a feed dated later today does not count as the last feed', () => {
  const now = +D(23, 12, 0);
  const E = [{ kind: 'bottle', at: D(23, 23, 13).toISOString() }, { kind: 'bottle', at: D(23, 8, 14).toISOString() }];
  a.equal(notAhead(E[0], now), false);
  a.equal(lastFeedAt(E, 'a', false, F, now), E[1].at);
  a.equal(lastFeedAt([E[0]], 'a', false, F, now), null);
});
