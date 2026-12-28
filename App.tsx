import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Appearance, AppState, Dimensions, FlatList, Keyboard, type KeyboardEvent, Linking, Modal, PanResponder, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View, useColorScheme } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useFonts, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from '@expo-google-fonts/nunito';
import { currentUserId, hasSession, supabase } from './lib/supabase';
import { forgetPhotos, usePhoto, Avatar } from './lib/photo';
import { clearLocal, readBoot, writeBoot } from './lib/local';
import { toRow, useLogs, Draft, Kind } from './lib/logs';
import { feedIds, forKid, isFeedId, isRepeatId, lastFeedAt as kidLastFeed, firstName, lookFor, pickKid } from './lib/kids';
import { latestPast, notAhead } from './lib/logDates';
import { KidBar, Motif } from './lib/kidsUI';
import { Confetti } from './lib/confetti';
import { APPT_DAYS, apptBanners, type Appt } from './lib/appts';
import { Keep, useTick } from './lib/keep';
import { WeatherChip } from './lib/weather';
import { DateField, TimeField } from './lib/pickers';
import { logTime } from './lib/timeLog';
import TimeWheel from './screens/TimeWheel';
import { NamePrompt } from './screens/Family';
import { normalize, hoursFor } from './lib/feedingIntervals';
import TabBar from './screens/TabBar';
import More from './screens/More';
import Ask from './screens/Ask';
import Schedule from './screens/ScheduleTab';
import FeedbackModal from './screens/FeedbackModal';
import ReportsTab from './screens/ReportsTab';
import TipCard from './screens/TipCard';
import BabyProfile from './screens/BabyProfile';
import AuthWithReset from './screens/AuthWithReset';
import Settings from './screens/Settings';
import Milestones from './screens/Milestones';
import { currentAgeNote } from './lib/milestones';
import { LogPhoto, LogThumb } from './lib/logPhoto';
import * as usage from './lib/analytics';
import { suggest as suggestAmounts, recentAmounts } from './lib/bottleAmounts';
usage.start();

const VERSION: string = require('./app.json').expo.version;
const F = { semi: 'Nunito_600SemiBold', bold: 'Nunito_700Bold', heavy: 'Nunito_800ExtraBold' };

// The splash stays up until the first real screen is ready, so nothing flashes by.
SplashScreen.preventAutoHideAsync().catch(() => {});
const hideSplash = () => { SplashScreen.hideAsync().catch(() => {}); };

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
type Prefs = { mode: Mode; unit: Unit; appearance?: string; fab?: { x: number; y: number } | null; tabs?: string[] | null };
function usePrefs() {
  const [prefs, setP] = useState<Prefs>({ mode: 'girl', unit: 'ml' });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { AsyncStorage.getItem('prefs').then((v) => { if (v) { const p = { mode: 'girl', unit: 'ml', ...JSON.parse(v) }; if (p.mode !== 'boy') p.mode = 'girl'; p.fab = null; setP(p as Prefs); } }).catch(() => {}).finally(() => setLoaded(true)); }, []);
  const setPrefs = useCallback((p: Prefs) => { setP(p); AsyncStorage.setItem('prefs', JSON.stringify(p)).catch(() => {}); }, []);
  return { prefs, setPrefs, loaded };
}
function useTheme(mode: Mode, appearance?: string) {
  const sys = useColorScheme(); const dark = appearance === 'dark' ? true : appearance === 'light' ? false : sys === 'dark';
  const p = THEMES[mode] ?? THEMES.girl;
  return useMemo(() => ({ dark, mode, accent: p.accent, g1: dark ? '#2A2234' : p.g1, g2: dark ? '#1D2030' : p.g2, bg: dark ? '#16161B' : '#FBF7F5', card: dark ? '#22222A' : '#FFFFFF', text: dark ? '#F4F2F7' : '#2D2A3A', sub: dark ? '#A29FB0' : '#8B8798', line: dark ? '#33333D' : '#EFE9EE', ink: '#3A3550' }), [dark, mode, p]);
}
type T = ReturnType<typeof useTheme>;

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

async function ensurePermission() {
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) perm = await Notifications.requestPermissionsAsync();
  return perm.granted;
}

async function syncNotifications(familyId: string) {
  try {
    if (!(await ensurePermission())) return;
    if (!(await hasSession())) return;
    const { data, error } = await supabase.from('schedule_items').select('id,title,starts_at,remind_minutes_before').eq('family_id', familyId).gte('starts_at', new Date().toISOString()).order('starts_at').limit(50);
    if (error) return; // offline: keep the reminders that are already set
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
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { AsyncStorage.getItem('feed_cfg').then((v) => { if (v) setCfg(normalize({ ...FEED_DEFAULT, ...JSON.parse(v) })); }).catch(() => {}).finally(() => setLoaded(true)); }, []);
  const update = useCallback((c: FeedCfg) => { const next = normalize(c); setCfg(next); AsyncStorage.setItem('feed_cfg', JSON.stringify(next)).catch(() => {}); }, []);
  return { cfg, update, loaded };
}

// Signs this phone out. Reminders are cancelled first so a signed-out phone stops getting feed alerts.
// A global sign-out needs the network; if it fails (offline), this phone is still signed out locally.
async function endSession() {
  try { await Notifications.cancelAllScheduledNotificationsAsync(); } catch {}
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: 'local' });
}

// Feed reminders: one set per child. The first child keeps the ids older versions used.
const scheduledIds = async () => { try { return (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier); } catch { return [] as string[]; } };
const cancelIds = async (ids: string[]) => { for (const id of ids) { try { await Notifications.cancelScheduledNotificationAsync(id); } catch {} } };
const clearRepeats = async () => cancelIds([...new Set([...feedIds(0).repeats, ...(await scheduledIds()).filter(isRepeatId)])]);
const clearFeedNotes = async () => cancelIds([...new Set([feedIds(0).main, feedIds(0).prep, feedIds(0).snooze, ...feedIds(0).repeats, ...(await scheduledIds()).filter(isFeedId)])]);
const dateTrigger = (d: Date): any => ({ type: Notifications.SchedulableTriggerInputTypes.DATE, date: d });

type FeedKid = { name: string; lastStart: string | null };
async function scheduleOne(cfg: FeedCfg, kid: FeedKid, i: number) {
  if (!kid.lastStart) return;
  const ids = feedIds(i), babyName = firstName(kid), data = { name: babyName, i };
  const hours = hoursFor(cfg, new Date(kid.lastStart));
  const when = new Date(+new Date(kid.lastStart) + hours * 3600000);
  if (+when <= Date.now()) return;
  if (cfg.lead > 0) {
    const prep = new Date(+when - cfg.lead * 60000);
    if (+prep > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        identifier: ids.prep,
        content: { title: 'Heads up', body: `${babyName}'s next feed is in about ${cfg.lead} minutes. Time to get ready.`, sound: 'default', data },
        trigger: dateTrigger(prep),
      });
    }
  }
  await Notifications.scheduleNotificationAsync({
    identifier: ids.main,
    content: { title: 'Feeding time', body: `${babyName} is due for a feed (${hours}h since the last one started).`, categoryIdentifier: 'feed', interruptionLevel: 'timeSensitive', sound: 'default', data } as any,
    trigger: dateTrigger(when),
  });
  if (cfg.alarm) {
    for (let r = 0; r < ids.repeats.length; r++) {
      await Notifications.scheduleNotificationAsync({
        identifier: ids.repeats[r],
        content: { title: 'Feeding time', body: `${babyName} is still due for a feed. Open the app to stop these reminders.`, categoryIdentifier: 'feed', interruptionLevel: 'timeSensitive', sound: 'default', data } as any,
        trigger: dateTrigger(new Date(+when + (r + 1) * 2 * 60000)),
      });
    }
  }
}

async function scheduleFeed(cfg: FeedCfg, kids: FeedKid[]) {
  try {
    await clearFeedNotes();
    if (!cfg.on || !kids.some((k) => k.lastStart)) return;
    if (!(await ensurePermission())) return;
    for (let i = 0; i < kids.length; i++) await scheduleOne(cfg, kids[i], i);
  } catch {}
}

// One at a time, and only the newest request counts, so two runs cannot mix up the reminders.
let feedJob: Promise<void> = Promise.resolve();
let feedTurn = 0;
function queueFeed(cfg: FeedCfg, kids: FeedKid[]) {
  const turn = ++feedTurn;
  feedJob = feedJob.then(() => (turn === feedTurn ? scheduleFeed(cfg, kids) : undefined));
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
const TABS_GIRL = TABS.map((x) => (x.k === 'Settings' ? { ...x, on: 'flower', off: 'flower-outline' } : x));

export default function App() {
  const { prefs, setPrefs, loaded: prefsLoaded } = usePrefs();
  const [fontsLoaded, fontError] = useFonts({ Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold });
  const [uid, setUid] = useState<string | null>(null);
  const uidRef = useRef(uid); uidRef.current = uid;
  const [ready, setReady] = useState(false);
  const [fam, setFam] = useState<{ uid: string; familyId: string | null; babies: any[] } | null>(null);
  const known = !!fam && fam.uid === uid; // we know which family this login belongs to
  const familyId = known ? fam.familyId : null;
  const kids: any[] = known ? fam.babies : NO_KIDS;
  const many = kids.length > 1;
  // Which child this phone is showing. Each phone keeps its own pick.
  const [kidId, setKidId] = useState<string | null>(null);
  useEffect(() => { AsyncStorage.getItem('kid_id').then((v) => { if (v) setKidId(v); }).catch(() => {}); }, []);
  const setKid = useCallback((id: string) => { setKidId(id); AsyncStorage.setItem('kid_id', id).catch(() => {}); }, []);
  const baby = pickKid(kids, kidId);
  const t = useTheme(lookFor(baby, prefs.mode === 'boy' ? 'boy' : 'girl'), prefs.appearance);
  const [tab, setTab] = useState('Today');
  useEffect(() => { if (tab !== 'Settings') usage.view(tab); }, [tab]);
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
    usage.track('bubble_moved');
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
      if (!dg.cancel) { tap(); usage.tapped('Chat bubble'); setFbMenu((v: boolean) => !v); }
    },
    onPanResponderTerminate: () => { clearTimeout(dg.timer); if (dg.on) pinFab(); },
  })).current;
  const { cfg: feed, update: setFeed, loaded: feedLoaded } = useFeedCfg();
  const allLogs = useLogs(familyId && baby ? familyId : null);
  const kidEntries = useMemo(() => forKid(allLogs.entries, baby?.id, many), [allLogs.entries, baby?.id, many]);
  const logs = useMemo(() => (kidEntries === allLogs.entries ? allLogs : { ...allLogs, entries: kidEntries }), [allLogs, kidEntries]);
  const { entries, load } = logs;
  const feedKids = kids.map((k) => ({ name: firstName(k), lastStart: kidLastFeed(allLogs.entries, k.id, many, FEEDS) }));
  const feedKey = JSON.stringify(feedKids);
  const photoUri = usePhoto(baby?.photo_path);
  const feedRef = useRef(feed);
  feedRef.current = feed;
  const nameRef = useRef('Baby');
  nameRef.current = firstName(baby);

  useEffect(() => {
    let live = true;
    const signedOut = () => { setUid(null); setFam(null); forgetPhotos(); clearLocal(); };
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => { if (s) setUid(s.user.id); else if (e === 'SIGNED_OUT') { signedOut(); setTab('Today'); } });
    (async () => {
      // Open with what we remember, then check the login. Without a connection we keep showing what we have.
      const boot = await readBoot();
      if (!live) return;
      if (boot) { setUid(boot.uid); setFam({ uid: boot.uid, familyId: boot.familyId, babies: boot.babies?.length ? boot.babies : [boot.baby] }); setReady(true); }
      const { data, error } = await supabase.auth.getSession();
      if (!live) return;
      if (data.session) setUid(data.session.user.id); else if (!error || !boot) signedOut();
      setReady(true);
    })().catch(() => { if (live) setReady(true); });
    return () => { live = false; sub.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    Notifications.setNotificationCategoryAsync('feed', [
      { identifier: 'snooze', buttonTitle: 'Snooze', options: { opensAppToForeground: false } },
      { identifier: 'open', buttonTitle: 'Open app', options: { opensAppToForeground: true } },
    ]).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(async (r) => {
      usage.track('notification', r.actionIdentifier === 'snooze' ? 'Snooze' : 'Opened');
      if (r.actionIdentifier !== 'snooze') return;
      try {
        await clearRepeats();
        const m = feedRef.current.snooze || 10;
        const d: any = r.notification.request.content.data ?? {};
        const who = typeof d.name === 'string' ? d.name : nameRef.current;
        const sid = feedIds(typeof d.i === 'number' ? d.i : 0).snooze;
        await Notifications.cancelScheduledNotificationAsync(sid);
        await Notifications.scheduleNotificationAsync({
          identifier: sid,
          content: { title: 'Feeding time', body: `${who} is still due for a feed (snoozed ${m} min).`, data: d, categoryIdentifier: 'feed', interruptionLevel: 'timeSensitive', sound: 'default' } as any,
          trigger: dateTrigger(new Date(Date.now() + m * 60000)),
        });
      } catch {}
    });
    const app = AppState.addEventListener('change', (st) => { if (st === 'active') clearRepeats(); });
    const rec = Notifications.addNotificationReceivedListener(() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); });
    return () => { sub.remove(); app.remove(); rec.remove(); };
  }, []);

  const loadFamily = useCallback(async (): Promise<void> => {
    if (!uid || !(await hasSession())) return;
    const { data: m, error } = await supabase.from('family_members').select('family_id').limit(1);
    const fid: string | null = m?.[0]?.family_id ?? null;
    const b = fid ? await supabase.from('babies').select('id,name,middle_name,last_name,birth_date,photo_path,sex,created_at').eq('family_id', fid).order('created_at').order('id') : null;
    if (uidRef.current !== uid) return;
    if (error || b?.error) {
      if (!famRef.current) { hideSplash(); Alert.alert('Could not connect', 'Check your connection and try again.', [{ text: 'Try again', onPress: () => { loadFamily(); } }]); }
      return;
    }
    const next = { uid, familyId: fid, babies: b?.data ?? [] };
    setFam((p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next));
    if (fid && next.babies.length) writeBoot({ uid, familyId: fid, baby: next.babies[0], babies: next.babies });
  }, [uid]);
  const famRef = useRef(known); famRef.current = known;
  useEffect(() => { loadFamily(); }, [loadFamily]);
  useEffect(() => { if (familyId && baby) syncNotifications(familyId); }, [familyId, baby?.id]);
  useEffect(() => { if (baby && allLogs.ready && feedLoaded) queueFeed(feed, feedKids); }, [allLogs.ready, feedLoaded, feedKey, feed.on, feed.hours, feed.lead, feed.alarm, feed.smart, JSON.stringify(feed.blocks)]);
  const sync = useCallback(() => { if (familyId) syncNotifications(familyId); }, [familyId]);

  const booted = ready && prefsLoaded && (fontsLoaded || !!fontError) && (!uid || known);
  useEffect(() => { if (booted) hideSplash(); }, [booted]);
  useEffect(() => { const id = setTimeout(hideSplash, 8000); return () => clearTimeout(id); }, []);

  if (!booted) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!uid) return <AuthWithReset t={t}>{(forgot: (email: string) => void) => <Auth t={t} onForgot={forgot} />}</AuthWithReset>;
  if (!familyId || !baby) return <Setup t={t} familyId={familyId} onDone={loadFamily} />;
  const openFeedback = () => setFbOpen(true);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      {tab !== 'Settings' ? <KidBar t={t} kids={kids} kidId={baby.id} setKid={(id: string) => { usage.tapped('Switch child'); setKid(id); }} /> : null}
      <View style={{ flex: 1 }}>
        {tab !== 'Today' && <LinearGradient pointerEvents="none" colors={[t.g1, t.g2, t.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 230 }} />}
        <Keep active={tab === 'Today'}><TodayTab active={tab === 'Today'} go={setTab} t={t} familyId={familyId} baby={baby} kids={kids} photoUri={photoUri} logs={logs} onChange={loadFamily} feed={feed} prefs={prefs} setPrefs={setPrefs} /></Keep>
        <Keep active={tab === 'Schedule'}><ScheduleMemo active={tab === 'Schedule'} t={t} familyId={familyId} babyId={baby.id} name={firstName(baby)} many={many} lastFeed={kidLastFeed(allLogs.entries, baby.id, many, FEEDS)} sync={sync} feed={feed} setFeed={setFeed} /></Keep>
        {tab === 'Community' && <Community t={t} />}
        <Keep active={tab === 'Reports'}><ReportsMemo active={tab === 'Reports'} t={t} familyId={familyId} babyId={baby.id} /></Keep>
        <Keep active={tab === 'Milestones'}><MilestonesMemo active={tab === 'Milestones'} t={t} familyId={familyId} baby={baby} /></Keep>
        <Keep active={tab === 'Settings'}><SettingsTab active={tab === 'Settings'} t={t} familyId={familyId} baby={baby} kids={kids} setKid={setKid} photoUri={photoUri} onChange={loadFamily} feed={feed} setFeed={setFeed} prefs={prefs} setPrefs={setPrefs} /></Keep>
      </View>
      {fbMenu && (
        <Animated.View style={{ position: 'absolute', bottom: fabY, left: 14, right: 68, height: 46, transform: [{ translateY: drag.y }], borderRadius: 23, flexDirection: 'row', backgroundColor: t.card, borderWidth: 1, borderColor: t.line, padding: 3, zIndex: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}>
          {([['ask', 'Ask', 'chatbubble-ellipses'], ['feedback', 'Feedback', 'create']] as [string, string, string][]).map(([k, l, ic]) => (
            <Pressable key={k} onPress={() => { tap(); usage.tapped('Bubble: ' + l); setFbMode(k); setFbMenu(false); setFbOpen(true); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: t.accent + '26', marginHorizontal: 2 }}>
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
      <TabBar t={t} tabs={t.mode === 'girl' ? TABS_GIRL : TABS} colors={TAB_C} tab={tab} onTab={setTab} saved={prefs.tabs} onOrder={(tabs) => setPrefs({ ...prefsRef.current, tabs })} />
      <NamePrompt t={t} familyId={familyId} />
      {fbOpen && <FeedbackModal t={t} familyId={familyId} screen={tab} initial={fbMode} entries={entries} baby={baby} reload={load} onClose={() => setFbOpen(false)} />}
    </SafeAreaView>
  );
}

const NO_KIDS: any[] = [];
const ScheduleMemo = memo(Schedule);
const ReportsMemo = memo(ReportsTab);
const MilestonesMemo = memo(Milestones);

const Btn = ({ t, label, onPress, soft, danger }: any) => (
  <Pressable onPress={onPress ? (e: any) => { usage.tapped(label); onPress(e); } : undefined} style={({ pressed }) => ({ backgroundColor: danger ? '#F4B6B6' : soft ? t.line : t.accent, padding: 14, borderRadius: 16, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ color: danger ? '#5A1F1F' : soft ? t.text : '#fff', fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
  </Pressable>
);
const Chip = ({ t, label, on, onPress }: any) => (
  <Pressable onPress={onPress ? (e: any) => { usage.tapped(label); onPress(e); } : undefined} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, marginBottom: 8, backgroundColor: on ? t.accent : t.line }}>
    <Text style={{ color: on ? '#fff' : t.text, fontFamily: F.bold }}>{label}</Text>
  </Pressable>
);
const Card = ({ t, children, style, onPress }: any) => (onPress ? <Pressable onPress={onPress} style={[s.card, { backgroundColor: t.card }, style]}>{children}</Pressable> : <View style={[s.card, { backgroundColor: t.card }, style]}>{children}</View>);
const Input = ({ t, style, ...p }: any) => <TextInput placeholderTextColor={t.sub} {...p} style={[s.input, { backgroundColor: t.card, color: t.text }, style]} />;
const KB = { automaticallyAdjustKeyboardInsets: true, keyboardShouldPersistTaps: 'handled' as const, keyboardDismissMode: 'interactive' as const };
// Small boy/girl marks: a flower or a rocket before section titles, a heart or a rocket on the Recent timeline.
const MARK: Record<string, string> = { girl: 'flower', boy: 'rocket' };
const DOT: Record<string, string> = { girl: 'heart', boy: 'rocket' };
const Mark = ({ t, size = 11 }: any) => (MARK[t.mode] ? <Ionicons name={MARK[t.mode] as any} size={size} color={t.accent + 'AA'} style={{ marginRight: 5 }} /> : null);
const Label = ({ t, children, hint }: any) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}><Mark t={t} /><Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase' }}>{children}</Text></View>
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
  const del = useRef(onDelete);
  del.current = onDelete;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => { if (!busy.current) x.setValue(Math.min(0, g.dx)); },
    onPanResponderRelease: (_e, g) => {
      if (busy.current) return;
      if (g.dx < -SCREEN_W * 0.35 || (g.vx < -0.9 && g.dx < -60)) {
        busy.current = true;
        Animated.timing(x, { toValue: -SCREEN_W, duration: 160, useNativeDriver: true }).start(() => {
          del.current();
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

// rider: a small heart or rocket at the tip of the ring. The rocket turns to fly along the circle.
function Ring({ size = 64, progress = 0, color, track, children, rider }: any) {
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
      {rider && p > 0 ? (() => {
        const a = -90 + 360 * p, rad = (a * Math.PI) / 180, d = 18;
        const x = size / 2 + r * Math.cos(rad) - d / 2, y = size / 2 + r * Math.sin(rad) - d / 2;
        // Ionicons' rocket points up and to the right, so turning it by a + 135 points it clockwise along the ring.
        const turn = rider === 'rocket' ? a + 135 : 0;
        return (
          <View pointerEvents="none" style={{ position: 'absolute', left: x, top: y, width: d, height: d, borderRadius: d / 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } }}>
            <Ionicons name={rider} size={12} color={color} style={{ transform: [{ rotate: `${turn}deg` }] }} />
          </View>
        );
      })() : null}
    </View>
  );
}

function Auth({ t, onForgot }: { t: T; onForgot: (email: string) => void }) {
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
          {signup ? null : (
            <Pressable accessibilityRole="button" onPress={() => { tap(); onForgot(email); }} hitSlop={12} style={{ alignSelf: 'flex-end', marginTop: -2, marginBottom: 14 }}>
              <Text style={{ color: t.accent, fontFamily: F.bold, fontSize: 15 }}>Forgot password?</Text>
            </Pressable>
          )}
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

function Elapsed({ since, style, live = true }: any) {
  useTick(live, 1000);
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

function EntryModal({ familyId, t, draft, unit, onUnit, onClose, onSave: onSaveFor, onDelete, kids = [], kidId, recent = [] }: { kids?: any[]; kidId?: string; recent?: Draft[]; familyId: string; t: T; draft: Draft; unit: Unit; onUnit: (u: Unit) => void; onClose: () => void; onSave: (d: Draft, oldPhoto?: string | null) => void; onDelete: (d: Draft) => void }) {
  const [kind, setKind] = useState<Kind>(draft.kind);
  // `day` is the day this entry is for. A time that has not happened yet on that day moves to the day before.
  const day = useRef(new Date(draft.at));
  const settle = (d: Date) => latestPast(day.current, d.getHours(), d.getMinutes());
  const [at, setAt] = useState(() => { const d = new Date(draft.at); return notAhead(draft) ? d : settle(d); });
  const [dur, setDur] = useState(() => (draft.end ? String(mins(draft.at, draft.end)) : ''));
  // A new bottle starts at this baby's last bottle (amount and what was in it).
  const lastBottleOz = useMemo(() => recentAmounts(recent, 'bottle')[0] ?? null, [recent]);
  const [amt, setAmt] = useState(() => (draft.oz != null ? numText(draft.oz, unit) : !draft.id && draft.kind === 'bottle' && lastBottleOz != null ? numText(lastBottleOz, unit) : ''));
  const [note, setNote] = useState(draft.notes ?? '');
  const [photo, setPhoto] = useState<string | null>(draft.photoPath ?? null);
  // Switching a new entry away from bottle drops the remembered bottle amount.
  useEffect(() => { if (!draft.id && kind !== 'bottle' && lastBottleOz != null && amt === numText(lastBottleOz, unit)) setAmt(''); }, [kind]);
  const [feedType, setFeedType] = useState<string | null>(() => draft.feedType ?? (!draft.id && draft.kind === 'bottle' ? recent.find((e) => e.kind === 'bottle' && e.feedType)?.feedType ?? null : null));
  const [sColor, setSColor] = useState<string | null>(draft.stoolColor ?? null);
  const [sCons, setSCons] = useState<string | null>(draft.stoolConsist ?? null);
  const [sAmt, setSAmt] = useState<string | null>(draft.stoolAmt ?? null);
  const [blood, setBlood] = useState(!!draft.blood);
  const [peeAmt, setPeeAmt] = useState<string | null>(draft.peeAmt ?? null);
  const [addPee, setAddPee] = useState(false);
  const [addPoop, setAddPoop] = useState(false);
  const [both, setBoth] = useState(false);
  // Who the entry is for. With more than one child, "Both" (or "All") saves one entry for each.
  const [whom, setWhom] = useState<string[]>(kidId ? [kidId] : []);
  const onSaveRaw = (d: Draft, old?: string | null) => onSaveFor({ ...d, for: whom }, old);
  useEffect(() => { logTime('open ' + (draft.id ? 'edit ' : 'new ') + draft.kind + ' saved=' + draft.at); }, []);
  // Cancel and Save ride on top of the keyboard, and the box being typed in stays above them.
  const [kb, setKb] = useState(0);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null), bar = useRef<React.ComponentRef<typeof View>>(null), scrollY = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const move = (e: KeyboardEvent, h: number) => { Keyboard.scheduleLayoutAnimation(e); setKb(h); };
    const subs = [
      Keyboard.addListener('keyboardWillShow', (e) => move(e, Math.max(0, Dimensions.get('screen').height - e.endCoordinates.screenY))),
      Keyboard.addListener('keyboardWillHide', (e) => move(e, 0)),
      Keyboard.addListener('keyboardDidShow', () => {
        TextInput.State.currentlyFocusedInput()?.measureInWindow((_x, y, _w, h) => bar.current?.measureInWindow((_bx, top) => {
          const hidden = y + h + 16 - top;
          if (hidden > 0) scroller.current?.scrollTo({ y: scrollY.current + hidden, animated: true });
        }));
      }),
    ];
    return () => subs.forEach((x) => x.remove());
  }, []);
  const editing = !!draft.id;
  const onSave = (x: Draft) => {
    onSaveRaw(x, draft.photoPath && draft.photoPath !== photo ? draft.photoPath : null);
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
    onSave({
      ...draft, kind, at: at.toISOString(), end, notes: note.trim() ? note.trim() : null, photoPath: photo,
      oz: kind === 'bottle' || kind === 'pump' ? (isNaN(v) ? null : Math.round(toOz(v, unit) * 10000) / 10000) : null,
      feedType: kind === 'bottle' ? feedType : null,
      stoolColor: kind === 'poop' ? sColor : null, stoolConsist: kind === 'poop' ? sCons : null, stoolAmt: kind === 'poop' ? sAmt : null,
      blood: kind === 'poop' ? blood : false, peeAmt: kind === 'pee' ? peeAmt : null,
    });
  };
  // Quick buttons centre on what baby usually takes, so they grow as feeds get bigger.
  const sug = useMemo(() => suggestAmounts(recent, kind, unit), [recent, kind, unit]);
  const quick = sug.quick;
  const warn = kind === 'poop' && sColor ? (sColor.split(',').map((c) => COLOR_NOTES[c]).filter(Boolean)[0] ?? null) : null;
  const sec = { color: t.sub, fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' as const, marginBottom: 8 };
  const startsTimer = !editing && m.timed && !(parseInt(dur, 10) > 0);
  const rowStyle = { flexDirection: 'row' as const, justifyContent: 'space-between' as const, alignItems: 'center' as const };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg, paddingBottom: kb }}>
      <ScrollView {...KB} automaticallyAdjustKeyboardInsets={false} ref={scroller} onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 24 }}>
        <View style={{ backgroundColor: m.color, borderRadius: 28, padding: 18, flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#FFFFFFAA', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}><Text style={{ fontSize: 32 }}>{m.emoji}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.h1, { color: t.ink, marginBottom: 0, fontSize: 26 }]}>{editing ? 'Edit details' : both ? 'Pee + Poop' : draft.pick ? 'New entry' : m.label}</Text>
            <Text style={{ color: t.ink, fontFamily: F.semi, opacity: 0.8 }}>{at.toLocaleDateString([], { month: 'short', day: 'numeric' })} · {clock(at.toISOString())}</Text>{both && !editing ? <Text style={{ color: t.ink, fontFamily: F.bold, marginTop: 2 }}>Saves 2 entries: 1 pee + 1 poop</Text> : null}
          </View>
        </View>

        {kids.length > 1 && !editing && kind !== 'pump' ? (
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: t.card, borderRadius: 16, padding: 4, marginBottom: 12 }}>
            {[...kids.map((k: any) => ({ key: k.id, label: firstName(k), ids: [k.id] })), { key: 'all', label: kids.length === 2 ? 'Both' : 'All', ids: kids.map((k: any) => k.id) }].map((o) => {
              const on = whom.length === o.ids.length && o.ids.every((id) => whom.includes(id));
              return (
                <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { tap(); setWhom(o.ids); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12, backgroundColor: on ? t.accent : 'transparent' }}>
                  <Text numberOfLines={1} style={{ color: on ? '#fff' : t.text, fontFamily: F.bold, fontSize: 15 }}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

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
            <DateField t={t} value={at} onChange={(d: Date) => { logTime('date picker ' + d.toLocaleString()); day.current = d; setAt(settle); }} max={new Date()} />
          </View>
          <View style={[rowStyle, { marginTop: 10 }]}>
            <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Time</Text>
            <TimeWheel t={t} value={at} onChange={(f: (p: Date) => Date) => setAt((p) => settle(f(p)))} />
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
              {kind === 'bottle' && !editing && lastBottleOz != null ? <Text style={{ color: t.sub, textAlign: 'center', marginTop: -2, marginBottom: 10, width: '100%' }}>Last bottle <Text style={{ color: t.accent, fontFamily: F.bold }}>{numText(lastBottleOz, unit)} {unit}</Text>{sug.usual != null ? <Text> · usually about <Text style={{ color: t.accent, fontFamily: F.bold }}>{sug.usual} {unit}</Text></Text> : null}</Text> : null}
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
        {editing && <View style={{ marginTop: 10 }}><Btn t={t} label="Delete entry" danger onPress={() => Alert.alert('Delete this entry?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(draft) }])} /></View>}
      </ScrollView>
      <View ref={bar} style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: kb ? 12 : 28, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.card }}>
        <View style={{ flex: 1 }}><Btn t={t} label="Cancel" soft onPress={onClose} /></View>
        <View style={{ flex: 2 }}><Btn t={t} label={startsTimer ? 'Start timer' : 'Save'} onPress={save} /></View>
      </View>
      </View>
    </Modal>
  );
}

const EntryRow = memo(function EntryRow({ e, t, unit, when, onOpen, onRemove }: { e: Draft; t: T; unit: Unit; when: string; onOpen: (e: Draft) => void; onRemove: (e: Draft) => void }) {
  const d = detail(e, unit), x = extra(e);
  return (
    <SwipeRow onDelete={() => onRemove(e)}>
      <Pressable onPress={() => onOpen(e)} style={[s.row, { backgroundColor: t.card, marginBottom: 0 }]}>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: META[e.kind].color, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Text style={{ fontSize: 18 }}>{META[e.kind].emoji}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontFamily: F.bold }}>{META[e.kind].label}</Text>
          {d ? <Text style={{ color: t.sub, fontSize: 13 }}>{d}</Text> : null}
          {x ? <Text style={{ color: t.sub, fontSize: 13 }}>{x}</Text> : null}
          {e.notes ? <Text style={{ color: t.sub, fontSize: 13, marginTop: 2 }}>📝 {e.notes}</Text> : null}
          {e.photoPath ? <View style={{ marginTop: 4, alignSelf: 'flex-start' }}><LogThumb path={e.photoPath} size={56} /></View> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: t.text, fontFamily: F.semi }}>{clock(e.at)}</Text>
          <Text style={{ color: t.sub, fontSize: 12 }}>{when}</Text>
        </View>
      </Pressable>
    </SwipeRow>
  );
});

const TodayTab = memo(Today);
function Today({ active: showing, go, t, familyId, baby, kids = [], photoUri, logs, feed, prefs, setPrefs, onChange }: any) {
  const { entries, load: reload, write, pending }: ReturnType<typeof useLogs> = logs;
  useTick(showing);
  const [modal, setModal] = useState<Draft | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [totalFeeds, setTotalFeeds] = useState(0);
  const [party, setParty] = useState(false);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem('gone_ms').then((v) => { if (v) setGone(JSON.parse(v)); }).catch(() => {}); }, []);
  const dismiss = (k: string) => { const n = [...gone, k]; setGone(n); AsyncStorage.setItem('gone_ms', JSON.stringify(n)).catch(() => {}); };
  const [appts, setAppts] = useState<Appt[]>([]);
  useEffect(() => {
    if (!showing) return;
    let on = true;
    supabase.from('schedule_items').select('id,title,starts_at').eq('family_id', familyId).or(`baby_id.eq.${baby.id},baby_id.is.null`)
      .gte('starts_at', new Date().toISOString()).lt('starts_at', new Date(Date.now() + (APPT_DAYS + 1) * 86400000).toISOString()).order('starts_at')
      .then(({ data, error }: any) => { if (on && !error) setAppts(data ?? []); });
    return () => { on = false; };
  }, [familyId, baby.id, showing]);
  const [undo, setUndo] = useState<Draft | null>(null);
  const [profile, setProfile] = useState(false);
  const unit: Unit = prefs.unit;
  const base = { family_id: familyId, baby_id: baby.id };
  const baseFor = (id?: string | null) => ({ family_id: familyId, baby_id: id || baby.id });
  // Banners for the first child keep the keys older versions saved, so dismissed ones stay dismissed.
  const mk = kids.length > 1 && kids[0]?.id !== baby.id ? `${baby.id}:` : '';
  const [openTotal, setOpenTotal] = useState<string | null>(null);
  const active: Draft[] = entries.filter(isActive);
  const dayStart = Date.now() - 86400000;
  const last24 = entries.filter((e: Draft) => +new Date(e.at) >= dayStart);
  const lastFeed = entries.find((e: Draft) => FEEDS.includes(e.kind) && notAhead(e));
  const lastDiaper = entries.find((e: Draft) => (e.kind === 'pee' || e.kind === 'poop') && notAhead(e));
  const sleepMin = entries.filter((e: Draft) => e.kind === 'sleep' && (e.end || isActive(e))).reduce((a: number, e: Draft) => a + Math.max(0, ((e.end ? +new Date(e.end) : Date.now()) - Math.max(+new Date(e.at), dayStart)) / 60000), 0);
  const feedHours = lastFeed ? hoursFor(feed, new Date(lastFeed.at)) : feed.hours;
  const nextAt = lastFeed ? +new Date(lastFeed.at) + feedHours * 3600000 : 0;
  const nextDiff = Math.round((nextAt - Date.now()) / 60000);
  const overdue = nextDiff < 0;
  const feedProgress = lastFeed ? (Date.now() - +new Date(lastFeed.at)) / (feedHours * 3600000) : 0;
  const since8 = dayStart8();
  const bottles = entries.filter((e: Draft) => e.kind === 'bottle' && +new Date(e.at) >= since8);
  const bottleOz = bottles.reduce((a: number, e: Draft) => a + (e.oz ?? 0), 0);
  const pumpOz = entries.filter((e: Draft) => e.kind === 'pump' && +new Date(e.at) >= since8).reduce((a: number, e: Draft) => a + (e.oz ?? 0), 0);
  const detailItems: Draft[] = openTotal ? entries.filter((e: Draft) => e.kind === openTotal && (openTotal === 'sleep' ? (+new Date(e.end ?? e.at) >= dayStart || isActive(e)) : +new Date(e.at) >= since8)) : [];

  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const ageDays = baby.birth_date ? Math.max(0, Math.floor((Date.now() - +new Date(baby.birth_date + 'T12:00:00')) / 86400000)) : null;
  const ageTxt = ageDays == null ? '' : ageDays < 14 ? `${ageDays} days old` : ageDays < 70 ? `${Math.floor(ageDays / 7)} weeks old` : `${Math.floor(ageDays / 30.4)} months old`;

  const marks: { key: string; emoji: string; text: string }[] = [];
  if (ageDays != null) [7, 14, 30, 60, 90, 180, 365].forEach((d) => { if (ageDays >= d && ageDays <= d + 2) marks.push({ key: `${mk}age${d}`, emoji: '🎂', text: d === 7 ? 'One week old!' : `${d} days old!` }); });
  const reached = [100, 150, 250, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000].filter((m) => totalFeeds >= m).pop();
  if (reached) marks.push({ key: `${mk}feeds${reached}`, emoji: '🍼', text: `${reached} feeds logged. You're doing great!` });

  const feedCount = entries.filter((e) => FEEDS.includes(e.kind)).length;
  const counted = useRef('');
  useEffect(() => {
    const now = familyId + baby.id + feedCount;
    if (pending || counted.current === now) return; // wait until it is saved, and only ask when the number of feeds changed
    counted.current = now;
    supabase.from('feedings').select('id', { count: 'exact', head: true }).eq('family_id', familyId).eq('baby_id', baby.id).then(({ count, error }) => { if (error) counted.current = ''; else setTotalFeeds(count ?? 0); });
  }, [familyId, baby.id, feedCount, pending]);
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

  // Each of these shows right away. Saving happens in the background (see lib/logs.ts).
  const endGroup = (k: Kind, at: string) => active.filter((e) => META[e.kind].grp === META[k].grp).forEach((o) => write({ type: 'end', table: o.table!, id: o.id!, at }));
  const stop = (e: Draft) => {
    tap(); usage.track('timer_stop', e.kind);
    const end = new Date().toISOString();
    write({ type: 'end', table: e.table!, id: e.id!, at: end });
    if (e.kind === 'pump') setModal({ ...e, end });
  };
  const start = (k: Kind) => {
    usage.track('timer_start', k);
    const now = new Date().toISOString();
    endGroup(k, now);
    write({ type: 'insert', ...toRow(k, base, now, null, null) });
  };
  const press = (k: Kind) => {
    tap(); usage.tapped('Tile: ' + k);
    const a = META[k].timed ? active.find((e) => e.kind === k) : undefined;
    if (a) return stop(a);
    setModal({ kind: k, at: new Date().toISOString(), end: null, oz: null, notes: null });
  };
  const onSave = (d: Draft, oldPhoto?: string | null) => {
    usage.track(d.id ? 'log_edit' : 'log_add', d.kind, { kids: d.for?.length ?? 1, photo: !!d.photoPath, note: !!d.notes });
    if (!d.id && META[d.kind].timed && !d.end) endGroup(d.kind, new Date().toISOString());
    if (!d.id && d.for && d.for.length > 1) {
      // One entry for each child, saved the same way as a single one.
      d.for.forEach((id) => write({ type: 'insert', ...toRow(d.kind, baseFor(id), d.at, d.end, d.oz, d) }));
      setModal(null);
      return;
    }
    const r = toRow(d.kind, baseFor(d.id ? d.babyId : d.for?.[0]), d.at, d.end, d.oz, d);
    const saved = d.id ? write({ type: 'update', id: d.id, ...r }) : write({ type: 'insert', ...r });
    if (oldPhoto) saved.then((ok) => { if (ok) return supabase.storage.from('baby-photos').remove([oldPhoto]); }).catch(() => {}); // photo-clean
    setModal(null);
  };
  const removeEntry = (d: Draft) => {
    tap(); usage.track('log_delete', d.kind); setModal(null); setUndo(d);
    write({ type: 'remove', table: d.table!, id: d.id! }).then((ok) => { if (!ok) setUndo((u) => (u === d ? null : u)); });
  };
  const removeRef = useRef(removeEntry); removeRef.current = removeEntry;
  const onRemove = useCallback((d: Draft) => removeRef.current(d), []);
  const doUndo = () => {
    if (!undo) return;
    usage.track('log_undo', undo.kind);
    write({ type: 'insert', ...toRow(undo.kind, baseFor(undo.babyId), undo.at, undo.end, undo.oz, undo) });
    setUndo(null);
  };
  const track = t.dark ? '#ffffff22' : '#00000012';

  return (
    <View style={{ flex: 1 }}>
      <LinearGradient colors={[t.g1, t.g2, t.bg]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 340 }} />
      <ScrollView scrollsToTop={showing} contentContainerStyle={{ padding: 16, paddingBottom: 150 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
        <Motif t={t} sex={t.mode} />
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <View style={{ marginRight: 12 }}><Avatar uri={photoUri} size={84} t={t} sex={t.mode} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.sub, fontFamily: F.semi }}>{hr >= 6 && hr < 18 ? '☀️' : '🌙'} {greet}</Text>
            <Pressable onPress={() => { tap(); setProfile(true); }} hitSlop={8} style={{ flexDirection: "row", alignItems: "center" }}><Text numberOfLines={1} style={[s.h1, { color: t.text, marginBottom: 0, flexShrink: 1 }]}>{firstName(baby)}</Text><Ionicons name="chevron-forward" size={22} color={t.accent} style={{ marginLeft: 4 }} /></Pressable>
            <Text style={{ color: t.sub, fontFamily: F.semi }}>{ageTxt ? `${ageTxt} · ` : ''}{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
            <WeatherChip t={t} F={F} active={showing} />
          </View>
        </View>

        {marks.filter((m) => !gone.includes(m.key)).map((m) => {
          const note = m.key.slice(mk.length).startsWith('age') && baby.birth_date ? currentAgeNote(baby.birth_date + 'T12:00:00')?.body : null;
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

        {apptBanners(appts).filter((b) => !gone.includes(b.key)).map((b) => {
          const tint = b.stage === 'today' ? '#E58A5B' : '#5B9BE8';
          return (
            <Card key={b.key} t={t} onPress={() => { tap(); go && go('Schedule'); }} style={{ flexDirection: 'row', alignItems: 'center', borderLeftWidth: 6, borderLeftColor: tint, backgroundColor: b.stage === 'soon' ? t.card : tint + (t.dark ? '40' : '2E') }}>
              <Text style={{ fontSize: 30, marginRight: 12 }}>{b.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontFamily: F.bold }}>{b.text}</Text>
                {b.note ? <Text style={{ color: t.sub, fontSize: 13, marginTop: 4 }}>{b.note}</Text> : null}
                {b.doctor && b.stage !== 'soon' ? (
                  <Pressable onPress={() => { tap(); go && go('Reports'); }} hitSlop={6} style={{ alignSelf: 'flex-start', marginTop: 8, backgroundColor: t.card, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Text style={{ color: tint, fontFamily: F.heavy, fontSize: 12 }}>Open feeding report</Text>
                  </Pressable>
                ) : null}
              </View>
              <Pressable onPress={() => { tap(); dismiss(b.key); }} hitSlop={12} style={{ alignSelf: 'flex-start' }}>
                <Ionicons name="close" size={20} color={t.sub} />
              </Pressable>
            </Card>
          );
        })}

        {active.map((e, i) => (
          <Pulse key={(e.id ?? '') + i} style={[s.card, { backgroundColor: META[e.kind].color, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
            <View>
              <Text style={{ color: t.ink, fontFamily: F.bold }}>{META[e.kind].emoji} {META[e.kind].label}</Text>
              <Elapsed since={e.at} live={showing} style={{ color: t.ink, fontSize: 36, fontFamily: F.heavy, fontVariant: ['tabular-nums'] }} />
            </View>
            <View style={{ gap: 8 }}>
              {META[e.kind].grp === 'nurse' && (
                <Pressable onPress={() => { tap(); start(e.kind === 'nurseL' ? 'nurseR' : 'nurseL'); }} style={s.pill}><Text style={{ color: t.ink, fontFamily: F.bold }}>Switch side</Text></Pressable>
              )}
              <Pressable onPress={() => stop(e)} style={[s.pill, { backgroundColor: t.ink }]}><Text style={{ color: '#fff', fontFamily: F.bold }}>{e.kind === 'sleep' ? 'Wake up' : 'Stop'}</Text></Pressable>
            </View>
          </Pulse>
        ))}

        

        <Label t={t}>Right now</Label>

        {feed.on && lastFeed ? (
          <Card t={t} onPress={overdue ? () => { tap(); setModal({ kind: 'bottle', at: new Date().toISOString(), end: null, oz: null, pick: true }); } : undefined} style={[{ flexDirection: 'row', alignItems: 'center', borderLeftWidth: 6, borderLeftColor: overdue ? '#E58A5B' : t.accent }, overdue ? { backgroundColor: PAL.peach } : null]}>
            <Ring size={64} progress={feedProgress} color={overdue ? '#E58A5B' : t.accent} track={track} rider={t.mode === 'boy' ? 'rocket' : 'heart'}>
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
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: t.text, fontFamily: F.heavy, fontSize: 20, marginTop: 2 }}>{fmtOzTotal(bottleOz)}<Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 13 }}> · {bottles.length} {bottles.length === 1 ? 'bottle' : 'bottles'}</Text></Text>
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
              <Press key={tk} onPress={() => (isD ? (tap(), usage.tapped('Tile: diaper'), setModal({ kind: 'pee', at: new Date().toISOString(), end: null, oz: null, notes: null, diaper: true })) : press(k))} onLongPress={() => { if ((k === 'nurseL' || k === 'nurseR' || k === 'pump') && !on) { tap(); start(k); } }} style={[s.tile, { backgroundColor: isD ? PAL.pee : META[k].color, borderWidth: on ? 3 : 0, borderColor: t.ink }]}>
                <Text style={{ fontSize: 44, lineHeight: 52 }}>{isD ? '🧷' : META[k].emoji}</Text>
                <Text style={{ color: t.ink, fontFamily: F.heavy, fontSize: 13, marginTop: 4 }}>{on ? (k === 'sleep' ? 'Wake' : 'Stop') : isD ? 'Diaper' : META[k].label}</Text>
              </Press>
            );
          })}
        </View>

        <Text style={{ color: t.sub, marginTop: 14, fontFamily: F.semi }}>Last 24 hours: {last24.filter((e: Draft) => FEEDS.includes(e.kind)).length} feeds · {last24.filter((e: Draft) => e.kind === 'pee').length} pee · {last24.filter((e: Draft) => e.kind === 'poop').length} poop</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Mark t={t} size={15} /><Text style={[s.h2, { color: t.text }]}>Recent</Text></View>
        <Text style={{ color: t.sub, fontSize: 12, marginBottom: 8 }}>Tap an entry to edit it. Swipe left to delete.</Text>
        {groups.map((g) => (
          <View key={g.items[g.items.length - 1].id} style={{ marginBottom: 6 }}>
            <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 }}>{g.title}</Text>
            <View style={{ borderLeftWidth: 2, borderLeftColor: t.accent + '44', paddingLeft: 10, marginLeft: 6 }}>
              {g.items.map((e: Draft) => (
                <View key={e.id}>
                  {DOT[t.mode] ? <View pointerEvents="none" style={{ position: 'absolute', left: -19, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}><View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={DOT[t.mode] as any} size={10} color={t.accent + '99'} /></View></View> : null}
                  <EntryRow e={e} t={t} unit={unit} when={ago(e.at)} onOpen={setModal} onRemove={onRemove} />
                </View>
              ))}
            </View>
          </View>
        ))}
        {logs.ready && entries.length === 0 && <Empty t={t} emoji="👶" title="Nothing logged yet" body="Tap a tile above to log the first feed, diaper or nap." />}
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
        {modal && <EntryModal key={(modal.id ?? 'new') + modal.at + modal.kind} familyId={familyId} t={t} draft={modal} unit={unit} onUnit={(u) => setPrefs({ ...prefs, unit: u })} onClose={() => setModal(null)} onSave={onSave} onDelete={removeEntry} kids={kids} kidId={baby.id} recent={entries} />}
      </ScrollView>
      {undo && (
        <View style={{ position: 'absolute', left: 16, right: 70, bottom: 14, backgroundColor: t.ink, borderRadius: 16, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontFamily: F.semi }}>Deleted {META[undo.kind].label}</Text>
          <Pressable onPress={doUndo}><Text style={{ color: '#FBD9C0', fontFamily: F.heavy }}>Undo</Text></Pressable>
        </View>
      )}
      {party && <Confetti mode={t.mode} onDone={() => setParty(false)} />}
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

const SettingsTab = memo(function SettingsTab(p: any) {
  const { familyId } = p;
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
  const signOut = () => Alert.alert('Sign out?', 'Feeding and schedule reminders stop on this phone until you sign in again.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => { endSession(); } }]);
  return <Settings {...p} version={VERSION} links={{ support: SUPPORT_EMAIL, privacy: PRIVACY_URL, terms: TERMS_URL }} deleteAccount={deleteAccount} signOut={signOut} />;
});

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
});
