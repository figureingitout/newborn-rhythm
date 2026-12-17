const test = require('node:test');
const assert = require('node:assert');
const { suggest, recentAmounts, ML } = require('./bottleAmounts.js');

const now = Date.parse('2026-12-17T20:00:00Z');
const ago = (h) => new Date(now - h * 3600000).toISOString();
const ml = (v) => v / ML;

test('no history keeps the old buttons', () => {
  assert.deepStrictEqual(suggest([], 'bottle', 'ml', now), { last: null, usual: null, quick: [30, 60, 90, 120, 150] });
  assert.deepStrictEqual(suggest([], 'bottle', 'oz', now).quick, [1, 2, 3, 4, 5]);
});

test('a baby taking 120+ ml gets bigger buttons and the last amount', () => {
  const e = [125, 120, 130, 120, 110].map((v, i) => ({ kind: 'bottle', at: ago(i * 3), oz: ml(v) }));
  const s = suggest(e, 'bottle', 'ml', now);
  assert.strictEqual(s.last, 125);
  assert.strictEqual(s.usual, 120);
  assert.deepStrictEqual(s.quick, [60, 90, 120, 150, 180]);
});

test('works in ounces', () => {
  const e = [4, 4.5, 4, 4].map((v, i) => ({ kind: 'bottle', at: ago(i * 3), oz: v }));
  const s = suggest(e, 'bottle', 'oz', now);
  assert.strictEqual(s.last, 4);
  assert.deepStrictEqual(s.quick, [2, 3, 4, 5, 6]);
});

test('small feeds never show a button below one step', () => {
  const e = [{ kind: 'bottle', at: ago(1), oz: ml(20) }];
  assert.deepStrictEqual(suggest(e, 'bottle', 'ml', now).quick, [30, 60, 90, 120, 150]);
});

test('ignores other kinds, empty amounts and anything older than a week', () => {
  const e = [
    { kind: 'pump', at: ago(1), oz: ml(200) },
    { kind: 'bottle', at: ago(2), oz: null },
    { kind: 'bottle', at: ago(3), oz: ml(90) },
    { kind: 'bottle', at: ago(24 * 8), oz: ml(30) },
  ];
  assert.deepStrictEqual(recentAmounts(e, 'bottle', now).map((v) => Math.round(v * ML)), [90]);
  assert.strictEqual(suggest(e, 'pump', 'ml', now).last, 200);
});

test('one odd feed does not swing the buttons', () => {
  const e = [40, 120, 120, 125, 120].map((v, i) => ({ kind: 'bottle', at: ago(i * 3), oz: ml(v) }));
  const s = suggest(e, 'bottle', 'ml', now);
  assert.strictEqual(s.last, 40);
  assert.deepStrictEqual(s.quick, [60, 90, 120, 150, 180]);
});
