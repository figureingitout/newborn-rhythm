import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { hasSession, supabase } from './supabase';
import { byNewest, createLogStore } from './logStore';
import { readLogs, writeLogs } from './local';

export type Kind = 'nurseL' | 'nurseR' | 'bottle' | 'pee' | 'poop' | 'pump' | 'sleep';
export type Draft = { kind: Kind; at: string; end: string | null; oz: number | null; notes?: string | null; id?: string; table?: string; pick?: boolean; diaper?: boolean; feedType?: string | null; stoolColor?: string | null; stoolConsist?: string | null; stoolAmt?: string | null; blood?: boolean; peeAmt?: string | null; photoPath?: string | null; babyId?: string | null; for?: string[] };

export function toRow(kind: Kind, base: any, at: string, end: string | null, oz: number | null, x: Partial<Draft> = {}): { table: string; row: any } {
  const n = x.notes && x.notes.trim() ? x.notes.trim() : null;
  const ph = x.photoPath ?? null;
  if (kind === 'bottle') return { table: 'feedings', row: { ...base, kind: 'bottle', amount_oz: oz, started_at: at, notes: n, photo_path: ph, feed_type: x.feedType ?? null } };
  if (kind === 'nurseL' || kind === 'nurseR') return { table: 'feedings', row: { ...base, kind: 'breast', side: kind === 'nurseL' ? 'left' : 'right', started_at: at, ended_at: end, notes: n, photo_path: ph, feed_type: 'breast_milk' } };
  if (kind === 'pee') return { table: 'diapers', row: { ...base, kind: 'pee', logged_at: at, notes: n, photo_path: ph, pee_amount: x.peeAmt ?? null } };
  if (kind === 'poop') return { table: 'diapers', row: { ...base, kind: 'poop', logged_at: at, notes: n, photo_path: ph, stool_color: x.stoolColor ?? null, stool_consistency: x.stoolConsist ?? null, stool_amount: x.stoolAmt ?? null, blood_or_mucus: !!x.blood } };
  if (kind === 'pump') return { table: 'pumpings', row: { family_id: base.family_id, side: 'both', amount_oz: oz, started_at: at, ended_at: end, notes: n, photo_path: ph } };
  return { table: 'sleeps', row: { ...base, started_at: at, ended_at: end, notes: n, photo_path: ph } };
}

const iso = (v: any) => (v ? new Date(v).toISOString() : null);
const amount = (v: any) => (v == null ? null : Number(v));
export function fromRow(table: string, x: any): Draft {
  const common = { table, id: x.id, notes: x.notes ?? null, photoPath: x.photo_path ?? null, babyId: x.baby_id ?? null };
  if (table === 'feedings') return { ...common, kind: x.kind === 'bottle' ? 'bottle' : x.side === 'right' ? 'nurseR' : 'nurseL', at: iso(x.started_at)!, end: iso(x.ended_at), oz: amount(x.amount_oz), feedType: x.feed_type ?? null };
  if (table === 'diapers') return { ...common, kind: x.kind === 'pee' ? 'pee' : 'poop', at: iso(x.logged_at)!, end: null, oz: null, stoolColor: x.stool_color ?? null, stoolConsist: x.stool_consistency ?? null, stoolAmt: x.stool_amount ?? null, blood: !!x.blood_or_mucus, peeAmt: x.pee_amount ?? null };
  return { ...common, kind: table === 'pumpings' ? 'pump' : 'sleep', at: iso(x.started_at)!, end: iso(x.ended_at), oz: table === 'pumpings' ? amount(x.amount_oz) : null };
}

// The phone picks the id, so an entry keeps the same id before and after it is saved, and saving twice cannot make a copy.
const newId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.floor(Math.random() * 16); return (c === 'x' ? r : (r & 3) | 8).toString(16); });

const DAYS = 3 * 86400000;
async function fetchRows(familyId: string): Promise<Draft[] | null> {
  if (!(await hasSession())) return null;
  const since = new Date(Date.now() - DAYS).toISOString();
  const [f, d, p, z] = await Promise.all([
    supabase.from('feedings').select('id,baby_id,kind,side,amount_oz,started_at,ended_at,notes,photo_path,feed_type').eq('family_id', familyId).gte('started_at', since),
    supabase.from('diapers').select('id,baby_id,kind,logged_at,notes,photo_path,stool_color,stool_consistency,stool_amount,blood_or_mucus,pee_amount').eq('family_id', familyId).gte('logged_at', since),
    supabase.from('pumpings').select('id,amount_oz,started_at,ended_at,notes,photo_path').eq('family_id', familyId).gte('started_at', since),
    supabase.from('sleeps').select('id,baby_id,started_at,ended_at,notes,photo_path').eq('family_id', familyId).gte('started_at', since),
  ]);
  if (f.error || d.error || p.error || z.error) return null;
  return byNewest([
    ...f.data.map((x: any) => fromRow('feedings', x)), ...d.data.map((x: any) => fromRow('diapers', x)),
    ...p.data.map((x: any) => fromRow('pumpings', x)), ...z.data.map((x: any) => fromRow('sleeps', x)),
  ]);
}

export type Change =
  | { type: 'insert'; table: string; row: any; id?: string }
  | { type: 'update'; table: string; row: any; id: string }
  | { type: 'end'; table: string; at: string; id: string }
  | { type: 'remove'; table: string; id: string };

function plan(c: Change, id: string): { apply: (l: Draft[]) => Draft[]; save: () => PromiseLike<{ error: any }> } {
  if (c.type === 'remove') return { apply: (l) => l.filter((x) => x.id !== id), save: () => supabase.from(c.table).delete().eq('id', id) };
  if (c.type === 'end') return { apply: (l) => l.map((x) => (x.id === id ? { ...x, end: c.at } : x)), save: () => supabase.from(c.table).update({ ended_at: c.at }).eq('id', id) };
  const entry = fromRow(c.table, { ...c.row, id });
  if (c.type === 'update') return { apply: (l) => byNewest(l.map((x) => (x.id === id ? entry : x))), save: () => supabase.from(c.table).update(c.row).eq('id', id) };
  return {
    apply: (l) => byNewest([entry, ...l.filter((x) => x.id !== id)]),
    save: async () => {
      const r = await supabase.from(c.table).insert({ ...c.row, id });
      return r.error && r.error.code === '23505' ? { error: null } : r; // an earlier try did get through
    },
  };
}

const NONE: Draft[] = [];
export function useLogs(familyId: string | null) {
  const [state, setState] = useState<{ familyId: string | null; entries: Draft[]; pending: boolean; ready: boolean }>({ familyId: null, entries: NONE, pending: false, ready: false });
  const box = useRef<{ load: () => Promise<void>; write: (c: Change) => Promise<boolean> } | null>(null);

  useEffect(() => {
    if (!familyId) { box.current = null; return; }
    let live = true, busy = false;
    let failed: { c: Change; message: string }[] = [];
    const store = createLogStore<Draft>({
      view: (entries, pending) => { if (live) setState((p) => (p.familyId === familyId && p.ready && p.entries === entries && p.pending === pending ? p : { familyId, entries, pending, ready: true })); },
      saved: (rows) => { if (live) writeLogs(familyId, rows); },
      idle: () => {
        if (!live) return;
        load();
        if (!failed.length) return;
        const again = failed; failed = [];
        Alert.alert(again.length === 1 ? 'Could not save' : `Could not save ${again.length} changes`, again[0].message, [
          { text: 'Discard', style: 'cancel' },
          { text: 'Try again', onPress: () => { if (live) again.forEach((x) => write(x.c)); } },
        ]);
      },
    });
    const load = async () => { busy = true; try { await store.refresh(() => fetchRows(familyId).catch(() => null)); } finally { busy = false; } };
    const write = (input: Change) => {
      const id = input.id ?? newId();
      const c = { ...input, id } as Change;
      const { apply, save } = plan(c, id);
      let message = 'Check your connection and try again.';
      return store.change(apply, async () => {
        const { error } = await save();
        if (error) { if (error.code) message = error.message; failed.push({ c, message }); }
        return !error;
      });
    };
    box.current = { load, write };
    readLogs(familyId).then((rows) => { if (live && rows) store.hydrate(rows.filter((x) => Date.now() - +new Date(x.at) < DAYS)); });
    load();
    // Look for the partner's entries while the app is open, and right away when it comes back.
    const poll = setInterval(() => { if (!busy && AppState.currentState !== 'background') load(); }, 20000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') load(); });
    return () => { live = false; clearInterval(poll); sub.remove(); if (box.current?.load === load) box.current = null; };
  }, [familyId]);

  const load = useCallback(async () => { await box.current?.load(); }, []);
  const write = useCallback((c: Change): Promise<boolean> => (box.current ? box.current.write(c) : Promise.resolve(false)), []);
  const mine = !!familyId && state.familyId === familyId;
  return useMemo(() => ({ entries: mine ? state.entries : NONE, pending: mine && state.pending, ready: mine && state.ready, load, write }), [mine, state, load, write]);
}

