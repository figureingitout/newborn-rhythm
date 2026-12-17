// Keeps the list of log entries. Changes show right away and are saved one at a time in the background.
// Plain logic only (no React, no network) so it can be tested with node.
export type Item = { id?: string; at: string };
type Apply<T> = (list: T[]) => T[];

export const byNewest = <T extends Item>(list: T[]) => [...list].sort((a, b) => +new Date(b.at) - +new Date(a.at));

// Reuse the old objects for rows that did not change, so rows on screen do not redraw for nothing.
export function reconcile<T extends Item>(prev: T[], next: T[]): T[] {
  const old = new Map(prev.map((x) => [x.id, x]));
  let same = prev.length === next.length;
  const out = next.map((x, i) => {
    const p = old.get(x.id);
    const keep = p && JSON.stringify(p) === JSON.stringify(x) ? p : x;
    if (keep !== prev[i]) same = false;
    return keep;
  });
  return same ? prev : out;
}

export function createLogStore<T extends Item>(on: { view: (list: T[], pending: boolean) => void; saved?: (list: T[]) => void; idle?: () => void }) {
  let base: T[] = []; // what the server has, as far as we know
  let ops: { apply: Apply<T> }[] = []; // changes still being saved
  let view: T[] = [];
  let version = 0;
  let started = 0;
  let applied = 0;
  let queue: Promise<unknown> = Promise.resolve();

  const emit = () => {
    view = reconcile(view, ops.reduce((l, o) => o.apply(l), base));
    on.view(view, ops.length > 0);
  };

  return {
    // Entries remembered from last time. Ignored once the server has answered.
    hydrate(list: T[]) {
      if (applied || version) return;
      base = list;
      emit();
    },
    // fetchRows returns null when it could not load. Then the current entries stay.
    async refresh(fetchRows: () => Promise<T[] | null>): Promise<boolean> {
      const n = ++started;
      const v = version;
      const rows = await fetchRows();
      // Skip answers that are older than something we already know.
      if (!rows || n < applied || v !== version || ops.length) return false;
      applied = n;
      const next = reconcile(base, rows);
      const changed = next !== base;
      base = next;
      emit();
      if (changed && on.saved) on.saved(base);
      return true;
    },
    // Shows the change now, then saves it. Resolves to false (and takes the change back) when saving failed.
    change(apply: Apply<T>, save: () => Promise<boolean>): Promise<boolean> {
      const op = { apply };
      ops.push(op);
      version++;
      emit();
      const run = queue.then(async () => {
        let ok = false;
        try { ok = await save(); } catch { ok = false; }
        ops = ops.filter((o) => o !== op);
        version++;
        if (ok) { base = apply(base); if (on.saved) on.saved(base); }
        emit();
        if (!ops.length && on.idle) on.idle();
        return ok;
      });
      queue = run;
      return run;
    },
  };
}
