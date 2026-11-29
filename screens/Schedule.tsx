import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { Btn, Card, Chip, F, Input, KB, SwipeRow, s, tap } from '../lib/ui';

const QUICK = ['Feed', 'Vitamin D', 'Medicine', 'Appointment', 'Bath'];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export default function Schedule({ t, familyId, babyId, sync }: any) {
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [sel, setSel] = useState(new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState(new Date(Date.now() + 3600000));
  const [lead, setLead] = useState(10);

  const gridStart = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  const gridEnd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + 42);

  const load = useCallback(async () => {
    const { data } = await supabase.from('schedule_items').select('*').eq('family_id', familyId).gte('starts_at', gridStart.toISOString()).lt('starts_at', gridEnd.toISOString()).order('starts_at');
    setItems(data ?? []);
  }, [familyId, month.getTime()]);
  useEffect(() => { load(); }, [load]);

  const dots = new Set(items.map((i) => new Date(i.starts_at).toDateString()));
  const dayItems = items.filter((i) => sameDay(new Date(i.starts_at), sel));
  const shift = (n: number) => { tap(); setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)); };
  const goToday = () => { tap(); const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(new Date(d.getFullYear(), d.getMonth(), d.getDate())); };

  const add = async () => {
    if (!title.trim()) return Alert.alert('Add a title first');
    const at = new Date(sel.getFullYear(), sel.getMonth(), sel.getDate(), time.getHours(), time.getMinutes());
    const { error } = await supabase.from('schedule_items').insert({ family_id: familyId, baby_id: babyId, title: title.trim(), starts_at: at.toISOString(), remind_minutes_before: lead });
    if (error) return Alert.alert('Error', error.message);
    tap(); setTitle(''); await load(); sync && sync();
  };
  const del = async (id: string) => { await supabase.from('schedule_items').delete().eq('id', id); await load(); sync && sync(); };

  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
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
          </View>
        </SwipeRow>
      ))}
      {dayItems.length === 0 && <Text style={{ color: t.sub, marginBottom: 12 }}>Nothing planned for this day. Swipe left on a reminder to delete it.</Text>}

      <Text style={[s.h2, { color: t.text }]}>Add to this day</Text>
      <Card t={t}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{QUICK.map((q) => <Chip key={q} t={t} label={q} on={title === q} onPress={() => setTitle(q)} />)}</View>
        <Input t={t} placeholder="What is it?" value={title} onChangeText={setTitle} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <Text style={{ color: t.text, fontSize: 16 }}>Time</Text>
          <DateTimePicker value={time} mode="time" display="compact" themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => d && setTime(d)} />
        </View>
        <Text style={{ color: t.sub, marginBottom: 6 }}>Remind me</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[[0, 'On time'], [10, '10 min before'], [30, '30 min before']].map(([v, l]) => <Chip key={String(v)} t={t} label={l} on={lead === v} onPress={() => setLead(v as number)} />)}
        </View>
        <Btn t={t} label="Add to schedule" onPress={add} />
      </Card>
      <Text style={{ color: t.sub, fontSize: 12 }}>Reminders are set on each phone when it opens the app.</Text>
    </ScrollView>
  );
}
