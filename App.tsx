import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Linking, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View, useColorScheme } from 'react-native';
import * as Notifications from 'expo-notifications';
import { supabase } from './lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

type Tab = 'Today' | 'Schedule' | 'Tips' | 'Community' | 'Ask';
const TABS: Tab[] = ['Today', 'Schedule', 'Tips', 'Community', 'Ask'];
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

function useTheme() {
  const dark = useColorScheme() === 'dark';
  return { dark, bg: dark ? '#000' : '#F2F2F7', card: dark ? '#1C1C1E' : '#fff', text: dark ? '#fff' : '#000', sub: '#8E8E93', blue: '#007AFF' };
}

export default function App() {
  const t = useTheme();
  const [session, setSession] = useState<any>(null);
  const [ready, setReady] = useState(false);
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [babyId, setBabyId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('Today');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadFamily = useCallback(async () => {
    if (!session) return;
    const { data: m } = await supabase.from('family_members').select('family_id').limit(1);
    const fid = m?.[0]?.family_id ?? null;
    setFamilyId(fid);
    if (fid) {
      const { data: b } = await supabase.from('babies').select('id').eq('family_id', fid).limit(1);
      setBabyId(b?.[0]?.id ?? null);
    }
  }, [session]);
  useEffect(() => { loadFamily(); }, [loadFamily]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  if (!session) return <Auth t={t} />;
  if (!familyId || !babyId) return <Setup t={t} familyId={familyId} onDone={loadFamily} />;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ flex: 1 }}>
        {tab === 'Today' && <Today t={t} familyId={familyId} babyId={babyId} />}
        {tab === 'Schedule' && <Schedule t={t} familyId={familyId} babyId={babyId} />}
        {tab === 'Tips' && <Tips t={t} />}
        {tab === 'Community' && <Community t={t} />}
        {tab === 'Ask' && <Ask t={t} familyId={familyId} />}
      </View>
      <View style={[s.tabbar, { backgroundColor: t.card }]}>
        {TABS.map((x) => (
          <Pressable key={x} style={s.tab} onPress={() => setTab(x)}>
            <Text style={{ color: tab === x ? t.blue : t.sub, fontWeight: tab === x ? '700' : '500', fontSize: 12 }}>{x}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

function Auth({ t }: any) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [signup, setSignup] = useState(false);
  const go = async () => {
    const fn = signup ? supabase.auth.signUp({ email, password: pw }) : supabase.auth.signInWithPassword({ email, password: pw });
    const { error } = await fn;
    if (error) Alert.alert('Sign in', error.message);
    else if (signup) Alert.alert('Check your email', 'Confirm your email if asked, then sign in.');
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bg, padding: 24, justifyContent: 'center' }}>
      <Text style={[s.h1, { color: t.text }]}>Newborn Rhythm</Text>
      <TextInput style={[s.input, { backgroundColor: t.card, color: t.text }]} placeholder="Email" placeholderTextColor={t.sub} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={[s.input, { backgroundColor: t.card, color: t.text }]} placeholder="Password" placeholderTextColor={t.sub} secureTextEntry value={pw} onChangeText={setPw} />
      <Btn t={t} label={signup ? 'Create account' : 'Sign in'} onPress={go} />
      <Pressable onPress={() => setSignup(!signup)}><Text style={{ color: t.blue, textAlign: 'center', marginTop: 16 }}>{signup ? 'Have an account? Sign in' : 'New here? Create account'}</Text></Pressable>
    </SafeAreaView>
  );
}

function Setup({ t, familyId, onDone }: any) {
  const [name, setName] = useState('');
  const [baby, setBaby] = useState('');
  const [code, setCode] = useState('');
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => { if (familyId) supabase.from('families').select('invite_code').eq('id', familyId).then(({ data }) => setMine(data?.[0]?.invite_code ?? null)); }, [familyId]);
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
      <ScrollView contentContainerStyle={{ padding: 24 }}>
        <Text style={[s.h1, { color: t.text }]}>Set up</Text>
        <TextInput style={[s.input, { backgroundColor: t.card, color: t.text }]} placeholder="Your name" placeholderTextColor={t.sub} value={name} onChangeText={setName} />
        {familyId ? (
          <Text style={{ color: t.text }}>Your invite code: {mine}. Add your baby to continue.</Text>
        ) : null}
        <TextInput style={[s.input, { backgroundColor: t.card, color: t.text }]} placeholder="Baby's first name" placeholderTextColor={t.sub} value={baby} onChangeText={setBaby} />
        <Btn t={t} label="Start new family" onPress={create} />
        <Text style={{ color: t.sub, textAlign: 'center', marginVertical: 16 }}>or join your partner</Text>
        <TextInput style={[s.input, { backgroundColor: t.card, color: t.text }]} placeholder="Invite code" placeholderTextColor={t.sub} autoCapitalize="none" value={code} onChangeText={setCode} />
        <Btn t={t} label="Join family" onPress={join} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Today({ t, familyId, babyId }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const load = useCallback(async () => {
    const [f, d, p] = await Promise.all([
      supabase.from('feedings').select('*').eq('family_id', familyId).order('started_at', { ascending: false }).limit(10),
      supabase.from('diapers').select('*').eq('family_id', familyId).order('logged_at', { ascending: false }).limit(10),
      supabase.from('pumpings').select('*').eq('family_id', familyId).order('started_at', { ascending: false }).limit(10),
    ]);
    const all = [
      ...(f.data ?? []).map((x: any) => ({ id: x.id, at: x.started_at, label: x.kind === 'bottle' ? `Bottle ${x.amount_oz ?? ''} oz` : `Nursing ${x.side ?? ''}` })),
      ...(d.data ?? []).map((x: any) => ({ id: x.id, at: x.logged_at, label: `Diaper: ${x.kind}` })),
      ...(p.data ?? []).map((x: any) => ({ id: x.id, at: x.started_at, label: `Pumping ${x.amount_oz ?? ''} oz` })),
    ].sort((a, b) => +new Date(b.at) - +new Date(a.at));
    setRows(all.slice(0, 20));
  }, [familyId]);
  useEffect(() => { load(); }, [load]);

  const ask = (title: string, cb: (v: string) => Promise<any>) =>
    Alert.prompt ? Alert.prompt(title, 'Ounces', async (v) => { await cb(v); load(); }, 'plain-text', '', 'decimal-pad') : null;
  const insert = async (table: string, row: any) => { const { error } = await supabase.from(table).insert(row); if (error) Alert.alert('Error', error.message); load(); };

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Text style={[s.h1, { color: t.text }]}>Today</Text>
      <View style={s.grid}>
        <Tile t={t} color="#FF9500" label="Bottle" onPress={() => ask('Bottle', (v) => insert('feedings', { family_id: familyId, baby_id: babyId, kind: 'bottle', amount_oz: parseFloat(v) || null }))} />
        <Tile t={t} color="#FF2D55" label="Nurse L" onPress={() => insert('feedings', { family_id: familyId, baby_id: babyId, kind: 'breast', side: 'left' })} />
        <Tile t={t} color="#FF2D55" label="Nurse R" onPress={() => insert('feedings', { family_id: familyId, baby_id: babyId, kind: 'breast', side: 'right' })} />
        <Tile t={t} color="#34C759" label="Pee" onPress={() => insert('diapers', { family_id: familyId, baby_id: babyId, kind: 'pee' })} />
        <Tile t={t} color="#8E5A2B" label="Poop" onPress={() => insert('diapers', { family_id: familyId, baby_id: babyId, kind: 'poop' })} />
        <Tile t={t} color="#AF52DE" label="Pump" onPress={() => ask('Pumped', (v) => insert('pumpings', { family_id: familyId, side: 'both', amount_oz: parseFloat(v) || null }))} />
      </View>
      <Text style={[s.h2, { color: t.text }]}>Recent</Text>
      {rows.map((r) => (
        <View key={r.id} style={[s.row, { backgroundColor: t.card }]}>
          <Text style={{ color: t.text }}>{r.label}</Text>
          <Text style={{ color: t.sub }}>{ago(r.at)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function Schedule({ t, familyId, babyId }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const load = useCallback(async () => {
    const { data } = await supabase.from('schedule_items').select('*').eq('family_id', familyId).gte('starts_at', new Date().toISOString()).order('starts_at').limit(30);
    setItems(data ?? []);
  }, [familyId]);
  useEffect(() => { load(); }, [load]);
  const add = async (hours: number) => {
    if (!title.trim()) return Alert.alert('Add a title first');
    const when = new Date(Date.now() + hours * 3600000);
    const { error } = await supabase.from('schedule_items').insert({ family_id: familyId, baby_id: babyId, title, starts_at: when.toISOString() });
    if (error) return Alert.alert('Error', error.message);
    const perm = await Notifications.requestPermissionsAsync();
    if (perm.granted) {
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Newborn Rhythm', body: title },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(when.getTime() - 10 * 60000) },
      });
    }
    setTitle(''); load();
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Text style={[s.h1, { color: t.text }]}>Schedule</Text>
      <TextInput style={[s.input, { backgroundColor: t.card, color: t.text }]} placeholder="e.g. Feed, pediatrician, medicine" placeholderTextColor={t.sub} value={title} onChangeText={setTitle} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 3, 24].map((h) => (<View key={h} style={{ flex: 1 }}><Btn t={t} label={h === 24 ? 'Tomorrow' : `In ${h}h`} onPress={() => add(h)} /></View>))}
      </View>
      <Text style={{ color: t.sub, marginVertical: 8 }}>Reminders fire 10 minutes before.</Text>
      {items.map((i) => (
        <View key={i.id} style={[s.row, { backgroundColor: t.card }]}>
          <Text style={{ color: t.text }}>{i.title}</Text>
          <Text style={{ color: t.sub }}>{new Date(i.starts_at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function Tips({ t }: any) {
  const [tips, setTips] = useState<any[]>([]);
  useEffect(() => { supabase.from('tips').select('*').order('topic').then(({ data }) => setTips(data ?? [])); }, []);
  return (
    <FlatList contentContainerStyle={{ padding: 16 }} data={tips} keyExtractor={(i) => i.id}
      ListHeaderComponent={<Text style={[s.h1, { color: t.text }]}>Tips</Text>}
      renderItem={({ item }) => (
        <View style={[s.card, { backgroundColor: t.card }]}>
          <Text style={[s.h2, { color: t.text }]}>{item.title}</Text>
          <Text style={{ color: t.text, marginVertical: 6 }}>{item.summary}</Text>
          <Pressable onPress={() => Linking.openURL(item.source_url)}><Text style={{ color: t.blue }}>Source: {item.source_name}</Text></Pressable>
        </View>
      )}
      ListFooterComponent={<Text style={{ color: t.sub, fontSize: 12, margin: 12 }}>General information only, not medical advice. Call your pediatrician with any concern.</Text>} />
  );
}

function Community({ t }: any) {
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
    <FlatList contentContainerStyle={{ padding: 16 }} data={posts} keyExtractor={(i) => i.id}
      ListHeaderComponent={<View>
        <Text style={[s.h1, { color: t.text }]}>Community</Text>
        <Text style={{ color: t.sub, marginBottom: 8 }}>Share what you learned. Do not post your baby's full name, photos or location.</Text>
        <TextInput style={[s.input, { backgroundColor: t.card, color: t.text, height: 80 }]} multiline placeholder="Share a tip or ask for support" placeholderTextColor={t.sub} value={body} onChangeText={setBody} />
        <Btn t={t} label="Post" onPress={post} />
      </View>}
      renderItem={({ item }) => (
        <View style={[s.card, { backgroundColor: t.card }]}>
          <Text style={{ color: t.text }}>{item.body}</Text>
          <View style={{ flexDirection: 'row', gap: 16, marginTop: 8 }}>
            <Text style={{ color: t.sub, fontSize: 12 }}>{ago(item.created_at)}</Text>
            <Pressable onPress={() => report(item.id)}><Text style={{ color: t.blue, fontSize: 12 }}>Report</Text></Pressable>
            <Pressable onPress={() => block(item.author_id)}><Text style={{ color: t.blue, fontSize: 12 }}>Block</Text></Pressable>
          </View>
        </View>
      )} />
  );
}

function Ask({ t, familyId }: any) {
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true); setA('');
    const since = new Date(Date.now() - 24 * 3600000).toISOString();
    const [f, d] = await Promise.all([
      supabase.from('feedings').select('id').eq('family_id', familyId).gte('started_at', since),
      supabase.from('diapers').select('kind').eq('family_id', familyId).gte('logged_at', since),
    ]);
    const summary = `Last 24h: ${f.data?.length ?? 0} feedings, ${(d.data ?? []).filter((x: any) => x.kind !== 'poop').length} wet diapers, ${(d.data ?? []).filter((x: any) => x.kind !== 'pee').length} dirty diapers.`;
    const { data, error } = await supabase.functions.invoke('ask-ai', { body: { question: q, logSummary: summary } });
    setBusy(false);
    setA(error ? 'The assistant is not available right now.' : data?.answer ?? data?.error ?? 'No answer.');
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 16 }}>
      <Text style={[s.h1, { color: t.text }]}>Ask</Text>
      <TextInput style={[s.input, { backgroundColor: t.card, color: t.text, height: 90 }]} multiline placeholder="Ask about feeding, sleep, diapers..." placeholderTextColor={t.sub} value={q} onChangeText={setQ} />
      <Btn t={t} label={busy ? 'Thinking...' : 'Ask'} onPress={send} />
      {a ? <View style={[s.card, { backgroundColor: t.card, marginTop: 12 }]}><Text style={{ color: t.text }}>{a}</Text></View> : null}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>AI can be wrong and is not a doctor. For fever in a baby under 3 months, trouble breathing, or any emergency, call your pediatrician or 911.</Text>
    </ScrollView>
  );
}

const Btn = ({ t, label, onPress }: any) => (
  <Pressable onPress={onPress} style={{ backgroundColor: t.blue, padding: 14, borderRadius: 12, alignItems: 'center' }}>
    <Text style={{ color: '#fff', fontWeight: '600' }}>{label}</Text>
  </Pressable>
);
const Tile = ({ t, color, label, onPress }: any) => (
  <Pressable onPress={onPress} style={{ width: '31%', aspectRatio: 1, backgroundColor: color, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: '#fff', fontWeight: '700' }}>{label}</Text>
  </Pressable>
);

const s = StyleSheet.create({
  h1: { fontSize: 32, fontWeight: '800', marginBottom: 12 },
  h2: { fontSize: 18, fontWeight: '700', marginVertical: 8 },
  input: { padding: 14, borderRadius: 12, marginBottom: 10, fontSize: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
  row: { flexDirection: 'row', justifyContent: 'space-between', padding: 14, borderRadius: 12, marginBottom: 8 },
  card: { padding: 14, borderRadius: 14, marginBottom: 10 },
  tabbar: { flexDirection: 'row', paddingBottom: Platform.OS === 'ios' ? 8 : 0, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#8884' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12 },
});
