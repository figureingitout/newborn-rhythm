const a = require('node:assert/strict'), { test } = require('node:test');
const { weeklyBottle, weeklyIncrease, allRows } = require('./growth.ts');
const at = (d, h = 12) => new Date(2026, 11, d, h).toISOString(); // Dec 6, 13 and 20 2026 are Sundays
const days = (from, to, oz) => Array.from({ length: to - from + 1 }, (_, i) => ({ at: at(from + i), oz }));
const now = new Date(2026, 11, 23, 9);

test('average per day by week, with the change from the week before', () => {
  const w = weeklyBottle([...days(5, 5, 4), ...days(6, 12, 10), ...days(13, 19, 14), ...days(20, 22, 17)], now);
  a.deepEqual(w.map((x) => x.avg), [null, 10, 14, 17]);
  a.deepEqual(w.map((x) => x.change), [null, null, 4, 3]);
  a.equal(weeklyIncrease(w), 3.5);
});
test('bottles on one day add up', () => a.equal(weeklyBottle([{ at: at(6), oz: 1 }, { at: at(7, 3), oz: 4 }, { at: at(7, 9), oz: 5 }], now)[0].avg, 9));
test('today and the first logged day are left out', () => {
  const w = weeklyBottle([{ at: at(6), oz: 1 }, ...days(7, 9, 10), { at: at(23, 1), oz: 2 }], now);
  a.equal(w[0].avg, 10); a.equal(w[2].avg, null);
});
test('weeks with too few days are not compared', () => {
  const w = weeklyBottle([...days(6, 12, 10), ...days(13, 14, 30), ...days(20, 22, 16)], now);
  a.deepEqual(w.map((x) => x.change), [null, null, null]);
  a.equal(weeklyIncrease(w), 3);
});
test('future dates, empty amounts and no logs', () => {
  a.deepEqual(weeklyBottle([{ at: at(30), oz: 5 }, { at: at(8), oz: null }], now), []);
  a.equal(weeklyIncrease([]), null);
});
test('weeks keep 7 days across the clock change', () => {
  const w = weeklyBottle([{ at: new Date(2026, 9, 26, 12).toISOString(), oz: 3 }], new Date(2026, 10, 12));
  a.ok(w.every((x) => x.start.getDay() === 0 && x.start.getHours() === 0));
});
test('reads past the 1,000 row limit and passes errors on', async () => {
  const src = Array.from({ length: 2500 }, (_, i) => i);
  a.equal((await allRows(async (f, t) => ({ data: src.slice(f, t + 1), error: null }))).data.length, 2500);
  a.equal((await allRows(async () => ({ data: null, error: 'x' }))).error, 'x');
});
