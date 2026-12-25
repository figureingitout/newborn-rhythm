// Helpers for families with more than one child. No React here, so they can be tested with node.

import { notAhead } from './logDates.ts';

export type Sex = 'girl' | 'boy';
export type Kid = { id: string; name: string; birth_date?: string | null; photo_path?: string | null; sex?: Sex | null; created_at?: string };

// The child to show: the one picked on this phone, or else the first one added.
export function pickKid<K extends Kid>(kids: K[], id: string | null | undefined): K | null {
  return kids.find((k) => k.id === id) ?? kids[0] ?? null;
}

// With more than one child, each child sees their own logs. Pumping has no child and belongs to the whole family.
export function forKid<E extends { babyId?: string | null }>(entries: E[], kidId: string | null | undefined, many: boolean): E[] {
  if (!many || !kidId) return entries;
  return entries.filter((e) => !e.babyId || e.babyId === kidId);
}

// Newest feed start for a child. Entries are newest first. One dated in the future is skipped, or it would hide a late feed.
export function lastFeedAt(entries: { kind: string; at: string; babyId?: string | null }[], kidId: string, many: boolean, feeds: string[], now = Date.now()): string | null {
  const e = entries.find((x) => feeds.includes(x.kind) && (!many || x.babyId === kidId) && notAhead(x, now));
  return e ? e.at : null;
}

// Feed reminder ids. The first child keeps the ids older versions used, so their reminders are replaced, not doubled.
export const FEED_PREFIX = 'next-feed';
export function feedIds(i: number) {
  const p = i ? `${FEED_PREFIX}-${i}` : FEED_PREFIX;
  return { main: p, prep: `${p}-prep`, snooze: `${p}-snooze`, repeats: [1, 2, 3].map((n) => `${p}-r${n}`) };
}
export const isFeedId = (id: string) => id === FEED_PREFIX || id.startsWith(FEED_PREFIX + '-');
export const isRepeatId = (id: string) => isFeedId(id) && /-r\d+$/.test(id);

// The boy or girl look follows the child; a child without one keeps this phone's own choice.
export const lookFor = (kid: { sex?: Sex | null } | null | undefined, phone: Sex): Sex => (kid?.sex === 'boy' || kid?.sex === 'girl' ? kid.sex : phone);

// Names: `name` holds the first name once middle_name or last_name are set.
// Settings saves empty strings, not null, so a saved two-word first name stays whole.
// Before that, older rows may hold a whole name in `name`, so split it on spaces.
type Named = { name?: string | null; middle_name?: string | null; last_name?: string | null };
export function splitName(b: Named | null | undefined) {
  const name = (b?.name ?? '').trim();
  if (b && (b.middle_name != null || b.last_name != null)) return { first: name, middle: (b.middle_name ?? '').trim(), last: (b.last_name ?? '').trim() };
  const w = name.split(/\s+/).filter(Boolean);
  if (w.length < 2) return { first: name, middle: '', last: '' };
  return { first: w[0], middle: w.slice(1, -1).join(' '), last: w[w.length - 1] };
}
export const firstName = (b: Named | null | undefined) => splitName(b).first || 'Baby';
export const fullName = (b: Named | null | undefined) => { const n = splitName(b); return [n.first, n.middle, n.last].filter(Boolean).join(' ') || 'Baby'; };
