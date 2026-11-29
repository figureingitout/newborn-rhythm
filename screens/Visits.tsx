import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, ScrollView, Switch, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { supabase } from '../lib/supabase';
import { Btn, Card, Chip, Empty, F, Input, KB, Sec, SwipeRow, s, tap } from '../lib/ui';

const TYPES = ['Newborn', '1 month', '2 months', '4 months', '6 months', '9 months', '12 months', 'Sick visit', 'Other'];
const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return isNaN(n) ? null : n; };
const wtxt = (oz: number) => `${Math.floor(oz / 16)} lb ${Math.round((oz % 16) * 10) / 10} oz`;
const dtxt = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

export default function Visits({ t, familyId, babyId, sync }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(new Date());
  const [type, setType] = useState<string | null>(null);
  const [provider, setProvider] = useState('');
  const [lb, setLb] = useState('');
  const [oz, setOz] = useState('');
  const [len, setLen] = useState('');
  const [head, setHead] = useState('');
  const [temp, setTemp] = useState('');
  const [vacc, setVacc] = useState('');
  const [notes, setNotes] = useState('');
  const [nextOn, setNextOn] = useState(false);
  const [next, setNext] = useState(new Date(Date.now() + 30 * 86400000));

  const load = useCallback(async () => {
    const { data } = await supabase.from('doctor_visits').select('*').eq('family_id', familyId).order('visited_at', { ascending: false });
    setItems(data ?? []);
  }, [familyId]);
  useEffect(() => { load(); }, [load]);

  const reset = () => {
    setDate(new Date()); setType(null); setProvider(''); setLb(''); setOz(''); setLen(''); setHead(''); setTemp('');
    setVacc(''); setNotes(''); setNextOn(false); setNext(new Date(Date.now() + 30 * 86400000));
  };
  const save = async () => {
    const w = (num(lb) ?? 0) * 16 + (num(oz) ?? 0);
    const { error } = await supabase.from('doctor_visits').insert({
      family_id: familyId, baby_id: babyId, visited_at: date.toISOString(), provider: provider.trim() || null, visit_type: type,
      weight_oz: w > 0 ? w : null, length_in: num(len), head_in: num(head), temp_f: num(temp),
      vaccines: vacc.trim() || null, notes: notes.trim() || null, next_visit_at: nextOn ? next.toISOString() : null,
    });
    if (error) return Alert.alert('Error', error.message);
    if (nextOn) {
      await supabase.from('schedule_items').insert({ family_id: familyId, baby_id: babyId, title: `Doctor visit${provider.trim() ? ` - ${provider.trim()}` : ''}`, starts_at: next.toISOString(), remind_minutes_before: 60 });
      if (sync) sync();
    }
    tap(); setOpen(false); reset(); load();
  };
  const del = async (id: string) => { await supabase.from('doctor_visits').delete().eq('id', id); load(); };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
        <Text style={[s.h1, { color: t.text }]}>Doctor visits</Text>
        <Btn t={t} label="+ Add a visit" onPress={() => { reset(); setOpen(true); }} />
        <View style={{ height: 12 }} />
        {items.map((v) => {
          const meas = [v.weight_oz != null ? wtxt(Number(v.weight_oz)) : null, v.length_in != null ? `${v.length_in} in long` : null, v.head_in != null ? `head ${v.head_in} in` : null, v.temp_f != null ? `${v.temp_f}°F` : null].filter(Boolean).join(' · ');
          return (
            <SwipeRow key={v.id} onDelete={() => Alert.alert('Delete this visit?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => del(v.id) }])}>
              <View style={[s.row, { backgroundColor: t.card, marginBottom: 0, alignItems: 'flex-start' }]}>
                <Text style={{ fontSize: 26, marginRight: 12 }}>🩺</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontFamily: F.bold }}>{dtxt(v.visited_at)}{v.visit_type ? ` · ${v.visit_type}` : ''}</Text>
                  {v.provider ? <Text style={{ color: t.sub }}>{v.provider}</Text> : null}
                  {meas ? <Text style={{ color: t.text, marginTop: 4 }}>{meas}</Text> : null}
                  {v.vaccines ? <Text style={{ color: t.text, marginTop: 4 }}>💉 {v.vaccines}</Text> : null}
                  {v.notes ? <Text style={{ color: t.sub, marginTop: 4 }}>📝 {v.notes}</Text> : null}
                  {v.next_visit_at ? <Text style={{ color: t.accent, marginTop: 4, fontFamily: F.semi }}>📅 Next visit {dtxt(v.next_visit_at)}</Text> : null}
                </View>
              </View>
            </SwipeRow>
          );
        })}
        {items.length === 0 && <Empty t={t} emoji="🩺" title="No visits yet" body="Add each visit to keep weight, vaccines and what the doctor said in one place." />}
        <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>Swipe left to delete. This is a personal record, not medical advice. Call your pediatrician with any concern.</Text>
      </ScrollView>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <ScrollView {...KB} style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 220 }}>
          <Text style={[s.h1, { color: t.text }]}>New visit</Text>
          <Card t={t}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Date</Text>
              <DateTimePicker value={date} mode="date" display="compact" maximumDate={new Date()} themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => d && setDate(d)} />
            </View>
          </Card>
          <Sec t={t}>Type of visit</Sec>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{TYPES.map((x) => <Chip key={x} t={t} label={x} on={type === x} onPress={() => setType(type === x ? null : x)} />)}</View>
          <Input t={t} placeholder="Doctor or clinic (optional)" value={provider} onChangeText={setProvider} />
          <Sec t={t}>Weight</Sec>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Input t={t} style={{ flex: 1 }} placeholder="lb" keyboardType="decimal-pad" value={lb} onChangeText={setLb} />
            <Input t={t} style={{ flex: 1 }} placeholder="oz" keyboardType="decimal-pad" value={oz} onChangeText={setOz} />
          </View>
          <Sec t={t}>Length, head size and temperature</Sec>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Input t={t} style={{ flex: 1 }} placeholder="Length in" keyboardType="decimal-pad" value={len} onChangeText={setLen} />
            <Input t={t} style={{ flex: 1 }} placeholder="Head in" keyboardType="decimal-pad" value={head} onChangeText={setHead} />
            <Input t={t} style={{ flex: 1 }} placeholder="Temp °F" keyboardType="decimal-pad" value={temp} onChangeText={setTemp} />
          </View>
          <Sec t={t}>Vaccines given</Sec>
          <Input t={t} placeholder="e.g. Hep B, Vitamin K" value={vacc} onChangeText={setVacc} />
          <Sec t={t}>What the doctor said or did</Sec>
          <Input t={t} style={{ height: 100, textAlignVertical: 'top' }} multiline placeholder="Notes, instructions, questions to ask next time" value={notes} onChangeText={setNotes} />
          <Card t={t}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Next visit</Text>
              <Switch value={nextOn} onValueChange={setNextOn} trackColor={{ true: t.accent, false: t.line }} />
            </View>
            {nextOn ? (
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <Text style={{ color: t.sub }}>Adds a reminder to Schedule</Text>
                <DateTimePicker value={next} mode="datetime" display="compact" themeVariant={t.dark ? 'dark' : 'light'} onChange={(_e: any, d?: Date) => d && setNext(d)} />
              </View>
            ) : null}
          </Card>
          <Btn t={t} label="Save visit" onPress={save} />
          <View style={{ height: 10 }} />
          <Btn t={t} soft label="Cancel" onPress={() => setOpen(false)} />
        </ScrollView>
      </Modal>
    </View>
  );
}
