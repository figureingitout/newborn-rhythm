import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, Appearance, AppState, Dimensions, FlatList, Linking, Modal, PanResponder, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View, useColorScheme } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useFonts, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { supabase } from './lib/supabase';
import { usePhoto, Avatar, PhotoControls } from './lib/photo';
import { WeatherChip } from './lib/weather';
import { DateField, TimeField } from './lib/pickers';
import { logTime } from './lib/timeLog';
import TimeWheel from './screens/TimeWheel';
import FamilyCard, { NamePrompt } from './screens/Family';
import { CHANGELOG } from './lib/changelog';
import { normalize, hoursFor } from './lib/feedingIntervals';
import ReminderControls from './screens/ReminderControls';
import More from './screens/More';
import Ask from './screens/Ask';
import Schedule from './screens/ScheduleTab';
import FeedbackModal from './screens/FeedbackModal';
import ReportsTab from './screens/ReportsTab';
import TipCard from './screens/TipCard';
import BabyProfile from './screens/BabyProfile';
import AuthWithReset from './screens/AuthWithReset';
import ChangePassword from './screens/ChangePassword';
import Milestones from './screens/Milestones';
import { currentAgeNote } from './lib/milestones';
import { LogPhoto, LogThumb } from './lib/logPhoto';

const VERSION: string = require('./app.json').expo.version;
const F = { semi: 'Nunito_600SemiBold', bold: 'Nunito_700Bold', heavy: 'Nunito_800ExtraBold' };

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const PAL = { feed: '#F8C8D4', peach: '#FBD9C0', pee: '#BFE0F5', poop: '#E9D3BC', pump: '#D8C9F2', sleep: '#C5D0F7' };
type Mode = 'girl' | 'boy' | 'neutral';
type Unit = 'ml' | 'oz';
const THEMES = {
  girl: { accent: '#E27BA5', g1: '#FDE3EC', g2: '#EADFFB' },
  boy: { accent: '#5B9BE8', g1: '#DDEEFD', g2: '#D9F3E6' },
  neutral: { accent: '#8E86E8', g1: '#F1E6F7', g2: '#DFE6FB' },
};
type Prefs = { mode: Mode; unit: Unit; appearance?: string; fab?: { x: number; y: number } | null };
function usePrefs() {
  const [prefs, setP] = useState<Prefs>({ mode: 'girl', unit: 'ml' });
  useEffect(() => { AsyncStorage.getItem('prefs').then((v) => { if (v) { const p = { mode: 'girl', unit: 'ml', ...JSON.parse(v) }; if (p.mode !== 'boy') p.mode = 'girl'; p.fab = null; setP(p as Prefs); } }).catch(() => {}); }, []);
  const setPrefs = (p: Prefs) => { setP(p); AsyncStorage.setItem('prefs', JSON.stringify(p)).catch(() => {}); };
  return { prefs, setPrefs };
}
function useTheme(mode: Mode, appearance?: string) {
  const sys = useColorScheme(); const dark = appearance === 'dark' ? true : appearance === 'light' ? false : sys === 'dark';
  const p = THEMES[mode] ?? THEMES.girl;
  return { dark, mode, accent: p.accent, g1: dark ? '#2A2234' : p.g1, g2: dark ? '#1D2030' : p.g2, bg: dark ? '#16161B' : '#FBF7F5', card: dark ? '#22222A' : '#FFFFFF', text: dark ? '#F4F2F7' : '#2D2A3A', sub: dark ? '#A29FB0' : '#8B8798', line: dark ? '#33333D' : '#EFE9EE', ink: '#3A3550' };
}
type T = ReturnType<typeof useTheme>;

type Kind = 'nurseL' | 'nurseR' | 'bottle' | 'pee' | 'poop' | 'pump' | 'sleep';
type Draft = { kind: Kind; at: string; end: string | null; oz: number | null; notes?: string | null; id?: string; table?: string; pick?: boolean; diaper?: boolean; feedType?: string | null; stoolColor?: string | null; stoolConsist?: string | null; stoolAmt?: string | null; blood?: boolean; peeAmt?: string | null; photoPath?: string | null };
const META: Record<Kind, { label: string; emoji: string; color: string; timed: boolean; grp: string }> = {
  nurseL: { label: 'Nurse L', emoji: '🤱', color: PAL.feed, timed: true, grp: 'nurse' },
  nurseR: { label: 'Nurse R', emoji: '🤱', color: PAL.feed, timed: true, grp: 'nurse' },
  bottle: { label: 'Bottle', emoji: '🍼', color: PAL.peach, timed: false, grp: 'bottle' },
  sleep: { label: 'Sleep', emoji: '😴', color: PAL.sleep, timed: true, grp: 'sleep' },
  pee: { label: 'Pee', emoji: '💧', color: PAL.pee, timed: false, grp: 'pee' },
  poop: { label: 'Poop', emoji: '💩', color: PAL.poop, timed: false, grp: 'poop' },
  pump: { label: 'Pump', emoji: '🥛', color: PAL.pump, timed: true, grp: 'pump' },
};
const TILES: Kind[] = ['nurseL', 'nurseR', 'bottle', 'sleep', 'pee', 'poop', 'pump'];
const FEEDS: Kind[] = ['nurseL', 'nurseR', 'bottle'];

const STOOL_COLORS: [string, string][] = [['yellow', 'Yellow'], ['green', 'Green'], ['brown', 'Brown'], ['black', 'Black'], ['red', 'Red'], ['white', 'White / gray']];
const STOOL_CONSIST: [string, string][] = [['seedy', 'Soft / seedy'], ['pasty', 'Pasty'], ['runny', 'Runny / watery'], ['hard', 'Hard / pebbly']];
const SIZES: [string, string][] = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
const PEE_AMTS: [string, string][] = [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']];
const FEED_TYPES: [string, string][] = [['formula', 'Formula'], ['breast_milk', 'Breast milk'], ['mixed', 'Mixed']];
const LBL: Record<string, string> = { yellow: 'Yellow', green: 'Green', brown: 'Brown', black: 'Black', red: 'Red', white: 'White/gray', seedy: 'Soft/seedy', pasty: 'Pasty', runny: 'Runny', hard: 'Hard/pebbly', small: 'Small', medium: 'Medium', normal: 'Normal', large: 'Large', formula: 'Formula', breast_milk: 'Breast milk', mixed: 'Mixed' };
const extra = (e: Draft) => {
  const p: (string | null | undefined | false)[] = [];
  if (e.kind === 'bottle') p.push(e.feedType && LBL[e.feedType]);
  if (e.kind === 'poop') { p.push(e.stoolColor && e.stoolColor.split(',').map((c) => LBL[c] ?? c).join(' + ')); p.push(e.stoolConsist && LBL[e.stoolConsist]); p.push(e.stoolAmt && LBL[e.stoolAmt]); p.push(e.blood ? 'blood/mucus' : null); }
  if (e.kind === 'pee') p.push(e.peeAmt && LBL[e.peeAmt]);
  return p.filter(Boolean).join(' · ');
};
const COLOR_NOTES: Record<string, string> = {
  red: 'Red stool is worth mentioning to your pediatrician.',
  white: 'White or gray stool is worth a call to your pediatrician, especially if it happens more than once.',
  black: 'Black, tarry stool is normal in the first days after birth. After that, mention it to your pediatrician.',
};

const ML = 29.5735;
const toOz = (v: number, u: Unit) => (u === 'ml' ? v / ML : v);
const fmtAmt = (oz: number, u: Unit) => (u === 'ml' ? `${Math.round(oz * ML)} ml` : `${Math.round(oz * 10) / 10} oz`);
const numText = (oz: number, u: Unit) => (u === 'ml' ? String(Math.round(oz * ML)) : String(Math.round(oz * 10) / 10));
const fmtOzTotal = (oz: number) => `${Math.round(oz * 10) / 10} oz`;
const fmtMlSub = (oz: number) => `${Math.round(oz * ML)} ml`;

const mins = (a: string, b: string | null) => Math.max(0, Math.round(((b ? +new Date(b) : Date.now()) - +new Date(a)) / 60000));
const fmtDur = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);
const ago = (iso: string) => (mins(iso, null) < 1 ? 'just now' : `${fmtDur(mins(iso, null))} ago`);
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const tap = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
const isActive = (e: Draft) => META[e.kind].timed && !e.end && Date.now() - +new Date(e.at) < (e.kind === 'sleep' ? 18 : 4) * 3600000;
const detail = (e: Draft, u: Unit) => {
  const p: string[] = [];
  if (e.oz != null) p.push(fmtAmt(e.oz, u));
  if (META[e.kind].timed) { if (e.end) { const m = mins(e.at, e.end); if (m > 0) p.push(fmtDur(m)); } else if (isActive(e)) p.push('running'); }
  return p.join(' · ');
};
const dayStart8 = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return +d;
};
const dayLabel = (d: Date) => {
  const n = new Date(); const y = new Date(); y.setDate(n.getDate() - 1);
  if (d.toDateString() === n.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long' });
};
const partOfDay = (h: number) => (h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 21 ? 'evening' : 'overnight');

function toRow(kind: Kind, base: any, at: string, end: string | null, oz: number | null, x: Partial<Draft> = {}): { table: string; row: any } {
  const n = x.notes && x.notes.trim() ? x.notes.trim() : null;
  const ph = x.photoPath ?? null;
  if (kind === 'bottle') return { table: 'feedings', row: { ...base, kind: 'bottle', amount_oz: oz, started_at: at, notes: n, photo_path: ph, feed_type: x.feedType ?? null } };
  if (kind === 'nurseL' || kind === 'nurseR') return { table: 'feedings', row: { ...base, kind: 'breast', side: kind === 'nurseL' ? 'left' : 'right', started_at: at, ended_at: end, notes: n, photo_path: ph, feed_type: 'breast_milk' } };
  if (kind === 'pee') return { table: 'diapers', row: { ...base, kind: 'pee', logged_at: at, notes: n, photo_path: ph, pee_amount: x.peeAmt ?? null } };
  if (kind === 'poop') return { table: 'diapers', row: { ...base, kind: 'poop', logged_at: at, notes: n, photo_path: ph, stool_color: x.stoolColor ?? null, stool_consistency: x.stoolConsist ?? null, stool_amount: x.stoolAmt ?? null, blood_or_mucus: !!x.blood } };
  if (kind === 'pump') return { table: 'pumpings', row: { family_id: base.family_id, side: 'both', amount_oz: oz, started_at: at, ended_at: end, notes: n, photo_path: ph } };
  return { table: 'sleeps', row: { ...base, started_at: at, ended_at: end, notes: n, photo_path: ph } };
}

function useLogs(familyId: string | null) {
  const [entries, setEntries] = useState<Draft[]>([]);
  const load = useCallback(async () => {
    if (!familyId) return;
    const since = new Date(Date.now() - 3 * 86400000).toISOString();
    const [f, d, p, z] = await Promise.all([
      supabase.from('feedings').select('*').eq('family_id', familyId).gte('started_at', since),
      supabase.from('diapers').select('*').eq('family_id', familyId).gte('logged_at', since),
      supabase.from('pumpings').select('*').eq('family_id', familyId).gte('started_at', since),
      supabase.from('sleeps').select('*').eq('family_id', familyId).gte('started_at', since),
    ]);
    const out: Draft[] = [];
    (f.data ?? []).forEach((x: any) => out.push({ table: 'feedings', id: x.id, kind: x.kind === 'bottle' ? 'bottle' : x.side === 'right' ? 'nurseR' : 'nurseL', at: x.started_at, end: x.ended_at, oz: x.amount_oz == null ? null : Number(x.amount_oz), notes: x.notes ?? null, photoPath: x.photo_path ?? null, feedType: x.feed_type ?? null }));
    (d.data ?? []).forEach((x: any) => out.push({ table: 'diapers', id: x.id, kind: x.kind === 'pee' ? 'pee' : 'poop', at: x.logged_at, end: null, oz: null, notes: x.notes ?? null, photoPath: x.photo_path ?? null, stoolColor: x.stool_color ?? null, stoolConsist: x.stool_consistency ?? null, stoolAmt: x.stool_amount ?? null, blood: !!x.blood_or_mucus, peeAmt: x.pee_amount ?? null }));
    (p.data ?? []).forEach((x: any) => out.push({ table: 'pumpings', id: x.id, kind: 'pump', at: x.started_at, end: x.ended_at, oz: x.amount_oz == null ? null : Number(x.amount_oz), notes: x.notes ?? null, photoPath: x.photo_path ?? null }));
    (z.data ?? []).forEach((x: any) => out.push({ table: 'sleeps', id: x.id, kind: 'sleep', at: x.started_at, end: x.ended_at, oz: null, notes: x.notes ?? null, photoPath: x.photo_path ?? null }));
    out.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    setEntries(out);
  }, [familyId]);
  useEffect(() => { load(); const i = setInterval(load, 20000); return () => clearInterval(i); }, [load]);
  return { entries, load };
}

async function ensurePermission() {
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) perm = await Notifications.requestPermissionsAsync();
  return perm.granted;
}

async function syncNotifications(familyId: string) {
  try {
    if (!(await ensurePermission())) return;
    const { data } = await supabase.from('schedule_items').select('id,title,starts_at,remind_minutes_before').eq('family_id', familyId).gte('starts_at', new Date().toISOString()).order('starts_at').limit(50);
    const all = await Notifications.getAllScheduledNotificationsAsync();
    for (const n of all) if (n.identifier.startsWith('sched-')) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    for (const i of data ?? []) {
      const lead = i.remind_minutes_before ?? 10;
      const d = new Date(+new Date(i.starts_at) - lead * 60000);
      if (+d > Date.now()) {
        await Notifications.scheduleNotificationAsync({
          identifier: `sched-${i.id}`,
          content: { title: 'Newborn Rhythm', body: lead ? `${i.title} in ${lead} min` : i.title },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: d },
        });
      }
    }
  } catch {}
}

type FeedCfg = { on: boolean; hours: number; lead: number; alarm: boolean; snooze: number; smart?: boolean; timeOfDayInitialized?: boolean; blocks?: Record<string, number> };
const FEED_DEFAULT: FeedCfg = { on: true, hours: 3, lead: 15, alarm: true, snooze: 10 };
function useFeedCfg() {
  const [cfg, setCfg] = useState<FeedCfg>(normalize(FEED_DEFAULT));
  useEffect(() => { AsyncStorage.getItem('feed_cfg').then((v) => { if (v) setCfg(normalize({ ...FEED_DEFAULT, ...JSON.parse(v) })); }).catch(() => {}); }, []);
  const update = (c: FeedCfg) => { const next = normalize(c); setCfg(next); AsyncStorage.setItem('feed_cfg', JSON.stringify(next)).catch(() => {}); };
  return { cfg, update };
}

// Signs this phone out. Reminders are cancelled first so a signed-out phone stops getting feed alerts.
// A global sign-out needs the network; if it fails (offline), this phone is still signed out locally.
async function endSession() {
  try { await Notifications.cancelAllScheduledNotificationsAsync(); } catch {}
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: 'local' });
}

const REPEAT_IDS = ['next-feed-r1', 'next-feed-r2', 'next-feed-r3'];
const clearRepeats = async () => { for (const id of REPEAT_IDS) { try { await Notifications.cancelScheduledNotificationAsync(id); } catch {} } };
const clearFeedNotes = async () => {
  for (const id of ['next-feed', 'next-feed-prep', 'next-feed-snooze', ...REPEAT_IDS]) { try { await Notifications.cancelScheduledNotificationAsync(id); } catch {} }
};
const dateTrigger = (d: Date): any => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date: d });

async function scheduleFeed(cfg: FeedCfg, lastStart: string | null, babyName: string) {
  try {
    await clearFeedNotes();
    if (!cfg.on || !lastStart) return;
    const hours = hoursFor(cfg, new Date(lastStart));
    const when = new Date(+new Date(lastStart) + hours * 3600000);
    if (+when <= Date.now()) return;
    if (!(await ensurePermission())) return;
    if (cfg.lead > 0) {
      const prep = new Date(+when - cfg.lead * 60000);
      if (+prep > Date.now()) {
        await Notifications.scheduleNotificationAsync({
          identifier: 'next-feed-prep',
          content: { title: 'Heads up', body: `${babyName}'s next feed is in about ${cfg.lead} minutes. Time to get ready.`, sound: 'default' },
          trigger: dateTrigger(prep),
        });
      }
    }
    await Notifications.scheduleNotificationAsync({
      identifier: 'next-feed',
      content: { title: 'Feeding time', body: `${babyName} is due for a feed (${hours}h since the last one started).`, categoryIdentifier: 'feed', interruptionLevel: 'timeSensitive', sound: 'default' } as any,
      trigger: dateTrigger(when),
    });
    if (cfg.alarm) {
      for (let i = 0; i < REPEAT_IDS.length; i++) {
        await Notifications.scheduleNotificationAsync({
          identifier: REPEAT_IDS[i],
          content: { title: 'Feeding time', body: `${babyName} is still due for a feed. Open the app to stop these reminders.`, categoryIdentifier: 'feed', interruptionLevel: 'timeSensitive', sound: 'default' } as any,
          trigger: dateTrigger(new Date(+when + (i + 1) * 2 * 60000)),
        });
      }
    }
  } catch {}
}

const TAB_C: Record<string, string> = { Milestones: '#E5B54B', Schedule: '#5B9BE8', Reports: '#9B7FE0', Settings: '#E5A06B' };
const TABS = [
  { k: 'Today', on: 'home', off: 'home-outline' },
  { k: 'Schedule', on: 'calendar', off: 'calendar-outline' },
  // Community tab is parked (hidden). To bring it back, add { k: 'Community', on: 'people', off: 'people-outline' } to this list.
  { k: 'Reports', on: 'bar-chart', off: 'bar-chart-outline' },
  { k: 'Milestones', on: 'trophy', off: 'trophy-outline' },
  { k: 'Settings', on: 'settings', off: 'settings-outline' },
];

export default function App() {
  const { prefs, setPrefs } = usePrefs();
  const t = useTheme(prefs.mode, prefs.appearance);
  
  const [fontsLoaded, fontError] = useFonts({ Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold });
  const [session, setSession] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [baby, setBaby] = useState<any>(null);
  const [tab, setTab] = useState('Today');
  const [fbOpen, setFbOpen] = useState(false);
  const [fbMenu, setFbMenu] = useState(false);
  const [fbMode, setFbMode] = useState("ask");
  const fabY = useRef(new Animated.Value(112)).current;
  useEffect(() => { Animated.spring(fabY, { toValue: tab === "Schedule" || tab === "Reports" ? 190 : 112, useNativeDriver: false, speed: 14, bounciness: 6 }).start(); }, [tab]);
  const drag = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  useEffect(() => { drag.setValue(prefs.fab ? { x: prefs.fab.x, y: prefs.fab.y } : { x: 0, y: 0 }); }, [prefs.fab?.x, prefs.fab?.y]);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const setPrefsRef = useRef(setPrefs); setPrefsRef.current = setPrefs;
  const dg = useRef({ on: false, cancel: false, timer: null as any, bx: 0, by: 0, x: 0, y: 0 }).current;
  const clampFab = (x: number, y: number) => { const { width: W, height: H } = Dimensions.get('window'); const b = (fabY as any).__getValue(); return { x: Math.max(-(W - 14 - 46 - 8), Math.min(6, x)), y: Math.max(-(H - b - 46 - 90), Math.min(b - 92, y)) }; };
  const pinFab = () => {
    dg.on = false;
    if (Math.hypot(dg.x, dg.y) < 80) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: false, speed: 20, bounciness: 8 }).start(() => {
        setPrefsRef.current({ ...prefsRef.current, fab: null });
      });
      return;
    }
    setPrefsRef.current({ ...prefsRef.current, fab: { x: dg.x, y: dg.y } });
  };
  const fabPan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      dg.on = false; dg.cancel = false;
      const cur = (drag as any).__getValue(); dg.bx = cur.x; dg.by = cur.y; dg.x = cur.x; dg.y = cur.y;
      clearTimeout(dg.timer);
      dg.timer = setTimeout(() => { dg.on = true; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); }, 350);
    },
    onPanResponderMove: (_e, g) => {
      if (!dg.on) { if (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8) { clearTimeout(dg.timer); dg.cancel = true; } return; }
      const c = clampFab(dg.bx + g.dx, dg.by + g.dy); dg.x = c.x; dg.y = c.y; drag.setValue(c);
    },
    onPanResponderRelease: () => {
      clearTimeout(dg.timer);
      if (dg.on) { pinFab(); return; }
      if (!dg.cancel) { tap(); setFbMenu((v: boolean) => !v); }
    },
    onPanResponderTerminate: () => { clearTimeout(dg.timer); if (dg.on) pinFab(); },
  })).current;
  const { cfg: feed, update: setFeed } = useFeedCfg();
  const { entries, load } = useLogs(familyId && baby ? familyId : null);
  const lastFeedAt = entries.find((e) => FEEDS.includes(e.kind))?.at ?? null;
  const photoUri = usePhoto(baby?.photo_path);
  const feedRef = useRef(feed);
  feedRef.current = feed;
  const nameRef = useRef('Baby');
  nameRef.current = baby?.name ?? 'Baby';

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => { setSession(s); if (e === 'SIGNED_OUT') setTab('Today'); });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    Notifications.setNotificationCategoryAsync('feed', [
      { identifier: 'snooze', buttonTitle: 'Snooze', options: { opensAppToForeground: false } },
      { identifier: 'open', buttonTitle: 'Open app', options: { opensAppToForeground: true } },
    ]).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(async (r) => {
      if (r.actionIdentifier !== 'snooze') return;
      try {
        await clearRepeats();
        const m = feedRef.current.snooze || 10;
        await Notifications.cancelScheduledNotificationAsync('next-feed-snooze');
        await Notifications.scheduleNotificationAsync({
          identifier: 'next-feed-snooze',
          content: { title: 'Feeding time', body: `${nameRef.current} is still due for a feed (snoozed ${m} min).`, categoryIdentifier: 'feed', interruptionLevel: 'timeSensitive', sound: 'default' } as any,
          trigger: dateTrigger(new Date(Date.now() + m * 60000)),
        });
      } catch {}
    });
    const app = AppState.addEventListener('change', (st) => { if (st === 'active') clearRepeats(); });
    const rec = Notifications.addNotificationReceivedListener(() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); });
    return () => { sub.remove(); app.remove(); rec.remove(); };
  }, []);

  const loadFamily = useCallback(async () => {
    if (!session) { setFamilyId(null); setBaby(null); return; }
    const { data: m } = await supabase.from('family_members').select('family_id').limit(1);
    const fid = m?.[0]?.family_id ?? null;
    setFamilyId(fid);
    if (fid) {
      const { data: b } = await supabase.from('babies').select('id,name,birth_date,photo_path').eq('family_id', fid).limit(1);
      setBaby(b?.[0] ?? null);
    }
  }, [session]);
  useEffect(() => { loadFamily(); }, [loadFamily]);
  useEffect(() => { if (familyId && baby) syncNotifications(familyId); }, [familyId, baby?.id]);
  useEffect(() => { if (baby) scheduleFeed(feed, lastFeedAt, baby.name); }, [lastFeedAt, feed.on, feed.hours, feed.lead, feed.alarm, feed.smart, JSON.stringify(feed.blocks), baby?.name]);

  if (!ready || !(fontsLoaded || fontError)) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!session) return <AuthWithReset t={t}><Auth t={t} /></AuthWithReset>;
  if (!familyId || !baby) return <Setup t={t} familyId={familyId} onDone={loadFamily} />;
  const openFeedback = () => setFbOpen(true);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        {tab !== 'Today' && <LinearGradient pointerEvents="none" colors={[t.g1, t.g2, t.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 230 }} />}
        {tab === 'Today' && <Today t={t} familyId={familyId} baby={baby} photoUri={photoUri} entries={entries} reload={load} onChange={loadFamily} feed={feed} prefs={prefs} setPrefs={setPrefs} />}
        {tab === 'Schedule' && <Schedule t={t} familyId={familyId} babyId={baby.id} sync={() => syncNotifications(familyId)} feed={feed} setFeed={setFeed} />}
        {tab === 'Community' && <Community t={t} />}
        {tab === 'Reports' && <ReportsTab t={t} familyId={familyId} />}
        {tab === 'Milestones' && <Milestones t={t} familyId={familyId} baby={baby} />}
        {tab === 'Settings' && <Settings t={t} familyId={familyId} baby={baby} photoUri={photoUri} onChange={loadFamily} feed={feed} setFeed={setFeed} prefs={prefs} setPrefs={setPrefs} />}
      </View>
      {fbMenu && (
        <Animated.View style={{ position: 'absolute', bottom: fabY, left: 14, right: 68, height: 46, transform: [{ translateY: drag.y }], borderRadius: 23, flexDirection: 'row', backgroundColor: t.card, borderWidth: 1, borderColor: t.line, padding: 3, zIndex: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}>
          {([['ask', 'Ask', 'chatbubble-ellipses'], ['feedback', 'Feedback', 'create']] as [string, string, string][]).map(([k, l, ic]) => (
            <Pressable key={k} onPress={() => { tap(); setFbMode(k); setFbMenu(false); setFbOpen(true); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: t.accent + '26', marginHorizontal: 2 }}>
              <Ionicons name={ic as any} size={18} color={t.accent} style={{ marginRight: 6 }} />
              <Text style={{ color: t.accent, fontFamily: F.heavy, fontSize: 16 }}>{l}</Text>
            </Pressable>
          ))}
        </Animated.View>
      )}
      <Animated.View {...fabPan.panHandlers} style={{ position: 'absolute', right: 14, bottom: fabY, zIndex: 20, transform: drag.getTranslateTransform() }}>
      <View pointerEvents="none" style={[s.fab, { backgroundColor: t.card, borderColor: t.line, position: 'relative', right: 0, bottom: 0 }]}>
        <Ionicons name={fbMenu ? 'close' : 'chatbox-ellipses-outline'} size={20} color={t.accent} />
      </View>
      </Animated.View>
      <View style={[s.tabbar, { backgroundColor: t.card }]}>
        {TABS.map((x) => {
          const on = tab === x.k;
          return (
            <Pressable key={x.k} style={[s.tab, on ? { backgroundColor: (TAB_C[x.k] ?? t.accent) + '26' } : null]} onPress={() => { tap(); setTab(x.k); }}>
              <Ionicons name={(on ? x.on : x.off) as any} size={23} color={on ? (TAB_C[x.k] ?? t.accent) : t.sub} />
              <Text style={{ color: on ? (TAB_C[x.k] ?? t.accent) : t.sub, fontSize: 10, marginTop: 2, fontFamily: on ? F.bold : F.semi }}>{x.k}</Text>
            </Pressable>
          );
        })}
      </View>
      <NamePrompt t={t} familyId={familyId} />
      {fbOpen && <FeedbackModal t={t} familyId={familyId} screen={tab} initial={fbMode} entries={entries} baby={baby} reload={load} onClose={() => setFbOpen(false)} />}
    </SafeAreaView>
  );
}

const Btn = ({ t, label, onPress, soft, danger }: any) => (
  <Pressable onPress={onPress} style={({ pressed }) => ({ backgroundColor: danger ? '#F4B6B6' : soft ? t.line : t.accent, padding: 14, borderRadius: 16, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ color: danger ? '#5A1F1F' : soft ? t.text : '#fff', fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
  </Pressable>
);
const Chip = ({ t, label, on, onPress }: any) => (
  <Pressable onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, marginBottom: 8, backgroundColor: on ? t.accent : t.line }}>
    <Text style={{ color: on ? '#fff' : t.text, fontFamily: F.bold }}>{label}</Text>
  </Pressable>
);
const Card = ({ t, children, style, onPress }: any) => (onPress ? <Pressable onPress={onPress} style={[s.card, { backgroundColor: t.card }, style]}>{children}</Pressable> : <View style={[s.card, { backgroundColor: t.card }, style]}>{children}</View>);
const Input = ({ t, style, ...p }: any) => <TextInput placeholderTextColor={t.sub} {...p} style={[s.input, { backgroundColor: t.card, color: t.text }, style]} />;
const KB = { automaticallyAdjustKeyboardInsets: true, keyboardShouldPersistTaps: 'handled' as const, keyboardDismissMode: 'interactive' as const };
const Label = ({ t, children, hint }: any) => (
  <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 6, marginBottom: 8 }}>
    <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase' }}>{children}</Text>
    {hint ? <Text style={{ color: t.sub, fontSize: 12 }}>{hint}</Text> : null}
  </View>
);
function Opts({ t, items, value, onChange }: any) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {items.map(([k, l]: [string, string]) => <Chip key={k} t={t} label={l} on={value === k} onPress={() => onChange(value === k ? null : k)} />)}
    </View>
  );
}

function Empty({ t, emoji, title, body }: any) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 17, marginTop: 8 }}>{title}</Text>
      <Text style={{ color: t.sub, textAlign: 'center', marginTop: 4 }}>{body}</Text>
    </View>
  );
}

function Press({ onPress, onLongPress, style, children }: any) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (n: number) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: 8 }).start();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={450} onPressIn={() => to(0.92)} onPressOut={() => to(1)} style={style}>
      <Animated.View style={{ transform: [{ scale: v }], width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>{children}</Animated.View>
    </Pressable>
  );
}

const SCREEN_W = Dimensions.get('window').width;
function SwipeRow({ children, onDelete }: any) {
  const x = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => { if (!busy.current) x.setValue(Math.min(0, g.dx)); },
    onPanResponderRelease: (_e, g) => {
      if (busy.current) return;
      if (g.dx < -SCREEN_W * 0.35 || (g.vx < -0.9 && g.dx < -60)) {
        busy.current = true;
        Animated.timing(x, { toValue: -SCREEN_W, duration: 160, useNativeDriver: true }).start(() => {
          onDelete();
          x.setValue(0);
          busy.current = false;
        });
      } else {
        Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4 }).start();
      }
    },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  const bgOpacity = x.interpolate({ inputRange: [-60, -10, 0], outputRange: [1, 0.6, 0], extrapolate: 'clamp' });
  return (
    <View style={{ marginBottom: 8 }}>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 18, backgroundColor: '#E5484D', opacity: bgOpacity, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 22 }}>
        <Ionicons name="trash" size={24} color="#fff" />
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
    </View>
  );
}

function Pulse({ children, style }: any) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 1100, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 1100, useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[style, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) }], opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.92] }) }]}>{children}</Animated.View>;
}

function Ring({ size = 64, progress = 0, color, track, children }: any) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - p)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      {children}
    </View>
  );
}

function Confetti({ onDone }: any) {
  const items = useRef(Array.from({ length: 28 }, (_, i) => ({ x: Math.random() * 90, delay: Math.random() * 500, v: new Animated.Value(0), e: ['🎉', '✨', '💖', '⭐', '🎈'][i % 5] }))).current;
  useEffect(() => {
    Animated.parallel(items.map((it) => Animated.timing(it.v, { toValue: 1, duration: 2000, delay: it.delay, useNativeDriver: true }))).start(() => onDone && onDone());
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {items.map((it, i) => (
        <Animated.Text key={i} style={{ position: 'absolute', left: `${it.x}%`, top: 0, fontSize: 24, opacity: it.v.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: it.v.interpolate({ inputRange: [0, 1], outputRange: [-30, 650] }) }] }}>{it.e}</Animated.Text>
      ))}
    </View>
  );
}

function Auth({ t }: { t: T }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [signup, setSignup] = useState(false);
  const go = async () => {
    if (signup) {
      const { data, error } = await supabase.auth.signUp({ email, password: pw });
      if (error) Alert.alert('Sign up', error.message);
      else if (!data.session) Alert.alert('Almost there', 'Tap "Have an account? Sign in" and use the same email and password.');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      if (error) Alert.alert('Sign in', error.message);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <LinearGradient colors={[t.g1, t.g2, t.bg]} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView {...KB} contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center' }}>
          <Text style={{ fontSize: 60, textAlign: 'center' }}>🌙</Text>
          <Text style={[s.h1, { color: t.text, textAlign: 'center' }]}>Newborn Rhythm</Text>
          <Text style={{ color: t.sub, textAlign: 'center', marginBottom: 24 }}>Gentle tracking for the first months</Text>
          <Input t={t} placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <Input t={t} placeholder="Password" secureTextEntry value={pw} onChangeText={setPw} />
          <Btn t={t} label={signup ? 'Create account' : 'Sign in'} onPress={go} />
          <Pressable onPress={() => setSignup(!signup)}><Text style={{ color: t.accent, textAlign: 'center', marginTop: 16, fontFamily: F.bold }}>{signup ? 'Have an account? Sign in' : 'New here? Create account'}</Text></Pressable>
          <Text style={{ color: t.sub, textAlign: 'center', marginTop: 24, fontSize: 12 }}>Version {VERSION}</Text>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function Setup({ t, familyId, onDone }: any) {
  const [name, setName] = useState('');
  const [baby, setBaby] = useState('');
  const [code, setCode] = useState('');
  const create = async () => {
    const { data, error } = await supabase.rpc('create_family', { family_name: `${baby || 'Baby'}'s family`, parent_name: name });
    if (error) return Alert.alert('Error', error.message);
    await supabase.from('babies').insert({ family_id: data, name: baby || 'Baby' });
    onDone();
  };
  const join = async () => {
    const { error } = await supabase.rpc('join_family', { code: code.trim(), parent_name: name });
    if (error) return Alert.alert('Error', error.message);
    onDone();
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView {...KB} contentContainerStyle={{ padding: 24, paddingBottom: 160 }}>
        <Text style={[s.h1, { color: t.text }]}>Set up</Text>
        <Input t={t} placeholder="Your name" value={name} onChangeText={setName} />
        {familyId ? <Text style={{ color: t.sub, marginBottom: 10 }}>Your family exists. Add your baby to continue.</Text> : null}
        <Input t={t} placeholder="Baby's first name" value={baby} onChangeText={setBaby} />
        <Btn t={t} label="Start new family" onPress={create} />
        <Text style={{ color: t.sub, textAlign: 'center', marginVertical: 16 }}>or join your partner</Text>
        <Input t={t} placeholder="Invite code" autoCapitalize="none" value={code} onChangeText={setCode} />
        <Btn t={t} label="Join family" onPress={join} soft />
      </ScrollView>
    </SafeAreaView>
  );
}

function Elapsed({ since, style }: any) {
  const [, n] = useState(0);
  useEffect(() => { const i = setInterval(() => n((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  const sec = Math.max(0, Math.floor((Date.now() - +new Date(since)) / 1000));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), r = sec % 60;
  return <Text style={style}>{h > 0 ? `${h}:` : ''}{String(m).padStart(2, '0')}:{String(r).padStart(2, '0')}</Text>;
}

const FB_KINDS: [string, string][] = [['idea', '💡 Idea'], ['problem', '🐞 Problem'], ['love', '❤️ Love it']];
function FeedbackModalOld({ t, familyId, screen, onClose }: any) {
  const [kind, setKind] = useState('idea');
  const [msg, setMsg] = useState('');
  const [past, setPast] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.from('feedback').select('id,kind,message,author,status,created_at').eq('family_id', familyId).order('created_at', { ascending: false }).limit(15);
    setPast(data ?? []);
  }, [familyId]);
  useEffect(() => { load(); }, [load]);
  const send = async () => {
    if (!msg.trim()) return Alert.alert('Write a few words first');
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { data: m } = await supabase.from('family_members').select('display_name').eq('family_id', familyId).eq('user_id', u.user?.id ?? '').limit(1);
    const { error } = await supabase.from('feedback').insert({ family_id: familyId, kind, message: msg.trim(), author: m?.[0]?.display_name ?? null, screen, app_version: VERSION });
    setBusy(false);
    if (error) return Alert.alert('Error', error.message);
    tap(); setMsg(''); load(); Alert.alert('Thank you', 'Feedback saved.');
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView {...KB} style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 200 }}>
        <Text style={[s.h1, { color: t.text }]}>Feedback</Text>
        <Text style={{ color: t.sub, marginBottom: 12 }}>Ideas, problems, things you love. Both of you can add. Tell your assistant to check the feedback and it will be worked on.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{FB_KINDS.map(([k, l]) => <Chip key={k} t={t} label={l} on={kind === k} onPress={() => setKind(k)} />)}</View>
        <Input t={t} style={{ height: 120, textAlignVertical: 'top' }} multiline placeholder="What should change or stay the same?" value={msg} onChangeText={setMsg} />
        <Btn t={t} label={busy ? 'Sending...' : 'Send feedback'} onPress={send} />
        <View style={{ height: 10 }} />
        <Btn t={t} soft label="Close" onPress={onClose} />
        <Text style={[s.h2, { color: t.text }]}>Sent so far</Text>
        {past.map((p) => {
          const done = p.status === 'done';
          const kd = FB_KINDS.find((k) => k[0] === p.kind) ?? FB_KINDS[0];
          return (
            <Card key={p.id} t={t} style={done ? { borderLeftWidth: 6, borderLeftColor: '#3FB57A' } : null}>
              <Text style={{ color: t.text, lineHeight: 21 }}>{done ? '✅' : kd[1].split(' ')[0]}  {p.message}</Text>
              <Text style={{ color: done ? '#3FB57A' : t.sub, fontSize: 12, marginTop: 6, fontFamily: done ? F.bold : F.semi }}>{p.author ?? 'Someone'} · {ago(p.created_at)}{done ? ' · Done' : p.status !== 'new' ? ` · ${p.status}` : ''}</Text>
            </Card>
          );
        })}
        {past.length === 0 && <Empty t={t} emoji="💌" title="Nothing yet" body="Your first idea will show up here." />}
      </ScrollView>
    </Modal>
  );
}

function EntryModal({ familyId, t, draft, unit, onUnit, onClose, onSave: onSaveRaw, onDelete }: { familyId: string; t: T; draft: Draft | null; unit: Unit; onUnit: (u: Unit) => void; onClose: () => void; onSave: (d: Draft) => void; onDelete: (d: Draft) => void }) {
  const [kind, setKind] = useState<Kind>('bottle');
  const [at, setAt] = useState(new Date());
  const [dur, setDur] = useState('');
  const [amt, setAmt] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [feedType, setFeedType] = useState<string | null>(null);
  const [sColor, setSColor] = useState<string | null>(null);
  const [sCons, setSCons] = useState<string | null>(null);
  const [sAmt, setSAmt] = useState<string | null>(null);
  const [blood, setBlood] = useState(false);
  const [peeAmt, setPeeAmt] = useState<string | null>(null);
  const [addPee, setAddPee] = useState(false);
  const [addPoop, setAddPoop] = useState(false);
  const [both, setBoth] = useState(false);
  useEffect(() => {
    if (!draft) return;
    setKind(draft.kind); setAt(new Date(draft.at)); logTime('open ' + (draft.id ? 'edit ' : 'new ') + draft.kind + ' saved=' + draft.at);
    setDur(draft.end ? String(mins(draft.at, draft.end)) : ''); setAmt(draft.oz != null ? numText(draft.oz, unit) : '');
    setNote(draft.notes ?? ''); setPhoto(draft.photoPath ?? null); setFeedType(draft.feedType ?? null);
    setSColor(draft.stoolColor ?? null); setSCons(draft.stoolConsist ?? null); setSAmt(draft.stoolAmt ?? null);
    setBlood(!!draft.blood); setPeeAmt(draft.peeAmt ?? null); setAddPee(false); setAddPoop(false); setBoth(false);
  }, [draft?.id, draft?.at, draft?.kind]);
  if (!draft) return null;
  const editing = !!draft.id;
  const onSave = (x: Draft) => {
    onSaveRaw(x);
    if (!editing && both && x.kind === 'poop') onSaveRaw({ kind: 'pee', at: x.at, end: null, oz: null, notes: null, peeAmt });
    if (!editing && x.kind === 'bottle') {
      const more: Kind[] = [];
      if (addPee) more.push('pee');
      if (addPoop) more.push('poop');
      more.forEach((k) => onSaveRaw(k === 'pee' ? { kind: k, at: x.at, end: null, oz: null, notes: null, peeAmt } : { kind: k, at: x.at, end: null, oz: null, notes: null, stoolAmt: sAmt }));
    }
  };
  const m = META[kind];
  const switchUnit = (u: Unit) => {
    if (u === unit) return;
    const v = parseFloat(amt.replace(',', '.'));
    setAmt(isNaN(v) ? '' : numText(toOz(v, unit), u));
    onUnit(u);
  };
  const save = () => {
    const d = parseInt(dur, 10);
    logTime('save at=' + at.toLocaleString());
    const end = m.timed && d > 0 ? new Date(+at + d * 60000).toISOString() : m.timed && editing && draft.end ? at.toISOString() : null;
    const v = parseFloat(amt.replace(',', '.'));
    if (draft.photoPath && draft.photoPath !== photo) supabase.storage.from('baby-photos').remove([draft.photoPath]).catch(() => {}); // photo-clean
    onSave({
      ...draft, kind, at: at.toISOString(), end, notes: note.trim() ? note.trim() : null, photoPath: photo,
      oz: kind === 'bottle' || kind === 'pump' ? (isNaN(v) ? null : Math.round(toOz(v, unit) * 10000) / 10000) : null,
      feedType: kind === 'bottle' ? feedType : null,
      stoolColor: kind === 'poop' ? sColor : null, stoolConsist: kind === 'poop' ? sCons : null, stoolAmt: kind === 'poop' ? sAmt : null,
      blood: kind === 'poop' ? blood : false, peeAmt: kind === 'pee' ? peeAmt : null,
    });
  };
  const quick = unit === 'ml' ? [30, 60, 90, 120, 150] : [1, 2, 3, 4, 5];
  const warn = kind === 'poop' && sColor ? (sColor.split(',').map((c) => COLOR_NOTES[c]).filter(Boolean)[0] ?? null) : null;
  const sec = { color: t.sub, fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' as const, marginBottom: 8 };
  const startsTimer = !editing && m.timed && !(parseInt(dur, 10) > 0);
  const rowStyle = { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView {...KB} style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 200 }}>
        <View style={{ backgroundColor: m.color, borderRadius: 28, padding: 18, flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFFFFFAA', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}><Text style={{ fontSize: 32 }}>{m.emoji}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.h1, { color: t.ink, marginBottom: 0, fontSize: 26 }]}>{editing ? 'Edit details' : both ? 'Pee + Poop' : draft.pick ? 'New entry' : m.label}</Text>
            <Text style={{ color: t.ink, fontFamily: F.semi, opacity: 0.8 }}>{at.toLocaleDateString([], { month: 'short', day: 'numeric' })} · {clock(at.toISOString())}</Text>{both && !editing ? <Text style={{ color: t.ink, fontFamily: F.bold, marginTop: 2 }}>Saves 2 entries: 1 pee + 1 poop</Text> : null}
          </View>
        </View>

        {draft.diaper && !editing && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
            {(['pee', 'poop'] as Kind[]).map((dk) => <Chip key={dk} t={t} label={`${META[dk].emoji} ${META[dk].label}`} on={kind === dk && !both} onPress={() => { setKind(dk); setBoth(false); }} />)}
            <Chip t={t} label={'💧💩 Both'} on={both} onPress={() => { setKind('poop'); setBoth(true); }} />
          </View>
        )}

        {draft.pick && !editing && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 }}>
            {TILES.map((k) => <Chip key={k} t={t} label={`${META[k].emoji} ${META[k].label}`} on={kind === k} onPress={() => setKind(k)} />)}
          </View>
        )}

        <Card t={t}>
          <View style={rowStyle}>
            <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Date</Text>
            <DateField t={t} value={at} onChange={(d: Date) => { logTime('date picker ' + d.toLocaleString()); setAt((p: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), p.getHours(), p.getMinutes())); }} max={new Date()} />
          </View>
          <View style={[rowStyle, { marginTop: 10 }]}>
            <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Time</Text>
            <TimeWheel t={t} value={at} onChange={setAt} />
          </View>
        </Card>

        {kind === 'bottle' && !editing && (
          <Card t={t}>
            <Text style={sec}>Also log a diaper</Text>
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={() => { tap(); setAddPee(!addPee); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 16, marginRight: 8, marginBottom: 10, backgroundColor: addPee ? PAL.pee : t.line, borderWidth: 2, borderColor: addPee ? t.ink : 'transparent' }}><Text style={{ fontSize: 24 }}>💧</Text><Text style={{ color: addPee ? t.ink : t.text, fontFamily: F.bold, marginTop: 2 }}>Pee</Text></Pressable>
              <Pressable onPress={() => { tap(); setAddPoop(!addPoop); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: 16, marginBottom: 10, backgroundColor: addPoop ? PAL.poop : t.line, borderWidth: 2, borderColor: addPoop ? t.ink : 'transparent' }}><Text style={{ fontSize: 24 }}>💩</Text><Text style={{ color: addPoop ? t.ink : t.text, fontFamily: F.bold, marginTop: 2 }}>Poop</Text></Pressable>
            </View>
            {addPee ? (<View style={{ marginBottom: 8 }}><Text style={sec}>💧 Pee: how much</Text><Opts t={t} items={PEE_AMTS} value={peeAmt} onChange={setPeeAmt} /></View>) : null}
            {addPoop ? (<View style={{ marginBottom: 8 }}><Text style={sec}>💩 Poop: how much</Text><Opts t={t} items={SIZES} value={sAmt} onChange={setSAmt} /></View>) : null}
            <Text style={{ color: t.sub }}>Saved at the same time as the bottle. You can add more details later by editing it.</Text>
          </Card>
        )}

        {kind === 'bottle' && (
          <Card t={t}>
            <Text style={sec}>What was in the bottle</Text>
            <Opts t={t} items={FEED_TYPES} value={feedType} onChange={setFeedType} />
          </Card>
        )}

        {(kind === 'bottle' || kind === 'pump') && (
          <Card t={t}>
            <Text style={sec}>How much</Text>
            <View style={{ flexDirection: 'row' }}>
              <Chip t={t} label="ml" on={unit === 'ml'} onPress={() => switchUnit('ml')} />
              <Chip t={t} label="oz" on={unit === 'oz'} onPress={() => switchUnit('oz')} />
            </View>
            <Input t={t} style={{ fontSize: 34, textAlign: 'center', fontFamily: F.heavy, paddingVertical: 18, backgroundColor: t.line }} placeholder={unit === 'ml' ? '0 ml' : '0 oz'} keyboardType="decimal-pad" value={amt} onChangeText={setAmt} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {quick.map((q) => <Chip key={q} t={t} label={`${q} ${unit}`} on={amt === String(q)} onPress={() => setAmt(String(q))} />)}
            </View>
          </Card>
        )}

        {kind === 'poop' && (
          <View>
            <Card t={t}>
              <Text style={sec}>{both ? '💩 Poop: color' : 'Color'}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{STOOL_COLORS.map(([k, l]) => { const on = (sColor ?? '').split(',').includes(k); return <Chip key={k} t={t} label={l} on={on} onPress={() => { const cur = (sColor ?? '').split(',').filter(Boolean); const nx = on ? cur.filter((c) => c !== k) : [...cur, k]; setSColor(nx.length ? nx.join(',') : null); }} />; })}</View>
            </Card>
            {warn ? (
              <Card t={t} style={{ backgroundColor: PAL.peach, flexDirection: 'row' }}>
                <Text style={{ marginRight: 8 }}>⚠️</Text>
                <Text style={{ color: t.ink, flex: 1, lineHeight: 20 }}>{warn} This is for your records and is not a diagnosis.</Text>
              </Card>
            ) : null}
            <Card t={t}>
              <Text style={sec}>Consistency</Text>
              <Opts t={t} items={STOOL_CONSIST} value={sCons} onChange={setSCons} />
            </Card>
            <Card t={t}>
              <Text style={sec}>How much</Text>
              <Opts t={t} items={SIZES} value={sAmt} onChange={setSAmt} />
            </Card>
            <Card t={t}>
              <View style={rowStyle}>
                <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Blood or mucus seen</Text>
                <Switch value={blood} onValueChange={setBlood} trackColor={{ true: t.accent, false: t.line }} />
              </View>
            </Card>
          </View>
        )}

        {(kind === 'pee' || both) && (
          <Card t={t}>
            <Text style={sec}>{both ? '💧 Pee: how much' : 'How much'}</Text>
            <Opts t={t} items={PEE_AMTS} value={peeAmt} onChange={setPeeAmt} />
          </Card>
        )}

        {m.timed && (
          <Card t={t}>
            <Text style={sec}>How long</Text>
            <Input t={t} style={{ backgroundColor: t.line, marginBottom: 0 }} placeholder={editing ? 'Minutes' : 'Minutes (leave empty to start a running timer)'} keyboardType="number-pad" value={dur} onChangeText={setDur} />
          </Card>
        )}

        <Card t={t}>
          <Text style={sec}>Note</Text>
          <Input t={t} style={{ height: 90, textAlignVertical: 'top', backgroundColor: t.line, marginBottom: 0 }} multiline placeholder="Anything else to remember (optional)" value={note} onChangeText={setNote} />
          <LogPhoto t={t} familyId={familyId} path={photo} onChange={setPhoto} />
        </Card>
        <Btn t={t} label={startsTimer ? 'Start timer' : 'Save'} onPress={save} />
        <View style={{ height: 10 }} />
        <Btn t={t} label="Cancel" soft onPress={onClose} />
        {editing && <View style={{ marginTop: 10 }}><Btn t={t} label="Delete entry" danger onPress={() => Alert.alert('Delete this entry?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(draft) }])} /></View>}
      </ScrollView>
    </Modal>
  );
}

function Today({ t, familyId, baby, photoUri, entries, reload, feed, prefs, setPrefs, onChange }: any) {
  const [modal, setModal] = useState<Draft | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [totalFeeds, setTotalFeeds] = useState(0);
  const [party, setParty] = useState(false);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem('gone_ms').then((v) => { if (v) setGone(JSON.parse(v)); }).catch(() => {}); }, []);
  const dismiss = (k: string) => { const n = [...gone, k]; setGone(n); AsyncStorage.setItem('gone_ms', JSON.stringify(n)).catch(() => {}); };
  const [undo, setUndo] = useState<Draft | null>(null);
  const [profile, setProfile] = useState(false);
  const unit: Unit = prefs.unit;
  const base = { family_id: familyId, baby_id: baby.id };
  const [openTotal, setOpenTotal] = useState<string | null>(null);
  const active: Draft[] = entries.filter(isActive);
  const dayStart = Date.now() - 86400000;
  const last24 = entries.filter((e: Draft) => +new Date(e.at) >= dayStart);
  const lastFeed = entries.find((e: Draft) => FEEDS.includes(e.kind));
  const lastDiaper = entries.find((e: Draft) => e.kind === 'pee' || e.kind === 'poop');
  const sleepMin = entries.filter((e: Draft) => e.kind === 'sleep' && (e.end || isActive(e))).reduce((a: number, e: Draft) => a + Math.max(0, ((e.end ? +new Date(e.end) : Date.now()) - Math.max(+new Date(e.at), dayStart)) / 60000), 0);
  const feedHours = lastFeed ? hoursFor(feed, new Date(lastFeed.at)) : feed.hours;
  const nextAt = lastFeed ? +new Date(lastFeed.at) + feedHours * 3600000 : 0;
  const nextDiff = Math.round((nextAt - Date.now()) / 60000);
  const overdue = nextDiff < 0;
  const feedProgress = lastFeed ? (Date.now() - +new Date(lastFeed.at)) / (feedHours * 3600000) : 0;
  const since8 = dayStart8();
  const bottleOz = entries.filter((e: Draft) => e.kind === 'bottle' && +new Date(e.at) >= since8).reduce((a: number, e: Draft) => a + (e.oz ?? 0), 0);
  const pumpOz = entries.filter((e: Draft) => e.kind === 'pump' && +new Date(e.at) >= since8).reduce((a: number, e: Draft) => a + (e.oz ?? 0), 0);
  const detailItems: Draft[] = openTotal ? entries.filter((e: Draft) => e.kind === openTotal && (openTotal === 'sleep' ? (+new Date(e.end ?? e.at) >= dayStart || isActive(e)) : +new Date(e.at) >= since8)) : [];

  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const ageDays = baby.birth_date ? Math.max(0, Math.floor((Date.now() - +new Date(baby.birth_date + 'T12:00:00')) / 86400000)) : null;
  const ageTxt = ageDays == null ? '' : ageDays < 14 ? `${ageDays} days old` : ageDays < 70 ? `${Math.floor(ageDays / 7)} weeks old` : `${Math.floor(ageDays / 30.4)} months old`;

  const marks: { key: string; emoji: string; text: string }[] = [];
  if (ageDays != null) [7, 14, 30, 60, 90, 180, 365].forEach((d) => { if (ageDays >= d && ageDays <= d + 2) marks.push({ key: `age${d}`, emoji: '🎂', text: d === 7 ? 'One week old!' : `${d} days old!` }); });
  const reached = [100, 150, 250, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000].filter((m) => totalFeeds >= m).pop();
  if (reached) marks.push({ key: `feeds${reached}`, emoji: '🍼', text: `${reached} feeds logged. You're doing great!` });

  useEffect(() => {
    supabase.from('feedings').select('id', { count: 'exact', head: true }).eq('family_id', familyId).then(({ count }) => setTotalFeeds(count ?? 0));
  }, [familyId, entries.length]);
  useEffect(() => {
    if (!marks.length) return;
    AsyncStorage.getItem('seen_ms').then((v) => {
      const seen: string[] = v ? JSON.parse(v) : [];
      const fresh = marks.filter((m) => !seen.includes(m.key));
      if (fresh.length) { setParty(true); AsyncStorage.setItem('seen_ms', JSON.stringify([...seen, ...fresh.map((m) => m.key)])).catch(() => {}); }
    }).catch(() => {});
  }, [marks.map((m) => m.key).join(',')]);
  useEffect(() => {
    if (!undo) return;
    const id = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(id);
  }, [undo]);

  const groups: { title: string; items: Draft[] }[] = [];
  entries.slice(0, 30).forEach((e: Draft) => {
    const d = new Date(e.at);
    const title = `${dayLabel(d)} · ${partOfDay(d.getHours())}`;
    const g = groups[groups.length - 1];
    if (g && g.title === title) g.items.push(e); else groups.push({ title, items: [e] });
  });

  const stop = async (e: Draft) => {
    tap();
    const end = new Date().toISOString();
    const { error } = await supabase.from(e.table!).update({ ended_at: end }).eq('id', e.id!);
    if (error) Alert.alert('Error', error.message);
    await reload();
    if (e.kind === 'pump') setModal({ ...e, end });
  };
  const start = async (k: Kind) => {
    const now = new Date().toISOString();
    for (const o of active.filter((e) => META[e.kind].grp === META[k].grp)) await supabase.from(o.table!).update({ ended_at: now }).eq('id', o.id!);
    const r = toRow(k, base, now, null, null);
    const { error } = await supabase.from(r.table).insert(r.row);
    if (error) Alert.alert('Error', error.message);
    await reload();
  };
  const press = (k: Kind) => {
    tap();
    const a = META[k].timed ? active.find((e) => e.kind === k) : undefined;
    if (a) return stop(a);
    setModal({ kind: k, at: new Date().toISOString(), end: null, oz: null, notes: null });
  };
  const onSave = async (d: Draft) => {
    if (!d.id && META[d.kind].timed && !d.end) {
      const now = new Date().toISOString();
      for (const o of active.filter((e) => META[e.kind].grp === META[d.kind].grp)) await supabase.from(o.table!).update({ ended_at: now }).eq('id', o.id!);
    }
    const r = toRow(d.kind, base, d.at, d.end, d.oz, d);
    const { error } = d.id ? await supabase.from(r.table).update(r.row).eq('id', d.id) : await supabase.from(r.table).insert(r.row);
    if (error) Alert.alert('Error', error.message);
    setModal(null); reload();
  };
  const removeEntry = async (d: Draft) => {
    const { error } = await supabase.from(d.table!).delete().eq('id', d.id!);
    if (error) return Alert.alert('Error', error.message);
    tap(); setModal(null); setUndo(d); reload();
  };
  const doUndo = async () => {
    if (!undo) return;
    const r = toRow(undo.kind, base, undo.at, undo.end, undo.oz, undo);
    const { error } = await supabase.from(r.table).insert(r.row);
    if (error) Alert.alert('Error', error.message);
    setUndo(null); reload();
  };
  const track = t.dark ? '#ffffff22' : '#00000012';

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={[t.g1, t.g2, t.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 340 }} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 150 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ marginRight: 12 }}><Avatar uri={photoUri} size={60} t={t} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.sub, fontFamily: F.semi }}>{hr >= 6 && hr < 18 ? '☀️' : '🌙'} {greet}</Text>
            <Pressable onPress={() => { tap(); setProfile(true); }} hitSlop={8} style={{ flexDirection: "row", alignItems: "center" }}><Text style={[s.h1, { color: t.text, marginBottom: 0 }]}>{baby.name}</Text><Ionicons name="chevron-forward" size={22} color={t.accent} style={{ marginLeft: 4 }} /></Pressable>
            <Text style={{ color: t.sub, fontFamily: F.semi }}>{ageTxt ? `${ageTxt} · ` : ''}{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
            <WeatherChip t={t} F={F} />
          </View>
        </View>

        {marks.filter((m) => !gone.includes(m.key)).map((m) => {
          const note = m.key.startsWith('age') && baby.birth_date ? currentAgeNote(baby.birth_date + 'T12:00:00')?.body : null;
          return (
            <Card key={m.key} t={t} style={{ backgroundColor: t.accent + '22', flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 30, marginRight: 12 }}>{m.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontFamily: F.bold }}>{m.text}</Text>
                {note ? <Text style={{ color: t.sub, fontSize: 13, marginTop: 4 }}>{note}</Text> : null}
              </View>
              <Pressable onPress={() => { tap(); dismiss(m.key); }} hitSlop={12}>
                <Ionicons name="close" size={20} color={t.sub} />
              </Pressable>
            </Card>
          );
        })}

        {active.map((e, i) => (
          <Pulse key={(e.id ?? '') + i} style={[s.card, { backgroundColor: META[e.kind].color, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
            <View>
              <Text style={{ color: t.ink, fontFamily: F.bold }}>{META[e.kind].emoji} {META[e.kind].label}</Text>
              <Elapsed since={e.at} style={{ color: t.ink, fontSize: 36, fontFamily: F.heavy, fontVariant: ['tabular-nums'] }} />
            </View>
            <View style={{ gap: 8 }}>
              {META[e.kind].grp === 'nurse' && (
                <Pressable onPress={() => { tap(); start(e.kind === 'nurseL' ? 'nurseR' : 'nurseL'); }} style={s.pill}><Text style={{ color: t.ink, fontFamily: F.bold }}>Switch side</Text></Pressable>
              )}
              <Pressable onPress={() => stop(e)} style={[s.pill, { backgroundColor: t.ink }]}><Text style={{ color: '#fff', fontFamily: F.bold }}>{e.kind === 'sleep' ? 'Wake up' : 'Stop'}</Text></Pressable>
            </View>
          </Pulse>
        ))}

        

        <Label t={t} hint="Information only">Right now</Label>

        {feed.on && lastFeed ? (
          <Card t={t} onPress={overdue ? () => { tap(); setModal({ kind: 'bottle', at: new Date().toISOString(), end: null, oz: null, pick: true }); } : undefined} style={[{ flexDirection: 'row', alignItems: 'center', borderLeftWidth: 6, borderLeftColor: overdue ? '#E58A5B' : t.accent }, overdue ? { backgroundColor: PAL.peach } : null]}>
            <Ring size={64} progress={feedProgress} color={overdue ? '#E58A5B' : t.accent} track={track}>
              <Text style={{ fontSize: 22 }}>{overdue ? '⏰' : '🍼'}</Text>
            </Ring>
            <View style={{ marginLeft: 14, flex: 1 }}>
              <Text style={{ color: overdue ? t.ink : t.sub, fontSize: 12 }}>{overdue ? 'Tap to log a feed' : `Next reminder (${feedHours}h from the feed start)`}</Text>
              <Text style={{ color: overdue ? t.ink : t.text, fontFamily: F.bold, marginTop: 2, fontSize: 17 }}>{overdue ? `Overdue by ${fmtDur(-nextDiff)}` : `Around ${clock(new Date(nextAt).toISOString())} · in ${fmtDur(nextDiff)}`}</Text>
            </View>
          </Card>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
          <Card t={t} style={{ flex: 1, marginBottom: 0, borderLeftWidth: 6, borderLeftColor: PAL.feed }}><Text style={{ color: t.sub, fontSize: 12 }}>Last fed</Text><Text style={{ color: t.text, fontFamily: F.bold, marginTop: 4 }}>{lastFeed ? ago(lastFeed.at) : '—'}</Text></Card>
          <Card t={t} style={{ flex: 1, marginBottom: 0, borderLeftWidth: 6, borderLeftColor: PAL.pee }}><Text style={{ color: t.sub, fontSize: 12 }}>Last diaper</Text><Text style={{ color: t.text, fontFamily: F.bold, marginTop: 4 }}>{lastDiaper ? ago(lastDiaper.at) : '—'}</Text></Card>
          <Card t={t} onPress={() => { tap(); setOpenTotal('sleep'); }} style={{ flex: 1, marginBottom: 0, borderLeftWidth: 6, borderLeftColor: PAL.sleep }}><Text style={{ color: t.sub, fontSize: 12 }}>Slept (24h)</Text><Text style={{ color: t.text, fontFamily: F.bold, marginTop: 4 }}>{fmtDur(Math.round(sleepMin))}</Text></Card>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
          <Card t={t} onPress={() => { tap(); setOpenTotal('bottle'); }} style={{ flex: 1, marginBottom: 0, justifyContent: 'center', borderLeftWidth: 6, borderLeftColor: PAL.peach }}>
            <Text style={{ color: t.sub, fontSize: 11 }}>🍼 Bottle since midnight</Text>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 20, marginTop: 2 }}>{fmtOzTotal(bottleOz)}</Text>
            <Text style={{ color: t.sub, fontSize: 11 }}>{fmtMlSub(bottleOz)}</Text>
          </Card>
          <Card t={t} onPress={() => { tap(); setOpenTotal('pump'); }} style={{ flex: 1, marginBottom: 0, justifyContent: 'center', borderLeftWidth: 6, borderLeftColor: PAL.pump }}>
            <Text style={{ color: t.sub, fontSize: 11 }}>🥛 Pumped since midnight</Text>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 20, marginTop: 2 }}>{fmtOzTotal(pumpOz)}</Text>
            <Text style={{ color: t.sub, fontSize: 11 }}>{fmtMlSub(pumpOz)}</Text>
          </Card>
        </View>

        <Label t={t} hint="Tap a tile. Hold Nurse or Pump to start a timer.">Log</Label>
        <View style={s.grid}>
          {(['nurseL', 'nurseR', 'bottle', 'sleep', 'diaper', 'pump'] as string[]).map((tk) => {
            const isD = tk === 'diaper';
            const k = (isD ? 'pee' : tk) as Kind;
            const on = !isD && active.some((e) => e.kind === k);
            return (
              <Press key={tk} onPress={() => (isD ? (tap(), setModal({ kind: 'pee', at: new Date().toISOString(), end: null, oz: null, notes: null, diaper: true })) : press(k))} onLongPress={() => { if ((k === 'nurseL' || k === 'nurseR' || k === 'pump') && !on) { tap(); start(k); } }} style={[s.tile, { backgroundColor: isD ? PAL.pee : META[k].color, borderWidth: on ? 3 : 0, borderColor: t.ink }]}>
                <Text style={{ fontSize: 28 }}>{isD ? '🧷' : META[k].emoji}</Text>
                <Text style={{ color: t.ink, fontFamily: F.heavy, fontSize: 12, marginTop: 4 }}>{on ? (k === 'sleep' ? 'Wake' : 'Stop') : isD ? 'Diaper' : META[k].label}</Text>
              </Press>
            );
          })}
        </View>

        <Text style={{ color: t.sub, marginTop: 14, fontFamily: F.semi }}>Last 24 hours: {last24.filter((e: Draft) => FEEDS.includes(e.kind)).length} feeds · {last24.filter((e: Draft) => e.kind === 'pee').length} pee · {last24.filter((e: Draft) => e.kind === 'poop').length} poop</Text>
        <Text style={[s.h2, { color: t.text }]}>Recent</Text>
        <Text style={{ color: t.sub, fontSize: 12, marginBottom: 8 }}>Tap an entry to edit it. Swipe left to delete.</Text>
        {groups.map((g, gi) => (
          <View key={g.title + '-' + gi} style={{ marginBottom: 6 }}>
            <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 }}>{g.title}</Text>
            <View style={{ borderLeftWidth: 2, borderLeftColor: t.accent + '44', paddingLeft: 10, marginLeft: 6 }}>
              {g.items.map((e: Draft, i: number) => (
                <SwipeRow key={(e.id ?? '') + i} onDelete={() => removeEntry(e)}>
                  <Pressable onPress={() => setModal(e)} style={[s.row, { backgroundColor: t.card, marginBottom: 0 }]}>
                    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: META[e.kind].color, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Text style={{ fontSize: 18 }}>{META[e.kind].emoji}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: t.text, fontFamily: F.bold }}>{META[e.kind].label}</Text>
                      {detail(e, unit) ? <Text style={{ color: t.sub, fontSize: 13 }}>{detail(e, unit)}</Text> : null}
                      {extra(e) ? <Text style={{ color: t.sub, fontSize: 13 }}>{extra(e)}</Text> : null}
                      {e.notes ? <Text style={{ color: t.sub, fontSize: 13, marginTop: 2 }}>📝 {e.notes}</Text> : null}
                      {e.photoPath ? <View style={{ marginTop: 4, alignSelf: 'flex-start' }}><LogThumb path={e.photoPath} size={56} /></View> : null}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: t.text, fontFamily: F.semi }}>{clock(e.at)}</Text>
                      <Text style={{ color: t.sub, fontSize: 12 }}>{ago(e.at)}</Text>
                    </View>
                  </Pressable>
                </SwipeRow>
              ))}
            </View>
          </View>
        ))}
        {entries.length === 0 && <Empty t={t} emoji="👶" title="Nothing logged yet" body="Tap a tile above to log the first feed, diaper or nap." />}
        {profile && <BabyProfile t={t} familyId={familyId} baby={baby} photoUri={photoUri} onClose={() => setProfile(false)} onChange={onChange} />}
        {openTotal && (
          <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpenTotal(null)}>
            <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 80 }}>
              <Text style={[s.h1, { color: t.text }]}>{openTotal === 'bottle' ? '🍼 Bottles since midnight' : openTotal === 'pump' ? '🥛 Pumped since midnight' : '😴 Sleep, last 24 hours'}</Text>
              {openTotal !== 'sleep' ? <Text style={{ color: t.sub, marginBottom: 10 }}>Total: {fmtOzTotal(openTotal === 'bottle' ? bottleOz : pumpOz)} · {detailItems.length} {detailItems.length === 1 ? 'entry' : 'entries'}</Text> : null}
              {detailItems.map((e: Draft, i: number) => (
                <Card key={(e.id ?? '') + i} t={t}>
                  <Text style={{ color: t.text, fontFamily: F.bold }}>{clock(e.at)}{e.kind === 'sleep' ? ' · ' + fmtDur(Math.round(mins(e.at, e.end ?? new Date().toISOString()))) : e.oz != null ? ' · ' + fmtOzTotal(e.oz) : ''}</Text>
                  {e.notes ? <Text style={{ color: t.sub, marginTop: 2 }}>{e.notes}</Text> : null}
                  {e.photoPath ? <View style={{ marginTop: 4, alignSelf: 'flex-start' }}><LogThumb path={e.photoPath} size={56} /></View> : null}
                </Card>
              ))}
              {detailItems.length === 0 ? <Text style={{ color: t.sub, marginBottom: 10 }}>Nothing logged yet.</Text> : null}
              <Btn t={t} soft label="Close" onPress={() => setOpenTotal(null)} />
            </ScrollView>
          </Modal>
        )}
        <EntryModal familyId={familyId} t={t} draft={modal} unit={unit} onUnit={(u) => setPrefs({ ...prefs, unit: u })} onClose={() => setModal(null)} onSave={onSave} onDelete={removeEntry} />
      </ScrollView>
      {undo && (
        <View style={{ position: 'absolute', left: 16, right: 70, bottom: 14, backgroundColor: t.ink, borderRadius: 16, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontFamily: F.semi }}>Deleted {META[undo.kind].label}</Text>
          <Pressable onPress={doUndo}><Text style={{ color: '#FBD9C0', fontFamily: F.heavy }}>Undo</Text></Pressable>
        </View>
      )}
      {party && <Confetti onDone={() => setParty(false)} />}
    </View>
  );
}

const SUPPORT_EMAIL = 'builtbycommonsense@gmail.com';
const PRIVACY_URL = 'https://figureingitout.github.io/newborn-rhythm-legal/';
const TERMS_URL = 'https://figureingitout.github.io/newborn-rhythm-legal/terms.html';

function Community({ t }: { t: T }) {
  const [posts, setPosts] = useState<any[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [agreed, setAgreed] = useState<boolean | null>(null);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    SecureStore.getItemAsync('community_terms_ok').then((v) => setAgreed(v === '1')).catch(() => setAgreed(false));
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.id ?? null)).catch(() => {});
  }, []);
  const [body, setBody] = useState('');
  const load = useCallback(async () => {
    const { data } = await supabase.from('posts').select('id, body, author_id, created_at').order('created_at', { ascending: false }).limit(50);
    const list = data ?? [];
    setPosts(list);
    const ids = Array.from(new Set(list.map((p: any) => p.author_id)));
    if (ids.length) {
      const { data: n } = await supabase.from('community_names').select('user_id,username').in('user_id', ids);
      const map: Record<string, string> = {};
      (n ?? []).forEach((x: any) => { if (x.username) map[x.user_id] = x.username; });
      setNames(map);
    }
  }, []);
  useEffect(() => { load(); }, [load]);
  const post = async () => {
    if (!body.trim()) return;
    const { error } = await supabase.from('posts').insert({ body });
    if (error) return Alert.alert('Error', error.message);
    setBody(''); load();
  };
  const sendReport = async (id: string, reason: string) => {
    const { error } = await supabase.from('reports').insert({ post_id: id, reason });
    if (error) return Alert.alert('Could not send the report', error.message);
    setPosts((p) => p.filter((x: any) => x.id !== id));
    Alert.alert('Thank you', 'The post is hidden now and we will review it within 24 hours.');
  };
  const report = (id: string) => Alert.alert('Report this post', 'Why are you reporting it?', [
    { text: 'Spam', onPress: () => sendReport(id, 'spam') },
    { text: 'Harassment or hate', onPress: () => sendReport(id, 'harassment or hate') },
    { text: 'Inappropriate or unsafe', onPress: () => sendReport(id, 'inappropriate or unsafe') },
    { text: 'Cancel', style: 'cancel' },
  ]);
  const block = (uid: string) => Alert.alert('Block this person?', 'You will no longer see their posts.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Block', style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('blocks').insert({ blocked_id: uid });
      if (error && (error as any).code !== '23505') return Alert.alert('Could not block', error.message);
      setPosts((p) => p.filter((x: any) => x.author_id !== uid));
      Alert.alert('Blocked', 'You will not see their posts again.');
    } },
  ]);
  return (
    <FlatList {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }} data={posts} keyExtractor={(i) => i.id}
      ListEmptyComponent={<Empty t={t} emoji="💜" title="No posts yet" body="Be the first to share a tip or ask for support." />}
      ListHeaderComponent={<View>
        <Text style={[s.h1, { color: t.text }]}>Community</Text>
        <TipCard t={t} />
        <Text style={{ color: t.sub, marginBottom: 8 }}>Share what you learned. Posts show only a username (or Anonymous parent). Do not post your baby's full name, photos or location. Set your username in Settings.</Text>
        {agreed ? (
          <View>
            <Input t={t} style={{ height: 80 }} multiline placeholder="Share a tip or ask for support" value={body} onChangeText={setBody} />
            <Btn t={t} label="Post" onPress={post} />
          </View>
        ) : (
          <Card t={t}>
            <Text style={{ color: t.text, fontFamily: F.bold, marginBottom: 6 }}>Community rules</Text>
            <Text style={{ color: t.sub, marginBottom: 10 }}>There is no tolerance for hateful, harassing, sexual, violent or unsafe content, or for sharing personal details about children. Posts that break the rules are removed and people who keep breaking them are banned. You can report or block anyone. Reports are reviewed within 24 hours.</Text>
            {TERMS_URL ? <Pressable onPress={() => Linking.openURL(TERMS_URL)}><Text style={{ color: t.accent, fontFamily: F.bold, marginBottom: 10 }}>Read the full terms ›</Text></Pressable> : null}
            <Btn t={t} label="I agree" onPress={async () => { try { await SecureStore.setItemAsync('community_terms_ok', '1'); } catch {} setAgreed(true); }} />
          </Card>
        )}
        {SUPPORT_EMAIL ? <Pressable onPress={() => Linking.openURL('mailto:' + SUPPORT_EMAIL)}><Text style={{ color: t.accent, marginTop: 8 }}>Report a problem: {SUPPORT_EMAIL}</Text></Pressable> : null}
        <View style={{ height: 14 }} />
      </View>}
      renderItem={({ item }) => (
        <Card t={t}>
          <Text style={{ color: t.accent, fontFamily: F.bold, marginBottom: 4 }}>{names[item.author_id] ?? 'Anonymous parent'}</Text>
          <Text style={{ color: t.text, lineHeight: 21 }}>{item.body}</Text>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
            <Text style={{ color: t.sub, fontSize: 12 }}>{ago(item.created_at)}</Text>
            {item.author_id === me ? (
              <Pressable onPress={async () => { const { error } = await supabase.from('posts').delete().eq('id', item.id); if (error) return Alert.alert('Could not delete', error.message); setPosts((p) => p.filter((x: any) => x.id !== item.id)); }}><Text style={{ color: t.accent, fontSize: 12 }}>Delete</Text></Pressable>
            ) : (
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <Pressable onPress={() => report(item.id)}><Text style={{ color: t.accent, fontSize: 12 }}>Report</Text></Pressable>
                <Pressable onPress={() => block(item.author_id)}><Text style={{ color: t.accent, fontSize: 12 }}>Block</Text></Pressable>
              </View>
            )}
          </View>
        </Card>
      )} />
  );
}

function Settings({ t, familyId, baby, photoUri, onChange, feed, setFeed, prefs, setPrefs }: any) {
  const [name, setName] = useState(baby.name);
  const [birth, setBirth] = useState<Date | null>(baby.birth_date ? new Date(baby.birth_date + 'T12:00:00') : null);
  const [code, setCode] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [provider, setProvider] = useState('gemini');
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [custom, setCustom] = useState('');
  const [uname, setUname] = useState('');
  const [curUname, setCurUname] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  const unit: Unit = prefs.unit;
  useEffect(() => {
    supabase.from('families').select('invite_code').eq('id', familyId).then(({ data }) => setCode(data?.[0]?.invite_code ?? ''));
    supabase.from('family_members').select('display_name').eq('family_id', familyId).then(({ data }) => setMembers(data ?? []));
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      supabase.from('profiles').select('username').eq('user_id', data.user.id).limit(1).then(({ data: p }) => setCurUname(p?.[0]?.username ?? null));
    });
    SecureStore.getItemAsync('ai_key').then((k) => setHasKey(!!k)).catch(() => {});
    SecureStore.getItemAsync('ai_provider').then((p) => p && setProvider(p)).catch(() => {});
  }, [familyId]);
  const saveBaby = async () => {
    const iso = birth ? `${birth.getFullYear()}-${String(birth.getMonth() + 1).padStart(2, '0')}-${String(birth.getDate()).padStart(2, '0')}` : null;
    const { error } = await supabase.from('babies').update({ name: name.trim() || baby.name, birth_date: iso }).eq('id', baby.id);
    if (error) return Alert.alert('Error', error.message);
    tap(); onChange(); Alert.alert('Saved');
  };
  const saveKey = async () => {
    const k = key.trim();
    if (k.length < 20) return Alert.alert('That key looks too short');
    const p = k.startsWith('gsk_') ? 'groq' : 'gemini';
    try { await SecureStore.setItemAsync('ai_key', k); await SecureStore.setItemAsync('ai_provider', p); setProvider(p); setHasKey(true); setKey(''); Alert.alert('Saved', `Detected ${p === 'groq' ? 'Groq' : 'Gemini'}. Your key stays on this iPhone.`); } catch { Alert.alert('Could not save the key'); }
  };
  const removeKey = async () => { try { await SecureStore.deleteItemAsync('ai_key'); } catch {} setHasKey(false); };
  const setHours = () => {
    const h = parseFloat(custom.replace(',', '.'));
    if (!(h >= 0.5 && h <= 12)) return Alert.alert('Enter a number from 0.5 to 12');
    setFeed({ ...feed, hours: h }); setCustom(''); tap();
  };
  const deleteAccount = () => Alert.alert('Delete your account?', 'This permanently deletes your login and your Community posts. If you are the only person in your family, all logged baby data is deleted too. If your partner is still in the family, their data stays.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Continue', style: 'destructive', onPress: () => Alert.alert('This cannot be undone', 'Delete your account forever?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete forever', style: 'destructive', onPress: async () => {
        try {
          const { data: mem } = await supabase.from('family_members').select('user_id').eq('family_id', familyId);
          if (mem && mem.length <= 1) {
            const gather = async (p: string): Promise<string[]> => {
              const { data: fl } = await supabase.storage.from('baby-photos').list(p, { limit: 1000 });
              let out: string[] = [];
              for (const x of fl ?? []) { if (x.id) out.push(p + '/' + x.name); else out = out.concat(await gather(p + '/' + x.name)); }
              return out;
            };
            const all = await gather(familyId);
            if (all.length) await supabase.storage.from('baby-photos').remove(all);
          }
        } catch {}
        const { error } = await supabase.rpc('delete_my_account');
        if (error) return Alert.alert('Could not delete', error.message);
        try { await SecureStore.deleteItemAsync('ai_key'); await SecureStore.deleteItemAsync('community_terms_ok'); } catch {}
        await endSession();
      } },
    ]) },
  ]);
  const saveUname = async (clear?: boolean) => {
    const v = clear ? '' : uname.trim();
    if (v && !/^[A-Za-z0-9_]{3,20}$/.test(v)) return Alert.alert('Username', 'Use 3 to 20 letters, numbers or underscores. No spaces, no email addresses.');
    const { error } = await supabase.rpc('set_username', { new_name: v });
    if (error) {
      if ((error as any).code === '23505') return Alert.alert('Username', 'That username is taken. Try another.');
      return Alert.alert('Error', error.message);
    }
    setCurUname(v || null); setUname(''); tap();
    Alert.alert('Saved', v ? `Community posts will show "${v}".` : 'Community posts will show "Anonymous parent".');
  };
  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 260 }}>
      <Text style={[s.h1, { color: t.text }]}>Settings</Text>

      <Text style={[s.h2, { color: t.text }]}>Look and units</Text>
      <Card t={t}>
        <Text style={{ color: t.sub, marginBottom: 8 }}>Theme on this phone</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {([['girl', '🌸 Girl'], ['boy', '💙 Boy']] as [Mode, string][]).map(([m, l]) => <Chip key={m} t={t} label={l} on={prefs.mode === m} onPress={() => { tap(); setPrefs({ ...prefs, mode: m }); }} />)}
        </View>
        <Text style={{ color: t.sub, marginBottom: 8 }}>Light or dark</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {([['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']] as [string, string][]).map(([m, l]) => <Chip key={m} t={t} label={l} on={(prefs.appearance ?? 'auto') === m} onPress={() => { tap(); setPrefs({ ...prefs, appearance: m }); }} />)}
        </View>
        <Text style={{ color: t.sub, marginBottom: 8 }}>Chat bubble: hold it for a moment, then drag it anywhere. Your spot moves along with the tabs. Drop it near its home spot and it snaps back. It also goes home when the app is closed.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip t={t} label="Reset bubble position" on={false} onPress={() => { tap(); setPrefs({ ...prefs, fab: null }); }} />
        </View>
        <Text style={{ color: t.sub, marginVertical: 8 }}>Single bottle and pump amounts</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {([['ml', 'Milliliters (ml)'], ['oz', 'Ounces (oz)']] as [Unit, string][]).map(([u, l]) => <Chip key={u} t={t} label={l} on={unit === u} onPress={() => { tap(); setPrefs({ ...prefs, unit: u }); }} />)}
        </View>
        <Text style={{ color: t.sub }}>Daily totals always show in ounces, with ml next to them.</Text>
      </Card>

      <Text style={[s.h2, { color: t.text }]}>Family</Text>
      <ChangePassword t={t} />
      <FamilyCard t={t} familyId={familyId} />

        {/* community-hidden */}
        {false && (<View>
      <Text style={[s.h2, { color: t.text }]}>Community name</Text>
      <Card t={t}>
        <Text style={{ color: t.text, fontFamily: F.bold, marginBottom: 6 }}>{curUname ? `Your username: ${curUname}` : 'No username set (you appear as Anonymous parent)'}</Text>
        <Text style={{ color: t.sub, marginBottom: 10 }}>Optional. Only this name appears on Community posts, never your real name or email. Pick something that does not identify you or your baby.</Text>
        <Input t={t} placeholder="New username (3-20 letters, numbers, _)" autoCapitalize="none" autoCorrect={false} value={uname} onChangeText={setUname} />
        <Btn t={t} label="Save username" onPress={() => saveUname(false)} />
        {curUname ? <View style={{ marginTop: 10 }}><Btn t={t} soft label="Go back to Anonymous" onPress={() => saveUname(true)} /></View> : null}
      </Card>

        </View>)}
      <Text style={[s.h2, { color: t.text }]}>Feeding reminder</Text>
      <Card t={t}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: t.text, fontSize: 16 }}>Remind me to feed</Text>
          <Switch value={feed.on} onValueChange={(v) => setFeed({ ...feed, on: v })} trackColor={{ true: t.accent, false: t.line }} />
        </View>
        <Text style={{ color: t.sub, marginVertical: 8 }}>Counts from the start of each feed. Every {feed.hours} hours right now.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{[2, 2.5, 3, 4].map((h) => <Chip key={h} t={t} label={`${h}h`} on={feed.hours === h} onPress={() => setFeed({ ...feed, hours: h })} />)}</View>
        <Input t={t} placeholder="Or type your own hours (e.g. 2.75)" keyboardType="decimal-pad" value={custom} onChangeText={setCustom} />
        <Btn t={t} soft label="Use these hours" onPress={setHours} />
        <Text style={{ color: t.sub, marginTop: 14, marginBottom: 8 }}>Heads-up before it is due, so you have time to get ready</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[[0, 'Off'], [10, '10 min'], [15, '15 min'], [30, '30 min']].map(([v, l]) => <Chip key={String(v)} t={t} label={l} on={feed.lead === v} onPress={() => { tap(); setFeed({ ...feed, lead: v as number }); }} />)}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
          <Text style={{ color: t.text, fontSize: 16, flex: 1, paddingRight: 10 }}>Repeat at feed time</Text>
          <Switch value={feed.alarm} onValueChange={(v) => setFeed({ ...feed, alarm: v })} trackColor={{ true: t.accent, false: t.line }} />
        </View>
        <Text style={{ color: t.sub, marginTop: 6 }}>Sends the feed-time alert again every 2 minutes, up to 3 more times, until you open the app. It is marked time-sensitive, but an iPhone on silent can still hold it back. A true ringing alarm is planned.</Text>
        <Text style={{ color: t.sub, marginTop: 14, marginBottom: 8 }}>Snooze button length</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[5, 10, 15].map((m) => <Chip key={m} t={t} label={`${m} min`} on={feed.snooze === m} onPress={() => { tap(); setFeed({ ...feed, snooze: m }); }} />)}
        </View>
        <Text style={{ color: t.sub }}>Press and hold the feed-time notification to see Snooze.</Text>
      </Card>

      <ReminderControls t={t} feed={feed} setFeed={setFeed} />

      <Text style={[s.h2, { color: t.text }]}>Baby</Text>
      <PhotoControls t={t} familyId={familyId} baby={baby} uri={photoUri} onChange={onChange} />
      <Input t={t} placeholder="Baby's name" value={name} onChangeText={setName} />
      <Card t={t}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: t.text, fontSize: 16 }}>Birth date</Text>
          {birth ? <DateField t={t} value={birth} onChange={setBirth} max={new Date()} /> : <Pressable onPress={() => setBirth(new Date())}><Text style={{ color: t.accent, fontFamily: F.bold }}>Set date</Text></Pressable>}
        </View>
      </Card>
      <Btn t={t} label="Save baby" onPress={saveBaby} />

      <Text style={[s.h2, { color: t.text }]}>Family</Text>
      <Card t={t}>
        <Text style={{ color: t.sub, fontSize: 12 }}>Invite code</Text>
        <Text selectable style={{ color: t.text, fontSize: 26, fontFamily: F.heavy, letterSpacing: 2, marginVertical: 6 }}>{code}</Text>
        <Text style={{ color: t.sub, marginBottom: 10 }}>Members: {members.map((m) => m.display_name).join(', ') || '—'}</Text>
        <Btn t={t} soft label="Share invite code" onPress={() => Share.share({ message: `Join our family on Newborn Rhythm. Invite code: ${code}` })} />
      </Card>

      <Text style={[s.h2, { color: t.text }]}>Ask AI</Text>
      <Card t={t}>
        <Text style={{ color: t.text, marginBottom: 6, fontFamily: F.bold }}>{hasKey ? `Using your own ${provider === 'groq' ? 'Groq' : 'Gemini'} key` : 'Using the built-in Gemini AI'}</Text>
        <Text style={{ color: t.sub, marginBottom: 10 }}>Ask works without any setup. If you want to use your own AI instead, paste its key below. Gemini and Groq keys are recognized automatically. The key stays only on this iPhone.</Text>
        <Input t={t} placeholder="Paste your own key (optional)" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={setKey} />
        <Btn t={t} label="Save key" onPress={saveKey} />
        {hasKey && <View style={{ marginTop: 10 }}><Btn t={t} soft label="Remove my key" onPress={removeKey} /></View>}
        <Pressable onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}><Text style={{ color: t.accent, marginTop: 12, fontFamily: F.bold }}>Get a free Gemini key ›</Text></Pressable>
      </Card>

      <Text style={[s.h2, { color: t.text }]}>Account</Text>
      <ChangePassword t={t} />
      <Btn t={t} soft label="Sign out" onPress={() => Alert.alert('Sign out?', 'Feeding and schedule reminders stop on this phone until you sign in again.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => { endSession(); } }])} />
      <View style={{ height: 10 }} />
      <Btn t={t} soft label="Delete my account" onPress={deleteAccount} />
      {PRIVACY_URL ? <Pressable onPress={() => Linking.openURL(PRIVACY_URL)}><Text style={{ color: t.accent, textAlign: 'center', marginTop: 14, fontFamily: F.bold }}>Privacy policy</Text></Pressable> : null}
      {TERMS_URL ? <Pressable onPress={() => Linking.openURL(TERMS_URL)}><Text style={{ color: t.accent, textAlign: 'center', marginTop: 10, fontFamily: F.bold }}>Terms and community rules</Text></Pressable> : null}
      {SUPPORT_EMAIL ? <Pressable onPress={() => Linking.openURL('mailto:' + SUPPORT_EMAIL)}><Text style={{ color: t.accent, textAlign: 'center', marginTop: 10, fontFamily: F.bold }}>Contact support</Text></Pressable> : null}
      <Text style={{ color: t.sub, textAlign: 'center', marginTop: 16, fontSize: 12 }}>Newborn Rhythm version {VERSION}</Text>
      <Pressable onPress={() => { tap(); setShowLog(!showLog); }} hitSlop={10}>
        <Text style={{ color: t.sub, textAlign: 'center', marginTop: 12, fontSize: 11, opacity: 0.7 }}>{showLog ? 'Hide version history' : 'Version history'}</Text>
      </Pressable>
      {showLog && CHANGELOG.map((c) => (
        <View key={c.v} style={{ marginTop: 12, paddingHorizontal: 8 }}>
          <Text style={{ color: t.sub, fontSize: 12, fontFamily: F.bold }}>{c.v}</Text>
          {c.notes.map((n, i) => <Text key={i} style={{ color: t.sub, fontSize: 12, lineHeight: 17, marginTop: 2 }}>• {n}</Text>)}
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 32, fontFamily: 'Nunito_800ExtraBold', marginBottom: 12 },
  h2: { fontSize: 19, fontFamily: 'Nunito_700Bold', marginVertical: 10 },
  input: { padding: 14, borderRadius: 16, marginBottom: 10, fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '31%', aspectRatio: 1, borderRadius: 24, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 18, marginBottom: 8 },
  card: { padding: 14, borderRadius: 22, marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  pill: { backgroundColor: '#ffffffaa', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, alignItems: 'center' },
  fab: { position: 'absolute', bottom: 112, right: 14, width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1, zIndex: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  tabbar: { flexDirection: 'row', marginHorizontal: 14, marginBottom: Platform.OS === 'ios' ? 6 : 10, padding: 6, borderRadius: 30, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 22 },
});
