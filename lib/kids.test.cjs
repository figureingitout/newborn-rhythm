const a = require('node:assert/strict'), { test } = require('node:test');
const { pickKid, forKid, lastFeedAt, feedIds, isFeedId, isRepeatId, lookFor } = require('./kids.ts');
const kids = [{ id: 'a', name: 'Robin', sex: 'girl' }, { id: 'b', name: 'Max', sex: 'boy' }];
const E = [{ kind: 'bottle', at: '3', babyId: 'b' }, { kind: 'pump', at: '2', babyId: null }, { kind: 'pee', at: '1', babyId: 'a' }, { kind: 'nurseL', at: '0', babyId: 'a' }];

test('picks the saved child, else the first', () => { a.equal(pickKid(kids, 'b').name, 'Max'); a.equal(pickKid(kids, 'gone').name, 'Robin'); a.equal(pickKid([], 'x'), null); });
test('one child sees everything', () => { a.equal(forKid(E, 'a', false), E); });
test('each child sees their own logs and the family pumping', () => { a.deepEqual(forKid(E, 'a', true).map((e) => e.at), ['2', '1', '0']); a.deepEqual(forKid(E, 'b', true).map((e) => e.at), ['3', '2']); });
test('last feed is per child', () => { const F = ['bottle', 'nurseL', 'nurseR']; a.equal(lastFeedAt(E, 'a', true, F), '0'); a.equal(lastFeedAt(E, 'b', true, F), '3'); a.equal(lastFeedAt(E, 'a', false, F), '3'); a.equal(lastFeedAt([], 'a', true, F), null); });
test('first child keeps the old reminder ids', () => { const f = feedIds(0); a.equal(f.main, 'next-feed'); a.equal(f.prep, 'next-feed-prep'); a.deepEqual(f.repeats, ['next-feed-r1', 'next-feed-r2', 'next-feed-r3']); a.equal(feedIds(1).main, 'next-feed-1'); a.equal(feedIds(1).repeats[2], 'next-feed-1-r3'); });
test('reminder id checks', () => { a.ok(isFeedId('next-feed')); a.ok(isFeedId('next-feed-1-prep')); a.ok(!isFeedId('sched-1')); a.ok(isRepeatId('next-feed-r2')); a.ok(isRepeatId('next-feed-1-r1')); a.ok(!isRepeatId('next-feed-prep')); a.ok(!isRepeatId('next-feed')); });
test('look follows the child', () => { a.equal(lookFor(kids[1], 'girl'), 'boy'); a.equal(lookFor({ sex: null }, 'boy'), 'boy'); a.equal(lookFor(null, 'girl'), 'girl'); });
const { splitName, firstName, fullName } = require('./kids.ts');
test('names split into first, middle and last', () => {
  a.deepEqual(splitName({ name: 'Robin Ann Miller' }), { first: 'Robin', middle: 'Ann', last: 'Miller' });
  a.deepEqual(splitName({ name: 'Robin Miller' }), { first: 'Robin', middle: '', last: 'Miller' });
  a.deepEqual(splitName({ name: 'Robin' }), { first: 'Robin', middle: '', last: '' });
  a.deepEqual(splitName({ name: 'Mary Kate', last_name: 'Miller' }), { first: 'Mary Kate', middle: '', last: 'Miller' });
  a.deepEqual(splitName({ name: 'Mary Kate', middle_name: '', last_name: '' }), { first: 'Mary Kate', middle: '', last: '' });
  a.equal(firstName({ name: 'Robin Ann Miller' }), 'Robin'); a.equal(firstName({ name: '' }), 'Baby');
  a.equal(fullName({ name: 'Mary Kate', middle_name: 'Ann', last_name: 'Miller' }), 'Mary Kate Ann Miller');
});
