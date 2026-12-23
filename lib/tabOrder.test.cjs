const a = require('node:assert/strict'), { test } = require('node:test'), { orderTabs, moveTab } = require('./tabOrder.ts');
const ALL = ['Today', 'Schedule', 'Reports'];
test('no saved order, or a broken one, gives the usual order', () => { for (const s of [undefined, null, [], 'x']) a.deepEqual(orderTabs(ALL, s), ALL); });
test('saved order wins, unknown and repeated tabs drop, new tabs go last', () => a.deepEqual(orderTabs(ALL, ['Reports', 'Community', 'Reports', 'Today']), ['Reports', 'Today', 'Schedule']));
test('moving', () => {
  a.deepEqual(moveTab(ALL, 'Reports', 0), ['Reports', 'Today', 'Schedule']);
  a.deepEqual(moveTab(ALL, 'Today', 99), ['Schedule', 'Reports', 'Today']);
  a.deepEqual(moveTab(ALL, 'Nope', 0), ALL);
});
