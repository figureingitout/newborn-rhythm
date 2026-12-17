const a = require('node:assert/strict'), { test } = require('node:test');
const { stageProgress, daysToGo, feedBadge, FEED_MILESTONES, AGE_NOTES } = require('./milestones.ts');

test('stage progress counts reached stages and days left', () => {
  const p = stageProgress(23); a.equal(p.reached, 4); a.equal(p.next.title, '2 months'); a.equal(p.left, 33); a.ok(p.frac > 0 && p.frac < 1);
  a.equal(stageProgress(0).reached, 1); a.equal(stageProgress(0).frac, 0);
  const end = stageProgress(400); a.equal(end.reached, AGE_NOTES.length); a.equal(end.next, null); a.equal(end.frac, 1);
});
test('days to the next badge at the current pace', () => { a.equal(daysToGo(186, 23, 250), 8); a.equal(daysToGo(0, 5, 10), null); a.equal(daysToGo(9, 0, 10), null); a.equal(daysToGo(249, 23, 250), 1); });
test('every feed milestone has a badge and every stage a title', () => { for (const m of FEED_MILESTONES) a.ok(feedBadge(m)); for (const n of AGE_NOTES) a.ok(n.nick); });
