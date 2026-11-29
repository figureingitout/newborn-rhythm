import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Linking, Modal, Platform, Pressable, RefreshControl, SafeAreaView, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View, useColorScheme } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './lib/supabase';

const VERSION: string = require('./app.json').expo.version;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const PAL = { feed: '#F8C8D4', peach: '#FBD9C0', pee: '#BFE0F5', poop: '#E9D3BC', pump: '#D8C9F2', sleep: '#C5D0F7' };
function useTheme() {
  const dark = useColorScheme() === 'dark';
  return { dark, bg: dark ? '#16161B' : '#FBF7F5', card: dark ? '#22222A' : '#FFFFFF', text: dark ? '#F4F2F7' : '#2D2A3A', sub: dark ? '#A29FB0' : '#8B8798', accent: '#8E86E8', line: dark ? '#33333D' : '#EFE9EE', ink: '#3A3550' };
}
type T = ReturnType<typeof useTheme>;

type Kind = 'nurseL' | 'nurseR' | 'bottle' | 'pee' | 'poop' | 'pump' | 'sleep';
type Draft = { kind: Kind; at: string; end: string | null; oz: number | null; id?: string; table?: string };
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

const mins = (a: string, b: string | null) => Math.max(0, Math.round(((b ? +new Date(b) : Date.now()) - +new Date(a)) / 60000));
const fmtDur = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);
const ago = (iso: string) => (mins(iso, null) < 1 ? 'just now' : `${fmtDur(mins(iso, null))} ago`);
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const tap = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
const isActive = (e: Draft) => META[e.kind].timed && !e.end && Date.now() - +new Date(e.at) < (e.kind === 'sleep' ? 18 : 4) * 3600000;
const detail = (e: Draft) => {
  const p: string[] = [];
  if (e.oz != null) p.push(`${e.oz} oz`);
  if (META[e.kind].timed) { if (e.end) { const m = mins(e.at, e.end); if (m > 0) p.push(fmtDur(m)); } else if (isActive(e)) p.push('running'); }
  return p.join(' · ');
};
const fmtOz = (n: number) => `${Math.round(n * 10) / 10} oz`;
const dayStart8 = () => {
  const d = new Date();
  d.setHours(8, 0, 0, 0);
  if (+d > Date.now()) d.setDate(d.getDate() - 1);
  return +d;
};

function toRow(kind: Kind, base: any, at: string, end: string | null, oz: number | null): { table: string; row: any } {
  if (kind === 'bottle') return { table: 'feedings', row: { ...base, kind: 'bottle', amount_oz: oz, started_at: at } };
  if (kind === 'nurseL' || kind === 'nurseR') return { table: 'feedings', row: { ...base, kind: 'breast', side: kind === 'nurseL' ? 'left' : 'right', started_at: at, ended_at: end } };
  if (kind === 'pee' || kind === 'poop') return { table: 'diapers', row: { ...base, kind, logged_at: at } };
  if (kind === 'pump') return { table: 'pumpings', row: { family_id: base.family_id, side: 'both', amount_oz: oz, started_at: at, ended_at: end } };
  return { table: 'sleeps', row: { ...base, started_at: at, ended_at: end } };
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
    (f.data ?? []).forEach((x: any) => out.push({ table: 'feedings', id: x.id, kind: x.kind === 'bottle' ? 'bottle' : x.side === 'right' ? 'nurseR' : 'nurseL', at: x.started_at, end: x.ended_at, oz: x.amount_oz == null ? null : Number(x.amount_oz) }));
    (d.data ?? []).forEach((x: any) => out.push({ table: 'diapers', id: x.id, kind: x.kind === 'pee' ? 'pee' : 'poop', at: x.logged_at, end: null, oz: null }));
    (p.data ?? []).forEach((x: any) => out.push({ table: 'pumpings', id: x.id, kind: 'pump', at: x.started_at, end: x.ended_at, oz: x.amount_oz == null ? null : Number(x.amount_oz) }));
    (z.data ?? []).forEach((x: any) => out.push({ table: 'sleeps', id: x.id, kind: 'sleep', at: x.started_at, end: x.ended_at, oz: null }));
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
    for (const n of all) if (n.identifier !== 'next-feed') await Notifications.cancelScheduledNotificationAsync(n.identifier);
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

type FeedCfg = { on: boolean; hours: number };
function useFeedCfg() {
  const [cfg, setCfg] = useState<FeedCfg>({ on: true, hours: 3 });
  useEffect(() => { AsyncStorage.getItem('feed_cfg').then((v) => { if (v) setCfg(JSON.parse(v)); }).catch(() => {}); }, []);
  const update = (c: FeedCfg) => { setCfg(c); AsyncStorage.setItem('feed_cfg', JSON.stringify(c)).catch(() => {}); };
  return { cfg, update };
}

async function scheduleFeed(cfg: FeedCfg, lastStart: string | null, babyName: string) {
  try {
    await Notifications.cancelScheduledNotificationAsync('next-feed');
    if (!cfg.on || !lastStart) return;
    const when = new Date(+new Date(lastStart) + cfg.hours * 3600000);
    if (+when <= Date.now()) return;
    if (!(await ensurePermission())) return;
    await Notifications.scheduleNotificationAsync({
      identifier: 'next-feed',
      content: { title: 'Feeding time', body: `${babyName} is due for a feed (${cfg.hours}h since the last one started).` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
    });
  } catch {}
}

const TABS = [
  { k: 'Today', on: 'home', off: 'home-outline' },
  { k: 'Schedule', on: 'calendar', off: 'calendar-outline' },
  { k: 'Tips', on: 'bulb', off: 'bulb-outline' },
  { k: 'Community', on: 'people', off: 'people-outline' },
  { k: 'Ask', on: 'chatbubble-ellipses', off: 'chatbubble-ellipses-outline' },
  { k: 'Settings', on: 'settings', off: 'settings-outline' },
];

export default function App() {
  const t = useTheme();
  const [session, setSession] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [baby, setBaby] = useState<any>(null);
  const [tab, setTab] = useState('Today');
  const [fbOpen, setFbOpen] = useState(false);
  const { cfg: feed, update: setFeed } = useFeedCfg();
  const { entries, load } = useLogs(familyId && baby ? familyId : null);
  const lastFeedAt = entries.find((e) => FEEDS.includes(e.kind))?.at ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadFamily = useCallback(async () => {
    if (!session) { setFamilyId(null); setBaby(null); return; }
    const { data: m } = await supabase.from('family_members').select('family_id').limit(1);
    const fid = m?.[0]?.family_id ?? null;
    setFamilyId(fid);
    if (fid) {
      const { data: b } = await supabase.from('babies').select('id,name,birth_date').eq('family_id', fid).limit(1);
      setBaby(b?.[0] ?? null);
    }
  }, [session]);
  useEffect(() => { loadFamily(); }, [loadFamily]);
  useEffect(() => { if (familyId && baby) syncNotifications(familyId); }, [familyId, baby?.id]);
  useEffect(() => { if (baby) scheduleFeed(feed, lastFeedAt, baby.name); }, [lastFeedAt, feed.on, feed.hours, baby?.name]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!session) return <Auth t={t} />;
  if (!familyId || !baby) return <Setup t={t} familyId={familyId} onDone={loadFamily} />;
  const openFeedback = () => setFbOpen(true);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'Today' && <Today t={t} familyId={familyId} baby={baby} entries={entries} reload={load} feed={feed} openFeedback={openFeedback} />}
        {tab === 'Schedule' && <Schedule t={t} familyId={familyId} babyId={baby.id} />}
        {tab === 'Tips' && <Tips t={t} />}
        {tab === 'Community' && <Community t={t} />}
        {tab === 'Ask' && <Ask t={t} entries={entries} baby={baby} />}
        {tab === 'Settings' && <Settings t={t} familyId={familyId} baby={baby} onChange={loadFamily} feed={feed} setFeed={setFeed} openFeedback={openFeedback} />}
      </View>
      <View style={[s.tabbar, { backgroundColor: t.card, borderTopColor: t.line }]}>
        {TABS.map((x) => {
          const on = tab === x.k;
          return (
            <Pressable key={x.k} style={s.tab} onPress={() => { tap(); setTab(x.k); }}>
              <Ionicons name={(on ? x.on : x.off) as any} size={23} color={on ? t.accent : t.sub} />
              <Text style={{ color: on ? t.accent : t.sub, fontSize: 10, marginTop: 2, fontWeight: on ? '700' : '500' }}>{x.k}</Text>
            </Pressable>
          );
        })}
      </View>
      {fbOpen && <FeedbackModal t={t} familyId={familyId} screen={tab} onClose={() => setFbOpen(false)} />}
    </SafeAreaView>
  );
}

const Btn = ({ t, label, onPress, soft, danger }: any) => (
  <Pressable onPress={onPress} style={({ pressed }) => ({ backgroundColor: danger ? '#F4B6B6' : soft ? t.line : t.accent, padding: 14, borderRadius: 14, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ color: danger ? '#5A1F1F' : soft ? t.text : '#fff', fontWeight: '600', fontSize: 16 }}>{label}</Text>
  </Pressable>
);
const Chip = ({ t, label, on, onPress }: any) => (
  <Pressable onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, marginBottom: 8, backgroundColor: on ? t.accent : t.line }}>
    <Text style={{ color: on ? '#fff' : t.text, fontWeight: '600' }}>{label}</Text>
  </Pressable>
);
const Card = ({ t, children, style }: any) => <View style={[s.card, { backgroundColor: t.card }, style]}>{children}</View>;
const Input = ({ t, style, ...p }: any) => <TextInput placeholderTextColor={t.sub} {...p} style={[s.input, { backgroundColor: t.card, color: t.text }, style]} />;
const KB = { automaticallyAdjustKeyboardInsets: true, keyboardShouldPersistTaps: 'handled' as const, keyboardDismissMode: 'interactive' as const };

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
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView {...KB} contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center' }}>
        <Text style={{ fontSize: 56, textAlign: 'center' }}>🌙</Text>
        <Text style={[s.h1, { color: t.text, textAlign: 'center' }]}>Newborn Rhythm</Text>
        <Text style={{ color: t.sub, textAlign: 'center', marginBottom: 24 }}>Gentle tracking for the first months</Text>
        <Input t={t} placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <Input t={t} placeholder="Password" secureTextEntry value={pw} onChangeText={setPw} />
        <Btn t={t} label={signup ? 'Create account' : 'Sign in'} onPress={go} />
        <Pressable onPress={() => setSignup(!signup)}><Text style={{ color: t.accent, textAlign: 'center', marginTop: 16, fontWeight: '600' }}>{signup ? 'Have an account? Sign in' : 'New here? Create account'}</Text></Pressable>
        <Text style={{ color: t.sub, textAlign: 'center', marginTop: 24, fontSize: 12 }}>Version {VERSION}</Text>
      </ScrollView>
    </SafeAreaView>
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
function FeedbackModal({ t, familyId, screen, onClose }: any) {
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
        {past.map((p) => (
          <Card key={p.id} t={t}>
            <Text style={{ color: t.text, lineHeight: 21 }}>{(FB_KINDS.find((k) => k[0] === p.kind) ?? FB_KINDS[0])[1]}  {p.message}</Text>
            <Text style={{ color: t.sub, fontSize: 12, marginTop: 6 }}>{p.author ?? 'Someone'} · {ago(p.created_at)}{p.status !== 'new' ? ` · ${p.status}` : ''}</Text>
          </Card>
        ))}
        {past.length === 0 && <Text style={{ color: t.sub }}>Nothing yet.</Text>}
      </ScrollView>
    </Modal>
  );
}

function EntryModal({ t, draft, onClose, onSave, onDelete }: { t: T; draft: Draft | null; onClose: () => void; onSave: (d: Draft) => void; onDelete: (d: Draft) => void }) {
  const [kind, setKind] = useState<Kind>('bottle');
  const [at, setAt] = useState(new Date());
  const [dur, setDur] = useState('');
  const [oz, setOz] = useState('');
  useEffect(() => {
    if (!draft) return;
    setKind(draft.kind); setAt(new Date(draft.at));
    setDur(draft.end ? String(mins(draft.at, draft.end)) : ''); setOz(draft.oz != null ? String(draft.oz) : '');
  }, [draft]);
  if (!draft) return null;
  const editing = !!draft.id;
  const m = META[kind];
  const save = () => {
    const d = parseInt(dur, 10);
    const end = m.timed && d > 0 ? new Date(+at + d * 60000).toISOString() : m.timed && editing && draft.end ? at.toISOString() : null;
    const amt = parseFloat(oz.replace(',', '.'));
    onSave({ ...draft, kind, at: at.toISOString(), end, oz: kind === 'bottle' || kind === 'pump' ? (isNaN(amt) ? null : amt) : null });
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView {...KB} style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 200 }}>
        <Text style={[s.h1, { color: t.text }]}>{editing ? 'Edit entry' : 'Add entry'}</Text>
        {!editing && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {TILES.map((k) => <Chip key={k} t={t} label={`${META[k].emoji} ${META[k].label}`} on={kind === k} onPress={() => setKind(k)} />)}
          </View>
        )}
        {editing && <Text style={{ color: t.text, fontSize: 18, marginBottom: 8 }}>{m.emoji} {m.label}</Text>}
        <Card t={t}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: t.text, fontSize: 16 }}>Start time</Text>
            <DateTimePicker value={at} mode="datetime" display="compact" themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => d && setAt(d)} />
          </View>
        </Card>
        {(kind === 'bottle' || kind === 'pump') && <Input t={t} placeholder="Ounces (e.g. 2.5)" keyboardType="decimal-pad" value={oz} onChangeText={setOz} />}
        {m.timed && <Input t={t} placeholder="Minutes (leave empty if still running)" keyboardType="number-pad" value={dur} onChangeText={setDur} />}
        <Btn t={t} label="Save" onPress={save} />
        <View style={{ height: 10 }} />
        <Btn t={t} label="Cancel" soft onPress={onClose} />
        {editing && <View style={{ marginTop: 10 }}><Btn t={t} label="Delete entry" danger onPress={() => Alert.alert('Delete this entry?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(draft) }])} /></View>}
      </ScrollView>
    </Modal>
  );
}

function Today({ t, familyId, baby, entries, reload, feed, openFeedback }: any) {
  const [modal, setModal] = useState<Draft | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const base = { family_id: familyId, baby_id: baby.id };
  const active: Draft[] = entries.filter(isActive);
  const dayStart = Date.now() - 86400000;
  const last24 = entries.filter((e: Draft) => +new Date(e.at) >= dayStart);
  const lastFeed = entries.find((e: Draft) => FEEDS.includes(e.kind));
  const lastDiaper = entries.find((e: Draft) => e.kind === 'pee' || e.kind === 'poop');
  const sleepMin = entries.filter((e: Draft) => e.kind === 'sleep' && (e.end || isActive(e))).reduce((a: number, e: Draft) => a + Math.max(0, ((e.end ? +new Date(e.end) : Date.now()) - Math.max(+new Date(e.at), dayStart)) / 60000), 0);
  const nextAt = lastFeed ? +new Date(lastFeed.at) + feed.hours * 3600000 : 0;
  const nextDiff = Math.round((nextAt - Date.now()) / 60000);
  const overdue = nextDiff < 0;
  const since8 = dayStart8();
  const bottleOz = entries.filter((e: Draft) => e.kind === 'bottle' && +new Date(e.at) >= since8).reduce((a: number, e: Draft) => a + (e.oz ?? 0), 0);
  const pumpOz = entries.filter((e: Draft) => e.kind === 'pump' && +new Date(e.at) >= since8).reduce((a: number, e: Draft) => a + (e.oz ?? 0), 0);

  const insert = async (kind: Kind, at: string, end: string | null, oz: number | null) => {
    const r = toRow(kind, base, at, end, oz);
    const { error } = await supabase.from(r.table).insert(r.row);
    if (error) Alert.alert('Error', error.message);
    await reload();
  };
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
    await insert(k, now, null, null);
  };
  const press = (k: Kind) => {
    tap();
    if (k === 'bottle') return setModal({ kind: 'bottle', at: new Date().toISOString(), end: null, oz: null });
    if (META[k].timed) { const a = active.find((e) => e.kind === k); return a ? stop(a) : start(k); }
    insert(k, new Date().toISOString(), null, null);
  };
  const onSave = async (d: Draft) => {
    const r = toRow(d.kind, base, d.at, d.end, d.oz);
    const { error } = d.id ? await supabase.from(r.table).update(r.row).eq('id', d.id) : await supabase.from(r.table).insert(r.row);
    if (error) Alert.alert('Error', error.message);
    setModal(null); reload();
  };
  const onDelete = async (d: Draft) => { await supabase.from(d.table!).delete().eq('id', d.id!); setModal(null); reload(); };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
      <Text style={{ color: t.sub, fontWeight: '600' }}>{new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[s.h1, { color: t.text }]}>{baby.name}</Text>
        <Pressable onPress={openFeedback} style={s.iconBtn}><Ionicons name="chatbox-ellipses-outline" size={22} color={t.accent} /></Pressable>
      </View>

      {active.map((e, i) => (
        <View key={(e.id ?? '') + i} style={[s.card, { backgroundColor: META[e.kind].color, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
          <View>
            <Text style={{ color: t.ink, fontWeight: '700' }}>{META[e.kind].emoji} {META[e.kind].label}</Text>
            <Elapsed since={e.at} style={{ color: t.ink, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] }} />
          </View>
          <View style={{ gap: 8 }}>
            {META[e.kind].grp === 'nurse' && (
              <Pressable onPress={() => { tap(); start(e.kind === 'nurseL' ? 'nurseR' : 'nurseL'); }} style={s.pill}><Text style={{ color: t.ink, fontWeight: '700' }}>Switch side</Text></Pressable>
            )}
            <Pressable onPress={() => stop(e)} style={[s.pill, { backgroundColor: t.ink }]}><Text style={{ color: '#fff', fontWeight: '700' }}>{e.kind === 'sleep' ? 'Wake up' : 'Stop'}</Text></Pressable>
          </View>
        </View>
      ))}

      {feed.on && lastFeed ? (
        <Card t={t} style={overdue ? { backgroundColor: PAL.peach } : undefined}>
          <Text style={{ color: overdue ? t.ink : t.sub, fontSize: 12 }}>Next feed (every {feed.hours}h from the start)</Text>
          <Text style={{ color: overdue ? t.ink : t.text, fontWeight: '700', marginTop: 4, fontSize: 16 }}>{overdue ? `Overdue by ${fmtDur(-nextDiff)}` : `Around ${clock(new Date(nextAt).toISOString())} · in ${fmtDur(nextDiff)}`}</Text>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
        <Card t={t} style={{ flex: 1, marginBottom: 0 }}><Text style={{ color: t.sub, fontSize: 12 }}>Last fed</Text><Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>{lastFeed ? ago(lastFeed.at) : '—'}</Text></Card>
        <Card t={t} style={{ flex: 1, marginBottom: 0 }}><Text style={{ color: t.sub, fontSize: 12 }}>Last diaper</Text><Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>{lastDiaper ? ago(lastDiaper.at) : '—'}</Text></Card>
        <Card t={t} style={{ flex: 1, marginBottom: 0 }}><Text style={{ color: t.sub, fontSize: 12 }}>Slept (24h)</Text><Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>{fmtDur(Math.round(sleepMin))}</Text></Card>
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
        <Card t={t} style={{ flex: 1, marginBottom: 0 }}><Text style={{ color: t.sub, fontSize: 12 }}>🍼 Bottle since 8 AM</Text><Text style={{ color: t.text, fontWeight: '800', marginTop: 4, fontSize: 20 }}>{fmtOz(bottleOz)}</Text></Card>
        <Card t={t} style={{ flex: 1, marginBottom: 0 }}><Text style={{ color: t.sub, fontSize: 12 }}>🥛 Pumped since 8 AM</Text><Text style={{ color: t.text, fontWeight: '800', marginTop: 4, fontSize: 20 }}>{fmtOz(pumpOz)}</Text></Card>
      </View>

      <View style={s.grid}>
        {TILES.map((k) => {
          const on = active.some((e) => e.kind === k);
          return (
            <Pressable key={k} onPress={() => press(k)} style={({ pressed }) => [s.tile, { backgroundColor: META[k].color, opacity: pressed ? 0.7 : 1, borderWidth: on ? 2 : 0, borderColor: t.ink }]}>
              <Text style={{ fontSize: 26 }}>{META[k].emoji}</Text>
              <Text style={{ color: t.ink, fontWeight: '700', fontSize: 12, marginTop: 4 }}>{on ? (k === 'sleep' ? 'Wake' : 'Stop') : META[k].label}</Text>
            </Pressable>
          );
        })}
        <Pressable onPress={() => { tap(); setModal({ kind: 'bottle', at: new Date().toISOString(), end: null, oz: null }); }} style={[s.tile, { backgroundColor: t.line }]}>
          <Ionicons name="add" size={28} color={t.text} />
          <Text style={{ color: t.text, fontWeight: '700', fontSize: 12 }}>Past entry</Text>
        </Pressable>
      </View>

      <Text style={{ color: t.sub, marginTop: 14 }}>Last 24 hours: {last24.filter((e: Draft) => FEEDS.includes(e.kind)).length} feeds · {last24.filter((e: Draft) => e.kind === 'pee').length} pee · {last24.filter((e: Draft) => e.kind === 'poop').length} poop</Text>
      <Text style={[s.h2, { color: t.text }]}>Recent</Text>
      {entries.slice(0, 25).map((e: Draft, i: number) => (
        <Pressable key={(e.id ?? '') + i} onPress={() => setModal(e)} style={[s.row, { backgroundColor: t.card }]}>
          <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: META[e.kind].color, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Text style={{ fontSize: 18 }}>{META[e.kind].emoji}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>{META[e.kind].label}</Text>
            {detail(e) ? <Text style={{ color: t.sub, fontSize: 13 }}>{detail(e)}</Text> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: t.text }}>{clock(e.at)}</Text>
            <Text style={{ color: t.sub, fontSize: 12 }}>{ago(e.at)}</Text>
          </View>
        </Pressable>
      ))}
      {entries.length === 0 && <Text style={{ color: t.sub }}>Nothing logged yet. Tap a tile above to start.</Text>}
      <EntryModal t={t} draft={modal} onClose={() => setModal(null)} onSave={onSave} onDelete={onDelete} />
    </ScrollView>
  );
}

const QUICK = ['Feed', 'Vitamin D', 'Medicine', 'Appointment', 'Bath'];
function Schedule({ t, familyId, babyId }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(new Date(Date.now() + 3600000));
  const [lead, setLead] = useState(10);
  const load = useCallback(async () => {
    const { data } = await supabase.from('schedule_items').select('*').eq('family_id', familyId).gte('starts_at', new Date().toISOString()).order('starts_at').limit(30);
    setItems(data ?? []);
  }, [familyId]);
  useEffect(() => { load(); }, [load]);
  const add = async () => {
    if (!title.trim()) return Alert.alert('Add a title first');
    const { error } = await supabase.from('schedule_items').insert({ family_id: familyId, baby_id: babyId, title: title.trim(), starts_at: when.toISOString(), remind_minutes_before: lead });
    if (error) return Alert.alert('Error', error.message);
    tap(); setTitle(''); await load(); syncNotifications(familyId);
  };
  const del = async (id: string) => { await supabase.from('schedule_items').delete().eq('id', id); await load(); syncNotifications(familyId); };
  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
      <Text style={[s.h1, { color: t.text }]}>Schedule</Text>
      <Card t={t}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{QUICK.map((q) => <Chip key={q} t={t} label={q} on={title === q} onPress={() => setTitle(q)} />)}</View>
        <Input t={t} placeholder="What is it?" value={title} onChangeText={setTitle} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={{ color: t.text, fontSize: 16 }}>When</Text>
          <DateTimePicker value={when} mode="datetime" display="compact" themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => d && setWhen(d)} />
        </View>
        <Text style={{ color: t.sub, marginBottom: 6 }}>Remind me</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[[0, 'On time'], [10, '10 min before'], [30, '30 min before']].map(([v, l]) => <Chip key={String(v)} t={t} label={l} on={lead === v} onPress={() => setLead(v as number)} />)}
        </View>
        <Btn t={t} label="Add to schedule" onPress={add} />
      </Card>
      <Text style={{ color: t.sub, marginBottom: 8 }}>Reminders are set on each phone when it opens the app.</Text>
      {items.map((i) => (
        <View key={i.id} style={[s.row, { backgroundColor: t.card }]}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontWeight: '600' }}>{i.title}</Text>
            <Text style={{ color: t.sub, fontSize: 13 }}>{new Date(i.starts_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
          </View>
          <Pressable onPress={() => Alert.alert('Delete this reminder?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => del(i.id) }])}><Ionicons name="trash-outline" size={20} color={t.sub} /></Pressable>
        </View>
      ))}
      {items.length === 0 && <Text style={{ color: t.sub }}>Nothing coming up.</Text>}
    </ScrollView>
  );
}

function Tips({ t }: { t: T }) {
  const [tips, setTips] = useState<any[]>([]);
  useEffect(() => { supabase.from('tips').select('*').order('topic').then(({ data }) => setTips(data ?? [])); }, []);
  return (
    <FlatList contentContainerStyle={{ padding: 16 }} data={tips} keyExtractor={(i) => i.id}
      ListHeaderComponent={<Text style={[s.h1, { color: t.text }]}>Tips</Text>}
      renderItem={({ item }) => (
        <Card t={t} style={{ borderLeftWidth: 5, borderLeftColor: PAL.pump }}>
          <Text style={[s.h2, { color: t.text, marginTop: 0 }]}>{item.title}</Text>
          <Text style={{ color: t.text, marginVertical: 6, lineHeight: 21 }}>{item.summary}</Text>
          <Pressable onPress={() => Linking.openURL(item.source_url)}><Text style={{ color: t.accent, fontWeight: '600' }}>Source: {item.source_name} ›</Text></Pressable>
        </Card>
      )}
      ListFooterComponent={<Text style={{ color: t.sub, fontSize: 12, margin: 12 }}>General information only, not medical advice. Call your pediatrician with any concern.</Text>} />
  );
}

function Community({ t }: { t: T }) {
  const [posts, setPosts] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const load = useCallback(async () => {
    const { data } = await supabase.from('posts').select('id, body, author_id, created_at').order('created_at', { ascending: false }).limit(50);
    setPosts(data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const post = async () => {
    if (!body.trim()) return;
    const { error } = await supabase.from('posts').insert({ body });
    if (error) return Alert.alert('Error', error.message);
    setBody(''); load();
  };
  const report = (id: string) => Alert.alert('Report this post?', '', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Report', style: 'destructive', onPress: async () => { await supabase.from('reports').insert({ post_id: id, reason: 'reported by user' }); Alert.alert('Thanks, we will review it.'); } },
  ]);
  const block = async (uid: string) => { await supabase.from('blocks').insert({ blocked_id: uid }); load(); };
  return (
    <FlatList {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }} data={posts} keyExtractor={(i) => i.id}
      ListHeaderComponent={<View>
        <Text style={[s.h1, { color: t.text }]}>Community</Text>
        <Text style={{ color: t.sub, marginBottom: 8 }}>Share what you learned. Do not post your baby's full name, photos or location.</Text>
        <Input t={t} style={{ height: 80 }} multiline placeholder="Share a tip or ask for support" value={body} onChangeText={setBody} />
        <Btn t={t} label="Post" onPress={post} />
        <View style={{ height: 14 }} />
      </View>}
      renderItem={({ item }) => (
        <Card t={t}>
          <Text style={{ color: t.text, lineHeight: 21 }}>{item.body}</Text>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
            <Text style={{ color: t.sub, fontSize: 12 }}>{ago(item.created_at)}</Text>
            <Pressable onPress={() => report(item.id)}><Text style={{ color: t.accent, fontSize: 12 }}>Report</Text></Pressable>
            <Pressable onPress={() => block(item.author_id)}><Text style={{ color: t.accent, fontSize: 12 }}>Block</Text></Pressable>
          </View>
        </Card>
      )} />
  );
}

const ASKS = ['How often should a newborn eat?', 'How many wet diapers are normal?', 'How much should a newborn sleep?'];
function Ask({ t, entries, baby }: any) {
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!q.trim()) return;
    setBusy(true); setA('');
    const since = Date.now() - 86400000;
    const l = entries.filter((e: Draft) => +new Date(e.at) >= since);
    const lastFeed = entries.find((e: Draft) => FEEDS.includes(e.kind));
    const sleepMin = Math.round(l.filter((e: Draft) => e.kind === 'sleep').reduce((x: number, e: Draft) => x + mins(e.at, e.end), 0));
    const age = baby?.birth_date ? `${Math.max(0, Math.floor((Date.now() - +new Date(baby.birth_date)) / 86400000))} days old. ` : '';
    const summary = `${age}Last 24h: ${l.filter((e: Draft) => FEEDS.includes(e.kind)).length} feedings, ${l.filter((e: Draft) => e.kind === 'pee').length} wet diapers, ${l.filter((e: Draft) => e.kind === 'poop').length} dirty diapers, about ${sleepMin} minutes of sleep logged.${lastFeed ? ` Last feeding ${mins(lastFeed.at, null)} minutes ago.` : ''}`;
    let userKey: string | null = null, userProvider: string | null = null;
    try { userKey = await SecureStore.getItemAsync('ai_key'); userProvider = await SecureStore.getItemAsync('ai_provider'); } catch {}
    const { data, error } = await supabase.functions.invoke('ask-ai', { body: { question: q, logSummary: summary, userKey: userKey || undefined, userProvider: userProvider || undefined } });
    let msg = data?.answer ?? data?.error ?? 'No answer.';
    if (error) { msg = 'The assistant is not available right now.'; try { const j = await (error as any).context.json(); if (j?.error) msg = j.error; } catch {} }
    setBusy(false); setA(msg);
  };
  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
      <Text style={[s.h1, { color: t.text }]}>Ask</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{ASKS.map((x) => <Chip key={x} t={t} label={x} on={false} onPress={() => setQ(x)} />)}</View>
      <Input t={t} style={{ height: 90 }} multiline placeholder="Ask about feeding, sleep, diapers..." value={q} onChangeText={setQ} />
      <Btn t={t} label={busy ? 'Thinking...' : 'Ask'} onPress={send} />
      {a ? <Card t={t} style={{ marginTop: 12 }}><Text style={{ color: t.text, lineHeight: 22 }}>{a}</Text></Card> : null}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>AI can be wrong and is not a doctor. For fever in a baby under 3 months, trouble breathing, or any emergency, call your pediatrician or 911.</Text>
    </ScrollView>
  );
}

function Settings({ t, familyId, baby, onChange, feed, setFeed, openFeedback }: any) {
  const [name, setName] = useState(baby.name);
  const [birth, setBirth] = useState<Date | null>(baby.birth_date ? new Date(baby.birth_date + 'T12:00:00') : null);
  const [code, setCode] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [provider, setProvider] = useState('gemini');
  const [key, setKey] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [custom, setCustom] = useState('');
  useEffect(() => {
    supabase.from('families').select('invite_code').eq('id', familyId).then(({ data }) => setCode(data?.[0]?.invite_code ?? ''));
    supabase.from('family_members').select('display_name').eq('family_id', familyId).then(({ data }) => setMembers(data ?? []));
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
  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 260 }}>
      <Text style={[s.h1, { color: t.text }]}>Settings</Text>
      <Btn t={t} label="💬 Send feedback" onPress={openFeedback} />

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
      </Card>

      <Text style={[s.h2, { color: t.text }]}>Baby</Text>
      <Input t={t} placeholder="Baby's name" value={name} onChangeText={setName} />
      <Card t={t}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: t.text, fontSize: 16 }}>Birth date</Text>
          {birth ? <DateTimePicker value={birth} mode="date" display="compact" maximumDate={new Date()} themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => d && setBirth(d)} /> : <Pressable onPress={() => setBirth(new Date())}><Text style={{ color: t.accent, fontWeight: '600' }}>Set date</Text></Pressable>}
        </View>
      </Card>
      <Btn t={t} label="Save baby" onPress={saveBaby} />

      <Text style={[s.h2, { color: t.text }]}>Family</Text>
      <Card t={t}>
        <Text style={{ color: t.sub, fontSize: 12 }}>Invite code</Text>
        <Text selectable style={{ color: t.text, fontSize: 26, fontWeight: '800', letterSpacing: 2, marginVertical: 6 }}>{code}</Text>
        <Text style={{ color: t.sub, marginBottom: 10 }}>Members: {members.map((m) => m.display_name).join(', ') || '—'}</Text>
        <Btn t={t} soft label="Share invite code" onPress={() => Share.share({ message: `Join our family on Newborn Rhythm. Invite code: ${code}` })} />
      </Card>

      <Text style={[s.h2, { color: t.text }]}>Ask AI</Text>
      <Card t={t}>
        <Text style={{ color: t.text, marginBottom: 6, fontWeight: '600' }}>{hasKey ? `Using your own ${provider === 'groq' ? 'Groq' : 'Gemini'} key` : 'Using the built-in Gemini AI'}</Text>
        <Text style={{ color: t.sub, marginBottom: 10 }}>Ask works without any setup. If you want to use your own AI instead, paste its key below. Gemini and Groq keys are recognized automatically. The key stays only on this iPhone.</Text>
        <Input t={t} placeholder="Paste your own key (optional)" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={setKey} />
        <Btn t={t} label="Save key" onPress={saveKey} />
        {hasKey && <View style={{ marginTop: 10 }}><Btn t={t} soft label="Remove my key" onPress={removeKey} /></View>}
        <Pressable onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}><Text style={{ color: t.accent, marginTop: 12, fontWeight: '600' }}>Get a free Gemini key ›</Text></Pressable>
      </Card>

      <View style={{ height: 20 }} />
      <Btn t={t} soft label="Sign out" onPress={() => supabase.auth.signOut()} />
      <Text style={{ color: t.sub, textAlign: 'center', marginTop: 16, fontSize: 12 }}>Newborn Rhythm version {VERSION}</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 32, fontWeight: '800', marginBottom: 12 },
  h2: { fontSize: 18, fontWeight: '700', marginVertical: 10 },
  input: { padding: 14, borderRadius: 14, marginBottom: 10, fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '23%', aspectRatio: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, marginBottom: 8 },
  card: { padding: 14, borderRadius: 18, marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  pill: { backgroundColor: '#ffffffaa', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, alignItems: 'center' },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#8E86E822' },
  tabbar: { flexDirection: 'row', paddingBottom: Platform.OS === 'ios' ? 6 : 0, borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8 },
});
