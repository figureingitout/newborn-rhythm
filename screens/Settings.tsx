import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Switch, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';
import { CHANGELOG } from '../lib/changelog';
import { apply, enable, fmtHours, normalize, quarter, step, valid } from '../lib/feedingIntervals';
import { Avatar, PhotoControls, usePhoto } from '../lib/photo';
import { DateField } from '../lib/pickers';
import { currentUserId, supabase } from '../lib/supabase';
import { Btn, F, Input, KB, tap } from '../lib/ui';
import * as usage from '../lib/analytics';
import AdminReport from './AdminReport';
import { firstName, splitName } from '../lib/kids';
import ChangePassword from './ChangePassword';
import { needsName, saveName } from './Family';

const shadow = { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } };
const num = (v: string) => Number(v.trim().replace(',', '.') || NaN);

export const Group = ({ t, title, note, children }: any) => (
  <View style={{ marginBottom: 14 }}>
    {title ? <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', marginLeft: 6, marginBottom: 6 }}>{title}</Text> : null}
    <View style={[{ backgroundColor: t.card, borderRadius: 22, paddingHorizontal: 14 }, shadow]}>
      {React.Children.toArray(children).map((c, i) => <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: t.line } : null}>{c}</View>)}
    </View>
    {note ? <Text style={{ color: t.sub, fontSize: 12.5, lineHeight: 17, marginHorizontal: 6, marginTop: 6 }}>{note}</Text> : null}
  </View>
);
export const Row = ({ t, icon, tint, label, value, onPress, right, color }: any) => (
  <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
    {icon ? <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Ionicons name={icon} size={18} color="#3A3448" /></View> : null}
    <Text style={{ color: color ?? t.text, fontFamily: F.bold, fontSize: 16, flex: 1 }}>{label}</Text>
    {value ? <Text numberOfLines={1} style={{ color: t.sub, fontFamily: F.semi, fontSize: 14, marginRight: 4, maxWidth: '50%' }}>{value}</Text> : null}
    {right !== undefined ? right : onPress ? <Ionicons name="chevron-forward" size={18} color={t.sub} /> : null}
  </Pressable>
);
export const Seg = ({ t, items, value, onChange, width }: any) => (
  <View style={{ flexDirection: 'row', backgroundColor: t.line, borderRadius: 14, padding: 3, width }}>
    {items.map(([k, l]: any) => (
      <Pressable key={String(k)} accessibilityRole="button" accessibilityState={{ selected: value === k }} onPress={() => { tap(); usage.tapped(typeof l === 'string' ? 'Option: ' + l : 'Option'); onChange(k); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 9, paddingHorizontal: 4, borderRadius: 11, backgroundColor: value === k ? t.accent : 'transparent' }}>
        <Text numberOfLines={1} style={{ color: value === k ? '#fff' : t.text, fontFamily: F.bold, fontSize: 14 }}>{l}</Text>
      </Pressable>
    ))}
  </View>
);
const Pick = ({ t, label, ...p }: any) => <View style={{ paddingVertical: 12 }}><Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16, marginBottom: 8 }}>{label}</Text><Seg t={t} {...p} /></View>;
export const Toggle = ({ t, label, value, onChange }: any) => <Row t={t} label={label} right={<Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.line }} />} />;

const HOURS = [2, 2.5, 3, 4];
const PERIODS = [['morning', 'Morning', '5 AM to noon'], ['afternoon', 'Afternoon', 'noon to 5 PM'], ['evening', 'Evening', '5 to 9 PM'], ['overnight', 'Overnight', '9 PM to 5 AM']];

// One part of the day: minus and plus move it 15 minutes, and tapping the time lets you type hours.
function StepRow({ t, label, when, usual, value, onChange }: any) {
  const [typing, setTyping] = useState<string | null>(null);
  const done = () => {
    const v = typing ?? '';
    setTyping(null);
    if (!v.trim() || num(v) === value) return;
    if (!valid(num(v))) return Alert.alert('Check hours', 'Enter 0.5 to 12 hours.');
    onChange(num(v));
  };
  const btn = (dir: 1 | -1) => {
    const next = step(value, dir), off = next === value;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}, 15 minutes ${dir > 0 ? 'more' : 'less'}`} disabled={off} hitSlop={6} onPress={() => { tap(); if (typing != null) done(); else onChange(next); }} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.line, opacity: off ? 0.4 : pressed ? 0.6 : 1 })}>
        <Ionicons name={dir > 0 ? 'add' : 'remove'} size={20} color={t.text} />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
        <Text style={{ color: t.sub, fontSize: 12.5 }}>{when}</Text>
        {usual ? <Text style={{ color: t.sub, fontSize: 12.5 }}>Usually {fmtHours(quarter(usual.hours))}</Text> : null}
      </View>
      {btn(-1)}
      {typing != null ? (
        <TextInput accessibilityLabel={`${label} hours`} autoFocus selectTextOnFocus keyboardType="decimal-pad" value={typing} onChangeText={setTyping} onBlur={done} style={{ width: 76, marginHorizontal: 4, paddingVertical: 8, borderRadius: 12, backgroundColor: t.line, color: t.text, textAlign: 'center', fontFamily: F.heavy, fontSize: 17 }} />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}, every ${fmtHours(value)}`} accessibilityHint="Type the hours" onPress={() => { tap(); setTyping(String(value)); }} style={{ width: 84, paddingVertical: 10 }}>
          <Text numberOfLines={1} style={{ color: t.text, textAlign: 'center', fontFamily: F.heavy, fontSize: 17 }}>{fmtHours(value)}</Text>
        </Pressable>
      )}
      {btn(1)}
    </View>
  );
}

// How long between feeds. Used here and on Feeding patterns, which also passes what baby usually does.
export function HowOften({ t, feed, setFeed, usual, name }: any) {
  const c = normalize(feed);
  const [other, setOther] = useState(false);
  const [typed, setTyped] = useState('');
  const custom = !HOURS.includes(feed.hours);
  const known = usual ? PERIODS.map(([k]) => k).filter((k) => usual[k]) : [];
  const saveHours = () => {
    const h = num(typed);
    if (!valid(h)) return Alert.alert('Enter a number from 0.5 to 12');
    setFeed({ ...feed, hours: h }); setTyped(''); setOther(false); tap();
  };
  return (
    <Group t={t} title="How often" note={c.smart ? 'Tap − or + to change by 15 minutes, or tap the time to type hours. Uses the time the last feed started. These are reminders, not feeding targets or instructions to wait.' : undefined}>
      <View style={{ paddingVertical: 12 }}><Seg t={t} items={[[false, 'Same all day'], [true, 'By time of day']]} value={!!c.smart} onChange={(v: boolean) => { if (v !== !!c.smart) setFeed(v ? enable(c) : { ...c, smart: false }); }} /></View>
      {!c.smart ? (
        <View style={{ paddingVertical: 12 }}>
          <Seg t={t} items={[...HOURS.map((h) => [h, `${h}h`]), [0, custom ? fmtHours(feed.hours) : 'Other']]} value={other || custom ? 0 : feed.hours} onChange={(h: number) => { setOther(!h); if (h) setFeed({ ...feed, hours: h }); }} />
          {other ? (
            <View style={{ marginTop: 12 }}>
              <Input t={t} style={{ backgroundColor: t.line }} placeholder="Hours, for example 2.75" keyboardType="decimal-pad" value={typed} onChangeText={setTyped} />
              <Btn t={t} label="Use these hours" onPress={saveHours} />
            </View>
          ) : null}
        </View>
      ) : null}
      {c.smart ? PERIODS.map(([k, l, when]) => <StepRow key={k} t={t} label={l} when={when} usual={usual?.[k]} value={c.blocks[k]} onChange={(h: number) => setFeed({ ...c, blocks: { ...c.blocks, [k]: h } })} />) : null}
      {c.smart && known.length ? (
        <Pressable accessibilityRole="button" onPress={() => { tap(); usage.tapped('Fill in from pattern'); setFeed(apply(c, usual, known)); }} style={{ paddingVertical: 14 }}><Text style={{ color: t.accent, fontFamily: F.bold, fontSize: 16, textAlign: 'center' }}>Fill in from {name}'s pattern</Text></Pressable>
      ) : null}
    </Group>
  );
}

function FeedPage({ t, feed, setFeed }: any) {
  return (
    <View>
      <Group t={t} note="Counts from the start of each feed."><Toggle t={t} label="Remind me to feed" value={feed.on} onChange={(v: boolean) => setFeed({ ...feed, on: v })} /></Group>
      <HowOften t={t} feed={feed} setFeed={setFeed} />
      <Group t={t} title="Alerts" note="Repeat sends the alert every 2 minutes, up to 3 more times, until you open the app. An iPhone on silent can still hold it back. Hold the notification to snooze.">
        <Pick t={t} label="Early heads-up" items={[[0, 'Off'], [10, '10 min'], [15, '15 min'], [30, '30 min']]} value={feed.lead} onChange={(v: number) => setFeed({ ...feed, lead: v })} />
        <Toggle t={t} label="Repeat at feed time" value={feed.alarm} onChange={(v: boolean) => setFeed({ ...feed, alarm: v })} />
        <Pick t={t} label="Snooze for" items={[[5, '5 min'], [10, '10 min'], [15, '15 min']]} value={feed.snooze} onChange={(v: number) => setFeed({ ...feed, snooze: v })} />
      </Group>
    </View>
  );
}

const asDate = (v?: string | null) => (v ? new Date(v + 'T12:00:00') : null);
const asIso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null);

const SEXES = [['girl', 'Girl'], ['boy', 'Boy']];

function NameRow({ t, label, value, onChange, placeholder, autoFocus }: any) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56 }}>
      <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder ?? label} placeholderTextColor={t.sub} returnKeyType="done" maxLength={40} autoFocus={autoFocus} autoCapitalize="words" style={{ flex: 1, textAlign: 'right', color: t.text, fontFamily: F.semi, fontSize: 16, paddingVertical: 14, marginLeft: 12 }} />
    </View>
  );
}

function BabyPage({ t, familyId, baby, phoneLook, onChange }: any) {
  const photoUri = usePhoto(baby.photo_path);
  const parts = splitName(baby);
  const [first, setFirst] = useState(parts.first);
  const [middle, setMiddle] = useState(parts.middle);
  const [last, setLast] = useState(parts.last);
  const [sex, setSex] = useState<string | null>(baby.sex ?? null);
  useEffect(() => { setSex(baby.sex ?? null); }, [baby.id, baby.sex]);
  const saveSex = async (v: string) => {
    if (v === baby.sex) return;
    setSex(v);
    const { error } = await supabase.from('babies').update({ sex: v }).eq('id', baby.id);
    if (error) { setSex(baby.sex ?? null); return Alert.alert('Could not save', error.message); }
    onChange();
  };
  const [birth, setBirth] = useState<Date | null>(asDate(baby.birth_date));
  const [busy, setBusy] = useState(false);
  useEffect(() => { const n = splitName(baby); setFirst(n.first); setMiddle(n.middle); setLast(n.last); setBirth(asDate(baby.birth_date)); }, [baby.id, baby.name, baby.middle_name, baby.last_name, baby.birth_date]);
  const changed = (!!first.trim() && (first.trim() !== parts.first || middle.trim() !== parts.middle || last.trim() !== parts.last)) || asIso(birth) !== (baby.birth_date ?? null);
  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from('babies').update({ name: first.trim() || parts.first, middle_name: middle.trim(), last_name: last.trim(), birth_date: asIso(birth) }).eq('id', baby.id);
    if (error) { setBusy(false); return Alert.alert('Could not save', error.message); }
    tap(); await onChange(); setBusy(false);
  };
  return (
    <View>
      <PhotoControls t={t} familyId={familyId} baby={baby} uri={photoUri} onChange={onChange} />
      <Group t={t}>
        <NameRow t={t} label="First name" value={first} onChange={setFirst} />
        <NameRow t={t} label="Middle name" value={middle} onChange={setMiddle} placeholder="Optional" />
        <NameRow t={t} label="Last name" value={last} onChange={setLast} placeholder="Optional" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
          <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>Birth date</Text>
          {birth ? <DateField t={t} value={birth} onChange={setBirth} max={new Date()} /> : <Pressable hitSlop={10} onPress={() => setBirth(new Date())}><Text style={{ color: t.accent, fontFamily: F.bold }}>Set date</Text></Pressable>}
        </View>
      </Group>
      <Group t={t} note="Sets the colors and small touches you see while this child is picked, on every phone in your family.">
        <View style={{ paddingVertical: 12 }}><Seg t={t} items={SEXES} value={sex ?? phoneLook} onChange={saveSex} /></View>
      </Group>
      {changed ? <Btn t={t} label={busy ? 'Saving...' : 'Save changes'} onPress={busy ? undefined : save} /> : null}
    </View>
  );
}

function AddKidPage({ t, familyId, count, onAdded }: any) {
  const [name, setName] = useState('');
  const [middle, setMiddle] = useState('');
  const [last, setLast] = useState('');
  const [birth, setBirth] = useState<Date | null>(new Date());
  const [sex, setSex] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const n = name.trim();
    if (!n) return Alert.alert('Type a name first');
    setBusy(true);
    const { data, error } = await supabase.from('babies').insert({ family_id: familyId, name: n, middle_name: middle.trim(), last_name: last.trim(), birth_date: asIso(birth), sex }).select('id').single();
    setBusy(false);
    if (error) return Alert.alert('Could not add', error.message);
    tap(); onAdded(data.id);
  };
  // Older versions of the app only know one child and would mix both children's logs.
  const confirm = () => (count === 1
    ? Alert.alert('Update every phone first', 'Make sure everyone in your family has the newest version of the app before adding a second child. Older versions would mix both children\'s logs together.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Add child', onPress: add }])
    : add());
  return (
    <View>
      <Group t={t}>
        <NameRow t={t} label="First name" value={name} onChange={setName} autoFocus />
        <NameRow t={t} label="Middle name" value={middle} onChange={setMiddle} placeholder="Optional" />
        <NameRow t={t} label="Last name" value={last} onChange={setLast} placeholder="Optional" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
          <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>Birth date</Text>
          {birth ? <DateField t={t} value={birth} onChange={setBirth} max={new Date()} /> : <Pressable hitSlop={10} onPress={() => setBirth(new Date())}><Text style={{ color: t.accent, fontFamily: F.bold }}>Set date</Text></Pressable>}
        </View>
        <View style={{ paddingVertical: 12 }}><Seg t={t} items={SEXES} value={sex} onChange={setSex} /></View>
      </Group>
      <Text style={{ color: t.sub, fontSize: 12.5, lineHeight: 17, marginHorizontal: 6, marginTop: -6, marginBottom: 14 }}>Girl or boy sets the colors and small touches you see while this child is picked. You can add a photo on the next page.</Text>
      <Btn t={t} label={busy ? 'Adding...' : 'Add child'} onPress={busy ? undefined : confirm} />
    </View>
  );
}

function KidRow({ t, kid, onPress }: any) {
  const uri = usePhoto(kid.photo_path);
  const born = asDate(kid.birth_date)?.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
      <Avatar uri={uri} size={48} t={t} sex={kid.sex} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text numberOfLines={1} style={{ color: t.text, fontFamily: F.heavy, fontSize: 18 }}>{firstName(kid)}</Text>
        <Text style={{ color: t.sub, fontFamily: F.semi, marginTop: 1 }}>{born ? `Born ${born}` : 'Add a birth date'}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.sub} />
    </Pressable>
  );
}

function FamilyPage({ t, familyId, code, members, me, reload }: any) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const save = async () => {
    const v = name.trim();
    if (!v) return Alert.alert('Type your name first');
    try { await saveName(familyId, v); tap(); setEditing(false); await reload(); } catch (e: any) { Alert.alert('Could not save', e?.message ?? 'Try again.'); }
  };
  return (
    <View>
      <Group t={t} title="Invite code" note="Anyone who joins with this code sees and adds to the same logs.">
        <View style={{ paddingVertical: 14 }}>
          <Text selectable style={{ color: t.text, fontSize: 28, fontFamily: F.heavy, letterSpacing: 3, textAlign: 'center', marginBottom: 12 }}>{code || '...'}</Text>
          <Btn t={t} label="Share invite code" onPress={() => { if (code) Share.share({ message: `Join our family on Newborn Rhythm. Invite code: ${code}` }); }} />
        </View>
      </Group>
      {members.length ? (
        <Group t={t} title="Members" note="Each person sets their own name.">
          {members.map((m: any) => {
            const mine = m.user_id === me, label = needsName(m.display_name) ? 'Name not set yet' : m.display_name;
            return (
              <View key={m.user_id}>
                <Row t={t} icon="person" tint={mine ? '#F8C8D4' : '#C5D0F7'} label={label + (mine ? ' (you)' : '')} value={mine ? 'Edit name' : m.role ?? 'parent'} onPress={mine ? () => { tap(); setName(needsName(m.display_name) ? '' : m.display_name); setEditing(!editing); } : undefined} />
                {mine && editing ? (
                  <View style={{ paddingBottom: 14 }}>
                    <Input t={t} style={{ backgroundColor: t.line }} placeholder="Your name" value={name} onChangeText={setName} maxLength={30} autoFocus />
                    <Btn t={t} label="Save my name" onPress={save} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </Group>
      ) : null}
    </View>
  );
}

function AiPage({ t, ai, setAi }: any) {
  const [key, setKey] = useState('');
  const save = async () => {
    const k = key.trim();
    if (k.length < 20) return Alert.alert('That key looks too short');
    const p = k.startsWith('gsk_') ? 'groq' : 'gemini';
    try { await SecureStore.setItemAsync('ai_key', k); await SecureStore.setItemAsync('ai_provider', p); setAi(p); setKey(''); Alert.alert('Saved', `Detected ${p === 'groq' ? 'Groq' : 'Gemini'}. Your key stays on this iPhone.`); } catch { Alert.alert('Could not save the key'); }
  };
  const remove = async () => { try { await SecureStore.deleteItemAsync('ai_key'); setAi(''); tap(); } catch { Alert.alert('Could not remove the key'); } };
  return (
    <View>
      <Group t={t} note="Ask works without any setup."><Row t={t} label="Using now" value={ai ? `Your own ${ai === 'groq' ? 'Groq' : 'Gemini'} key` : 'Built-in Gemini'} /></Group>
      <Group t={t} title="Use your own key (optional)" note="Gemini and Groq keys are recognized automatically. The key stays only on this iPhone.">
        <View style={{ paddingVertical: 14 }}>
          <Input t={t} style={{ backgroundColor: t.line }} placeholder="Paste your key" autoCapitalize="none" autoCorrect={false} secureTextEntry value={key} onChangeText={setKey} />
          <Btn t={t} label="Save key" onPress={save} />
        </View>
        {ai ? <Row t={t} label="Remove my key" color={t.accent} right={null} onPress={remove} /> : null}
        <Row t={t} label="Get a free Gemini key" onPress={() => Linking.openURL('https://aistudio.google.com/apikey')} />
      </Group>
    </View>
  );
}

function HelpPage({ t, version, links }: any) {
  const [log, setLog] = useState(false);
  return (
    <View>
      <Group t={t}>
        {links.support ? <Row t={t} label="Contact support" onPress={() => Linking.openURL('mailto:' + links.support)} /> : null}
        {links.privacy ? <Row t={t} label="Privacy policy" onPress={() => Linking.openURL(links.privacy)} /> : null}
        {links.terms ? <Row t={t} label="Terms and community rules" onPress={() => Linking.openURL(links.terms)} /> : null}
      </Group>
      <Group t={t}>
        <View style={{ paddingVertical: 14 }}>
          <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>Information only</Text>
          <Text style={{ color: t.sub, fontSize: 14, lineHeight: 20, marginTop: 3 }}>Newborn Rhythm keeps track of your own logs. It is not medical advice. Call your pediatrician with any concern.</Text>
        </View>
      </Group>
      <Group t={t}>
        <Row t={t} label="Version" value={version} />
        <Row t={t} label="Version history" right={<Ionicons name={log ? 'chevron-up' : 'chevron-down'} size={18} color={t.sub} />} onPress={() => { tap(); setLog(!log); }} />
        {log ? (
          <View style={{ paddingBottom: 14 }}>
            {CHANGELOG.map((c) => (
              <View key={c.v} style={{ marginTop: 12 }}>
                <Text style={{ color: t.text, fontSize: 13, fontFamily: F.bold }}>{c.v}</Text>
                {c.notes.map((n, i) => <Text key={i} style={{ color: t.sub, fontSize: 13, lineHeight: 18, marginTop: 2 }}>• {n}</Text>)}
              </View>
            ))}
          </View>
        ) : null}
      </Group>
    </View>
  );
}

function AccountPage({ t, deleteAccount, signOut }: any) {
  return (
    <View>
      <ChangePassword t={t} />
      <Group t={t}><Row t={t} label="Sign out" right={null} onPress={() => { tap(); signOut(); }} /></Group>
      <Group t={t} note="Asks you twice before anything is deleted."><Row t={t} label="Delete my account" color={t.dark ? '#FF8A8A' : '#B3363B'} onPress={deleteAccount} /></Group>
    </View>
  );
}

const TITLES: Record<string, string> = { admin: 'Usage report', feed: 'Feeding reminder', family: 'Family', look: 'Look', ai: 'Ask AI', account: 'Account', help: 'Help and about' };

export default function Settings({ active, t, familyId, baby, kids = [], setKid, photoUri, onChange, feed, setFeed, prefs, setPrefs, version, links, deleteAccount, signOut }: any) {
  const [page, setPage] = useState('');
  const [code, setCode] = useState('');
  const [members, setMembers] = useState<any[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [ai, setAi] = useState(''); // which own key is in use, empty for the built-in AI
  const loadMembers = useCallback(async () => {
    const [id, { data }] = await Promise.all([currentUserId(), supabase.from('family_members').select('user_id,display_name,role,created_at').eq('family_id', familyId).order('created_at')]);
    setMe(id);
    if (data) setMembers([...data].sort((a, b) => Number(b.user_id === id) - Number(a.user_id === id)));
  }, [familyId]);
  useEffect(() => {
    if (!active) return;
    supabase.from('families').select('invite_code').eq('id', familyId).then(({ data }) => { if (data?.[0]) setCode(data[0].invite_code ?? ''); });
    loadMembers().catch(() => {});
    (async () => { const k = await SecureStore.getItemAsync('ai_key'); setAi(k ? (await SecureStore.getItemAsync('ai_provider')) || 'gemini' : ''); })().catch(() => {});
  }, [familyId, active, loadMembers]);

  const go = (p: string) => () => { tap(); setPage(p); };
  // Usage report: which Settings pages people open. Child pages are grouped so no names or ids are sent.
  useEffect(() => { if (active) usage.view(page ? 'Settings/' + (page.startsWith('baby:') ? 'child' : page) : 'Settings'); }, [active, page]);
  const [admin, setAdmin] = useState(false);
  useEffect(() => { if (active) usage.isAdmin().then(setAdmin); }, [active]);
  const phoneLook = prefs.mode === 'boy' ? 'boy' : 'girl';
  const pageKid = page.startsWith('baby:') ? kids.find((k: any) => k.id === page.slice(5)) ?? null : null;
  const every = !feed.on ? 'Off' : normalize(feed).smart ? 'By time of day' : `Every ${fmtHours(feed.hours)}`;
  const look = `${(baby.sex ?? phoneLook) === 'boy' ? 'Boy' : 'Girl'} · ${prefs.appearance === 'light' ? 'Light' : prefs.appearance === 'dark' ? 'Dark' : 'Auto'}`;
  return (
    <ScrollView key={page} {...KB} scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 180 }}>
      {page ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14, marginTop: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Settings" onPress={go('')} hitSlop={12} style={[{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', marginRight: 12 }, shadow]}><Ionicons name="chevron-back" size={22} color={t.accent} /></Pressable>
          <Text numberOfLines={1} style={{ color: t.text, fontFamily: F.heavy, fontSize: 26, flex: 1 }}>{pageKid ? firstName(pageKid) : page === 'add' ? 'Add a child' : TITLES[page]}</Text>
        </View>
      ) : <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 32, marginBottom: 12 }}>Settings</Text>}

      {page === '' ? (
        <View>
          {admin ? <Group t={t} note="Only you can see this."><Row t={t} icon="stats-chart" tint="#CDE8D5" label="Usage report" onPress={go('admin')} /></Group> : null}
          <Group t={t}>
            {kids.map((k: any) => <KidRow key={k.id} t={t} kid={k} onPress={go(`baby:${k.id}`)} />)}
            <Row t={t} label="Add a child" color={t.accent} right={<Ionicons name="add-circle" size={22} color={t.accent} />} onPress={go('add')} />
          </Group>
          <Group t={t}>
            <Row t={t} icon="notifications" tint="#FBD9C0" label="Feeding reminder" value={every} onPress={go('feed')} />
            <Row t={t} icon="people" tint="#F8C8D4" label="Family and invite code" value={members.length ? String(members.length) : ''} onPress={go('family')} />
          </Group>
          <Group t={t}>
            <Row t={t} icon="color-palette" tint="#D8C9F2" label="Look" value={look} onPress={go('look')} />
            <Row t={t} icon="water" tint="#BFE0F5" label="Bottle and pump" right={<Seg t={t} width={120} items={[['ml', 'ml'], ['oz', 'oz']]} value={prefs.unit} onChange={(u: string) => setPrefs({ ...prefs, unit: u })} />} />
            <Row t={t} icon="sparkles" tint="#C5D0F7" label="Ask AI" value={ai ? 'Your key' : 'Built-in'} onPress={go('ai')} />
          </Group>
          <Group t={t}>
            <Row t={t} icon="person" tint="#E9D3BC" label="Account" onPress={go('account')} />
            <Row t={t} icon="help-circle" tint="#CDE8D5" label="Help and about" value={version} onPress={go('help')} />
          </Group>
        </View>
      ) : null}
      {page === 'feed' ? <FeedPage t={t} feed={feed} setFeed={setFeed} /> : null}
      {pageKid ? <BabyPage t={t} familyId={familyId} baby={pageKid} phoneLook={phoneLook} onChange={onChange} /> : null}
      {page === 'add' ? <AddKidPage t={t} familyId={familyId} count={kids.length} onAdded={async (id: string) => { await onChange(); setKid(id); setPage(`baby:${id}`); }} /> : null}
      {page === 'family' ? <FamilyPage t={t} familyId={familyId} code={code} members={members} me={me} reload={loadMembers} /> : null}
      {page === 'look' ? (
        <View>
          <Group t={t} note="Girl or boy is set on each child's page. Light or dark only changes this phone.">
            <Row t={t} label={`Girl or boy for ${firstName(baby)}`} value={(baby.sex ?? phoneLook) === 'boy' ? 'Boy' : 'Girl'} onPress={go(`baby:${baby.id}`)} />
            <Pick t={t} label="Light or dark" items={[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} value={prefs.appearance ?? 'auto'} onChange={(a: string) => setPrefs({ ...prefs, appearance: a })} />
          </Group>
          <Group t={t} title="Chat bubble" note="Hold the bubble, then drag it anywhere. It goes home when the app is closed."><Row t={t} label="Put it back in its spot" color={t.accent} right={null} onPress={() => { tap(); setPrefs({ ...prefs, fab: null }); }} /></Group>
          <Group t={t} title="Bottom tabs" note="Hold any tab at the bottom, then drag it where you want it. Each phone keeps its own order."><Row t={t} label="Put the tabs back" color={t.accent} right={null} onPress={() => { tap(); setPrefs({ ...prefs, tabs: null }); }} /></Group>
        </View>
      ) : null}
      {page === 'ai' ? <AiPage t={t} ai={ai} setAi={setAi} /> : null}
      {page === 'account' ? <AccountPage t={t} deleteAccount={deleteAccount} signOut={signOut} /> : null}
      {page === 'admin' && admin ? <AdminReport t={t} /> : null}
      {page === 'help' ? <HelpPage t={t} version={version} links={links} /> : null}
    </ScrollView>
  );
}
