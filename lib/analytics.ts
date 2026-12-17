// Usage tracking for the owner's admin report (Settings > Usage report).
// Records screens opened (and for how long), buttons tapped, logs added, app opens and errors.
// Never records what people type, notes, names or amounts. Rows go to app_events, which only admins can read through admin_usage().
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

type Row = { session_id: string; name: string; target: string | null; screen: string | null; value: number | null; props: any; app_version: string; platform: string; client_at: string };

const VERSION: string = String(require('../app.json').expo.version ?? '');
const KEY = 'usage_queue';
const MAX = 400;
let queue: Row[] = [];
let session = '';
let lastActive = 0;
let screen: string | null = null;
let screenAt = 0;
let timer: any = null;
let sending = false;
let started = false;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Button labels can carry numbers ("Browse all tips (12)"). Keep the words only so taps group together.
export const clean = (s: any) => (typeof s === 'string' ? s.replace(/\(\s*\d+\s*\)/g, '').replace(/\d+([.,]\d+)?/g, '#').replace(/\s+/g, ' ').trim().slice(0, 80) : null);

function push(name: string, target?: string | null, value?: number | null, props?: Record<string, any>) {
  if (!started) return;
  const now = new Date();
  queue.push({ session_id: session, name, target: clean(target ?? null), screen, value: value ?? null, props: { hour: now.getHours(), ...(props ?? {}) }, app_version: VERSION, platform: Platform.OS, client_at: now.toISOString() });
  if (queue.length > MAX) queue = queue.slice(-MAX);
  if (queue.length >= 25) flush();
  else if (!timer) timer = setTimeout(flush, 20000);
}

export async function flush() {
  clearTimeout(timer); timer = null;
  if (sending || !queue.length) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return; // keep them until someone is signed in
  sending = true;
  const batch = queue.slice(0, 100);
  try {
    const { error } = await supabase.from('app_events').insert(batch);
    if (!error) queue = queue.slice(batch.length);
  } catch {}
  sending = false;
  AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => {});
  if (queue.length && !timer) timer = setTimeout(flush, 30000);
}

function endScreen() {
  if (screen && screenAt) push('screen', screen, Date.now() - screenAt);
  screenAt = 0;
}

/** Call when a tab or page shows. Time on the last screen is sent with it. */
export function view(name: string) {
  if (name === screen && screenAt) return;
  endScreen();
  screen = name;
  screenAt = Date.now();
}
/** A button or tile was tapped. */
export const tapped = (label: any, props?: Record<string, any>) => push('tap', label, null, props);
/** Something was used: a log added, a feature opened, a share. */
export const track = (name: string, target?: string | null, props?: Record<string, any>) => push(name, target ?? null, null, props);

function startSession() {
  session = newId();
  lastActive = Date.now();
  push('session', 'open');
  if (screen) screenAt = Date.now();
}

export function start() {
  if (started) return;
  started = true;
  AsyncStorage.getItem(KEY).then((v) => { if (v) { try { queue = [...JSON.parse(v), ...queue].slice(-MAX); } catch {} } }).catch(() => {});
  startSession();
  AppState.addEventListener('change', (st) => {
    if (st === 'active') {
      // Back within 5 minutes counts as the same visit.
      if (Date.now() - lastActive > 5 * 60000) startSession(); else if (screen) screenAt = Date.now();
    } else if (st === 'background') {
      endScreen();
      lastActive = Date.now();
      AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => {});
      flush();
    }
  });
  // Crashes and red-screen errors: send the first line so the report can show what breaks.
  const g: any = globalThis as any;
  const prev = g.ErrorUtils?.getGlobalHandler?.();
  g.ErrorUtils?.setGlobalHandler?.((e: any, fatal?: boolean) => {
    try {
      push('error', String(e?.message ?? e).split('\n')[0], null, { fatal: !!fatal });
      AsyncStorage.setItem(KEY, JSON.stringify(queue)).catch(() => {});
      flush();
    } catch {}
    prev?.(e, fatal);
  });
}

/** True when this login may open the usage report. */
export async function isAdmin(): Promise<boolean> {
  try { const { data } = await supabase.rpc('is_app_admin'); return data === true; } catch { return false; }
}
export async function report(days: number, includeMe: boolean) {
  const { data, error } = await supabase.rpc('admin_usage', { days, include_admins: includeMe });
  if (error) throw error;
  return data as any;
}
