// The order of the bottom tabs. No React here, so it can be tested with node.

// The saved order, minus tabs that no longer exist, plus any new ones at the end.
export function orderTabs(all: string[], saved?: string[] | null): string[] {
  const kept = (Array.isArray(saved) ? saved : []).filter((k, i, l) => all.includes(k) && l.indexOf(k) === i);
  return [...kept, ...all.filter((k) => !kept.includes(k))];
}
export function moveTab(order: string[], key: string, to: number): string[] {
  const rest = order.filter((k) => k !== key);
  if (rest.length === order.length) return order;
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, key);
  return rest;
}
