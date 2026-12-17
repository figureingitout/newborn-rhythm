const a = require('node:assert/strict'), { test } = require('node:test'), { createLogStore, byNewest, reconcile } = require('./logStore.ts');
const e = (id, min, x = {}) => ({ id, at: new Date(2026, 10, 29, 8, min).toISOString(), ...x });
const defer = () => { let go; const p = new Promise((r) => { go = r; }); return { p, go }; };
const make = () => { const s = { view: [], pending: false, saved: [], idle: 0, views: 0 }; s.store = createLogStore({ view: (v, p) => { s.view = v; s.pending = p; s.views++; }, saved: (v) => { s.saved = v; }, idle: () => { s.idle++; } }); return s; };
const add = (x) => (l) => byNewest([x, ...l.filter((y) => y.id !== x.id)]);
const ids = (s) => s.view.map((x) => x.id).join('');

test('a failed refresh keeps the entries', async () => { const s = make(); await s.store.refresh(async () => [e('a', 1)]); a.equal(await s.store.refresh(async () => null), false); a.equal(ids(s), 'a'); });
test('a change shows before it is saved', async () => { const s = make(), d = defer(); const r = s.store.change(add(e('a', 1)), () => d.p); a.equal(ids(s), 'a'); a.equal(s.pending, true); a.deepEqual(s.saved, []); d.go(true); a.equal(await r, true); a.equal(s.pending, false); a.equal(s.saved.length, 1); });
test('a failed save is taken back', async () => { const s = make(); await s.store.refresh(async () => [e('a', 1)]); a.equal(await s.store.change(add(e('b', 2)), async () => false), false); a.equal(ids(s), 'a'); a.equal(await s.store.change(add(e('b', 2)), async () => { throw Error('net'); }), false); a.equal(ids(s), 'a'); });
test('a slow refresh cannot hide a newer entry', async () => { const s = make(), d = defer(); const r = s.store.refresh(() => d.p); await s.store.change(add(e('b', 2)), async () => true); d.go([e('a', 1)]); a.equal(await r, false); a.equal(ids(s), 'b'); });
test('an older refresh cannot replace a newer one', async () => { const s = make(), d = defer(); const r = s.store.refresh(() => d.p); await s.store.refresh(async () => [e('b', 2)]); d.go([e('a', 1)]); a.equal(await r, false); a.equal(ids(s), 'b'); });
test('saves run in order, even after one fails', async () => { const s = make(), d = defer(), log = []; const r1 = s.store.change(add(e('a', 1)), () => d.p.then((x) => { log.push(1); return x; })); const r2 = s.store.change(add(e('b', 2)), async () => { log.push(2); return true; }); a.equal(ids(s), 'ba'); d.go(false); await Promise.all([r1, r2]); a.deepEqual(log, [1, 2]); a.equal(ids(s), 'b'); a.equal(s.idle, 1); });
test('remembered entries never replace fresh ones', async () => { const s = make(); s.store.hydrate([e('x', 1)]); a.equal(ids(s), 'x'); await s.store.refresh(async () => [e('a', 1)]); s.store.hydrate([e('x', 1)]); a.equal(ids(s), 'a'); });
test('unchanged rows keep their identity', () => { const p = [e('a', 2), e('b', 1)]; a.equal(reconcile(p, [e('a', 2), e('b', 1)]), p); const n = reconcile(p, [e('c', 3), e('a', 2), e('b', 1, { notes: 'x' })]); a.equal(n[1], p[0]); a.notEqual(n[2], p[1]); });
