import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { addToCalendar, askCalendar, loadCalMap, removeFromCalendar } from '../lib/calendar';
import { Btn, Card, Chip, F, Input, KB, SwipeRow, s, tap } from '../lib/ui';

const QUICK = ['Feed', 'Vitamin D', 'Medicine', 'Appointment', 'Bath'];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export default function Schedule({ t, familyId, babyId, sync, active = true }: any) {
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [sel, setSel] = useState(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(new Date());
  const touched = useRef(false);
  const [lead, setLead] = useState(10);
  const [cal, setCal] = useState<Record<string, string>>({});
  const [auto, setAuto] = useState(false);

  const gridStart = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  const gridEnd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + 42);

  const shown = useRef(0);
  shown.current = month.getTime();
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('schedule_items').select('id,title,starts_at').eq('family_id', familyId).gte('starts_at', gridStart.toISOString()).lt('starts_at', gridEnd.toISOString()).order('starts_at');
    if (shown.current !== month.getTime()) return; // moved to another month meanwhile
    if (!error) setItems(data ?? []);
    setCal(await loadCalMap());
  }, [familyId, month.getTime()]);
  useEffect(() => { if (active) load(); }, [load, active]);
  const today = useRef(now.toDateString());
  useEffect(() => {
    if (!active) return;
    const d = new Date();
    if (today.current !== d.toDateString()) { today.current = d.toDateString(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(new Date(d.getFullYear(), d.getMonth(), d.getDate())); }
    const go = () => { if (!touched.current) setTime((p) => (Math.floor(+p / 60000) === Math.floor(Date.now() / 60000) ? p : new Date())); };
    go();
    const i = setInterval(go, 15000);
    return () => clearInterval(i);
  }, [active]);
  useEffect(() => { AsyncStorage.getItem('cal_auto').then((v) => setAuto(v === '1')).catch(() => {}); }, []);

  const dots = new Set(items.map((i) => new Date(i.starts_at).toDateString()));
  const dayItems = items.filter((i) => sameDay(new Date(i.starts_at), sel));
  const shift = (n: number) => { tap(); setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)); };
  const goToday = () => { tap(); const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(new Date(d.getFullYear(), d.getMonth(), d.getDate())); };

  const toggleAuto = async (v: boolean) => {
    if (v && !(await askCalendar())) return Alert.alert('Calendar access is off', 'Turn it on in iPhone Settings, then Newborn Rhythm, then try again.');
    setAuto(v);
    AsyncStorage.setItem('cal_auto', v ? '1' : '0').catch(() => {});
  };
  const toCal = async (item: any) => {
    tap();
    if (cal[item.id]) return Alert.alert('Already in your Calendar', 'This reminder was added to your iPhone Calendar earlier.');
    const r = await addToCalendar(item);
    if (!r.ok) return Alert.alert('Calendar', r.msg ?? 'Could not add it.');
    setCal(await loadCalMap());
    Alert.alert('Added', 'It is now in your iPhone Calendar.');
  };

  const add = async () => {
    if (!title.trim()) return Alert.alert('Add a title first');
    const at = new Date(sel.getFullYear(), sel.getMonth(), sel.getDate(), time.getHours(), time.getMinutes());
    const { data, error } = await supabase.from('schedule_items').insert({ family_id: familyId, baby_id: babyId, title: title.trim(), starts_at: at.toISOString(), remind_minutes_before: lead }).select().single();
    if (error) return Alert.alert('Error', error.message);
    tap(); setTitle(''); touched.current = false; setTime(new Date());
    if (auto && data) await addToCalendar(data);
    await load(); sync && sync();
  };
  const del = async (id: string) => {
    setItems((p) => p.filter((x) => x.id !== id));
    const { error } = await supabase.from('schedule_items').delete().eq('id', id);
    if (error) Alert.alert('Could not delete', error.message); else await removeFromCalendar(id);
    await load(); sync && sync();
  };

  return (
    <ScrollView {...KB} scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
      <Text style={[s.h1, { color: t.text }]}>Schedule</Text>

      <Card t={t}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Pressable onPress={() => shift(-1)} hitSlop={12}><Ionicons name="chevron-back" size={24} color={t.accent} /></Pressable>
          <Pressable onPress={goToday}><Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 18 }}>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text></Pressable>
          <Pressable onPress={() => shift(1)} hitSlop={12}><Ionicons name="chevron-forward" size={24} color={t.accent} /></Pressable>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {DOW.map((d, i) => <Text key={i} style={{ width: '14.285%', textAlign: 'center', color: t.sub, fontFamily: F.bold, fontSize: 12, marginBottom: 6 }}>{d}</Text>)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {cells.map((d) => {
            const inMonth = d.getMonth() === month.getMonth();
            const isSel = sameDay(d, sel);
            const isToday = sameDay(d, now);
            return (
              <Pressable key={d.toISOString()} onPress={() => { tap(); setSel(d); if (!inMonth) setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }} style={{ width: '14.285%', height: 46, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: isSel ? t.accent : 'transparent', borderWidth: isToday && !isSel ? 2 : 0, borderColor: t.accent }}>
                  <Text style={{ color: isSel ? '#fff' : inMonth ? t.text : t.sub, opacity: inMonth || isSel ? 1 : 0.5, fontFamily: isSel || isToday ? F.bold : F.semi }}>{d.getDate()}</Text>
                </View>
                <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 1, backgroundColor: dots.has(d.toDateString()) ? t.accent : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Text style={[s.h2, { color: t.text }]}>{sel.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
      {dayItems.map((i) => (
        <SwipeRow key={i.id} onDelete={() => Alert.alert('Delete this reminder?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => del(i.id) }])}>
          <View style={[s.row, { backgroundColor: t.card, marginBottom: 0 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontFamily: F.bold }}>{i.title}</Text>
              <Text style={{ color: t.sub, fontSize: 13 }}>{new Date(i.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>
            </View>
            <Pressable onPress={() => toCal(i)} hitSlop={12} style={{ padding: 6 }}>
              <Ionicons name={cal[i.id] ? 'checkmark-circle' : 'calendar-outline'} size={26} color={cal[i.id] ? '#3FB57A' : t.accent} />
            </Pressable>
          </View>
        </SwipeRow>
      ))}
      {dayItems.length === 0 && <Text style={{ color: t.sub, marginBottom: 12 }}>Nothing planned for this day. Swipe left on a reminder to delete it. Tap the calendar icon to add it to your iPhone Calendar.</Text>}

      <Text style={[s.h2, { color: t.text }]}>Add to this day</Text>
      <Card t={t}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{QUICK.map((q) => <Chip key={q} t={t} label={q} on={title === q} onPress={() => setTitle(q)} />)}</View>
        <Input t={t} placeholder="What is it?" value={title} onChangeText={setTitle} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={{ color: t.text, fontSize: 16 }}>Time</Text>
          <DateTimePicker value={time} mode="time" display="compact" themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => { if (d) { touched.current = true; setTime(d); } }} />
        </View>
        <Text style={{ color: t.sub, marginBottom: 6 }}>Remind me</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[[0, 'On time'], [10, '10 min before'], [30, '30 min before']].map(([v, l]) => <Chip key={String(v)} t={t} label={l} on={lead === v} onPress={() => setLead(v as number)} />)}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ color: t.text, fontSize: 15, flex: 1, paddingRight: 10 }}>Also add new reminders to my iPhone Calendar</Text>
          <Switch value={auto} onValueChange={toggleAuto} trackColor={{ true: t.accent, false: t.line }} />
        </View>
        <Btn t={t} label="Add to schedule" onPress={add} />
      </Card>
      <Text style={{ color: t.sub, fontSize: 12 }}>Reminders are set on each phone when it opens the app. Calendar events are kept on this phone only, so your partner adds their own.</Text>
    </ScrollView>
  );
}
