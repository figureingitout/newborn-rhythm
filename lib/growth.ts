// Weekly bottle averages for the all-time report. No React here, so it can be tested with node.
const DAY = 86400000;
const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const apart = (a: Date, b: Date) => Math.round((+dayOf(b) - +dayOf(a)) / DAY);

// A week needs this many full days with a bottle logged before it is compared with another week.
export const MIN_DAYS = 3;
export type Week = { start: Date; end: Date; days: number; avg: number | null; full: boolean; change: number | null };

// Sunday to Saturday weeks. avg is ounces per day over the days that have a bottle logged.
// Today is still going and the first logged day is usually only part of a day, so both are left out.
// change is against the week right before, and only when both weeks have enough days.
export function weeklyBottle(rows: { at: string; oz: number | null }[], now = new Date()): Week[] {
  const today = dayOf(now), perDay = new Map<number, number>();
  for (const r of rows) {
    const oz = Number(r.oz ?? 0), d = new Date(r.at);
    if (!(oz > 0) || isNaN(+d) || +dayOf(d) > +today) continue;
    perDay.set(+dayOf(d), (perDay.get(+dayOf(d)) ?? 0) + oz);
  }
  if (!perDay.size) return [];
  const first = Math.min(...perDay.keys());
  const out: Week[] = [];
  for (let st = plus(new Date(first), -new Date(first).getDay()); +st <= +today; st = plus(st, 7)) {
    const got: number[] = [];
    for (let i = 0; i < 7; i++) {
      const k = +plus(st, i), v = perDay.get(k);
      if (v != null && k !== first && k !== +today) got.push(v);
    }
    const avg = got.length ? got.reduce((a, b) => a + b, 0) / got.length : null;
    const full = got.length >= MIN_DAYS, prev = out[out.length - 1];
    out.push({ start: st, end: plus(st, 6), days: got.length, avg, full, change: full && prev?.full ? avg! - prev.avg! : null });
  }
  return out;
}

// How much the daily amount moved per week, from the first to the last week with enough days.
export function weeklyIncrease(weeks: Week[]): number | null {
  const ok = weeks.filter((w) => w.full);
  if (ok.length < 2) return null;
  const a = ok[0], b = ok[ok.length - 1];
  return (b.avg! - a.avg!) / (apart(a.start, b.start) / 7);
}

// Reads every page of a query. The database hands out at most 1,000 rows at a time.
export async function allRows(page: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>, size = 1000): Promise<{ data: any[]; error: any }> {
  const data: any[] = [];
  for (;;) {
    const r = await page(data.length, data.length + size - 1);
    if (r.error) return { data, error: r.error };
    data.push(...(r.data ?? []));
    if ((r.data?.length ?? 0) < size) return { data, error: null };
  }
}
