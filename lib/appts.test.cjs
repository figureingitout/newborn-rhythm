const a = require('node:assert/strict'), { test } = require('node:test');
const { apptBanner, apptBanners, isDoctor } = require('./appts.ts');
const now = new Date(2026, 11, 18, 8, 0);
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).toISOString();

test('shows from 3 days before, not earlier or after it starts', () => {
  a.equal(apptBanner({ id: '1', title: 'Doctor visit - Dr. Patel', starts_at: at(21, 9, 30) }, now).stage, 'soon');
  a.equal(apptBanner({ id: '1', title: 'x', starts_at: at(22, 9) }, now), null);
  a.equal(apptBanner({ id: '1', title: 'x', starts_at: at(18, 7) }, now), null);
});
test('gets stronger as the day gets closer', () => {
  const t = apptBanner({ id: '1', title: 'Doctor visit', starts_at: at(19, 9, 30) }, now);
  a.equal(t.stage, 'tomorrow'); a.equal(t.emoji, '🩺'); a.match(t.note, /diaper bag/);
  const d = apptBanner({ id: '1', title: 'Doctor visit', starts_at: at(18, 9, 45) }, now);
  a.equal(d.stage, 'today'); a.equal(d.emoji, '⏰'); a.match(d.note, /^In 1h 45m\./);
});
test('shots and other things', () => {
  const s = apptBanner({ id: '2', title: '2 month shots', starts_at: at(19, 10) }, now);
  a.equal(s.emoji, '💉'); a.ok(s.doctor); a.match(s.note, /quiet afternoon/);
  const o = apptBanner({ id: '3', title: 'Grandma visits', starts_at: at(19, 10) }, now);
  a.equal(o.emoji, '📅'); a.equal(o.doctor, false); a.equal(o.note, '');
});
test('dismiss key changes each day', () => {
  const b1 = apptBanner({ id: '9', title: 'x', starts_at: at(21, 9) }, now), b2 = apptBanner({ id: '9', title: 'x', starts_at: at(21, 9) }, new Date(2026, 11, 19, 8));
  a.notEqual(b1.key, b2.key);
  a.equal(apptBanners([{ id: '1', title: 'x', starts_at: at(19, 9) }, { id: '2', title: 'y', starts_at: at(30, 9) }], now).length, 1);
  a.ok(isDoctor('1 month checkup')); a.ok(!isDoctor('Drive to store'));
});
