import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Avatar } from '../lib/photo';
import { fullName } from '../lib/kids';
import { DateField } from '../lib/pickers';
import { Btn, Card, F, Input, KB, s, tap } from '../lib/ui';
const r1 = (n: number) => Math.round(n * 10) / 10;
const fmtW = (oz: number) => { const tot = r1(oz); const lb = Math.floor(tot / 16); return `${lb} lb ${r1(tot - lb * 16)} oz`; };
const num = (v: string) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const toOz = (lb: string, oz: string) => { const a = num(lb), b = num(oz); return a == null && b == null ? null : (a ?? 0) * 16 + (b ?? 0); };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateTxt = (d: string) => new Date(d.slice(0, 10) + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
const lbPart = (oz: any) => (oz == null ? '' : String(Math.floor(Number(oz) / 16)));
const ozPart = (oz: any) => (oz == null ? '' : String(r1(Number(oz) - Math.floor(Number(oz) / 16) * 16)));
export default function BabyProfile({ t, familyId, baby, photoUri, onClose, onChange }: any) {
  const [meas, setMeas] = useState<any[]>([]);
  const [visits, setVisits] = useState<any[]>([]);
  const [on, setOn] = useState(new Date());
  const [editing, setEditing] = useState<any>(null); // the saved measurement being changed
  const [saving, setSaving] = useState(false);
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null), formY = useRef(0);
  const [lb, setLb] = useState('');
  const [oz, setOz] = useState('');
  const [len, setLen] = useState('');
  const [head, setHead] = useState('');
  const [fromDoc, setFromDoc] = useState(false);
  const [bLb, setBLb] = useState('');
  const [bOz, setBOz] = useState('');
  const [bLen, setBLen] = useState('');
  const [bHead, setBHead] = useState('');
  const [doc, setDoc] = useState('');
  const [blood, setBlood] = useState('');
  const [allergies, setAllergies] = useState('');
  const [notes, setNotes] = useState('');
  const [birth, setBirth] = useState<{ w: number | null; l: number | null; h: number | null }>({ w: null, l: null, h: null });
  const load = useCallback(async () => {
    const [m, v, b] = await Promise.all([
      supabase.from('baby_measurements').select('*').eq('baby_id', baby.id).order('measured_on', { ascending: false }),
      supabase.from('doctor_visits').select('id,visited_at,weight_oz,length_in,head_in').eq('family_id', familyId).or(`baby_id.eq.${baby.id},baby_id.is.null`).order('visited_at', { ascending: false }),
      supabase.from('babies').select('*').eq('id', baby.id).limit(1),
    ]);
    setMeas(m.data ?? []);
    setVisits(v.data ?? []);
    const d: any = b.data?.[0];
    if (d) {
      setBLb(lbPart(d.birth_weight_oz)); setBOz(ozPart(d.birth_weight_oz));
      setBLen(d.birth_length_in == null ? '' : String(d.birth_length_in)); setBHead(d.birth_head_in == null ? '' : String(d.birth_head_in));
      setDoc(d.pediatrician ?? ''); setBlood(d.blood_type ?? ''); setAllergies(d.allergies ?? ''); setNotes(d.profile_notes ?? '');
      setBirth({ w: d.birth_weight_oz == null ? null : Number(d.birth_weight_oz), l: d.birth_length_in == null ? null : Number(d.birth_length_in), h: d.birth_head_in == null ? null : Number(d.birth_head_in) });
    }
  }, [baby.id, familyId]);
  useEffect(() => { load(); }, [load]);
  const items: any[] = [
    ...meas.map((x) => ({ key: 'm' + x.id, id: x.id, home: true, doctor: !!x.from_doctor, date: String(x.measured_on), w: x.weight_oz == null ? null : Number(x.weight_oz), l: x.length_in == null ? null : Number(x.length_in), h: x.head_in == null ? null : Number(x.head_in) })),
    ...visits.filter((x) => x.weight_oz != null || x.length_in != null || x.head_in != null).map((x) => ({ key: 'v' + x.id, home: false, doctor: true, label: 'Doctor visit', date: String(x.visited_at).slice(0, 10), w: x.weight_oz == null ? null : Number(x.weight_oz), l: x.length_in == null ? null : Number(x.length_in), h: x.head_in == null ? null : Number(x.head_in) })),
  ];
  if (baby.birth_date && (birth.w != null || birth.l != null || birth.h != null)) items.push({ key: 'birth', home: false, label: 'Birth', date: String(baby.birth_date), w: birth.w, l: birth.l, h: birth.h });
  items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const last = (k: string) => items.find((i) => i[k] != null);
  const lw = last('w'), ll = last('l'), lh = last('h');
  const ageDays = baby.birth_date ? Math.max(0, Math.floor((Date.now() - +new Date(baby.birth_date + 'T12:00:00')) / 86400000)) : null;
  const ageTxt = ageDays == null ? '' : ageDays < 14 ? `${ageDays} days old` : ageDays < 70 ? `${Math.floor(ageDays / 7)} weeks old` : `${Math.floor(ageDays / 30.4)} months old`;
  const resetForm = () => { setEditing(null); setOn(new Date()); setLb(''); setOz(''); setLen(''); setHead(''); setFromDoc(false); };
  const openEdit = (i: any) => {
    tap(); setEditing(i); setOn(new Date(i.date.slice(0, 10) + 'T12:00:00'));
    setLb(lbPart(i.w)); setOz(ozPart(i.w)); setLen(i.l == null ? '' : String(i.l)); setHead(i.h == null ? '' : String(i.h)); setFromDoc(!!i.doctor);
    scroller.current?.scrollTo({ y: Math.max(0, formY.current - 12), animated: true });
  };
  const saveMeas = async () => {
    const w = toOz(lb, oz), l = num(len), h = num(head);
    if (w == null && l == null && h == null) return Alert.alert('Add a measurement', 'Enter at least a weight, a length or a head size.');
    if ((w != null && (w <= 0 || w > 640)) || (l != null && (l < 10 || l > 45)) || (h != null && (h < 8 || h > 25))) return Alert.alert('Check the numbers', 'Weight is in pounds and ounces. Length and head are in inches.');
    setSaving(true);
    try {
      const { data, error } = await supabase.from('baby_measurements').insert({ family_id: familyId, baby_id: baby.id, measured_on: iso(on), weight_oz: w, length_in: l, head_in: h, ...(fromDoc ? { from_doctor: true } : {}) }).select('id').single();
      if (error) return Alert.alert('Could not save', error.message);
      if (editing) {
        // The database lets families add and delete measurements but not change them, so a change saves the new one and then removes the old one.
        const old = await supabase.from('baby_measurements').delete().eq('id', editing.id);
        if (old.error) {
          await supabase.from('baby_measurements').delete().eq('id', data.id);
          return Alert.alert('Could not save', old.error.message);
        }
      }
      tap(); resetForm(); load();
    } finally { setSaving(false); }
  };
  const del = (id: string) => Alert.alert('Delete this measurement?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { const { error } = await supabase.from('baby_measurements').delete().eq('id', id); if (error) Alert.alert('Could not delete', error.message); else if (editing?.id === id) resetForm(); load(); } }]);
  const saveDetails = async () => {
    const w = toOz(bLb, bOz), l = num(bLen), h = num(bHead);
    if ((w != null && (w <= 0 || w > 640)) || (l != null && (l < 10 || l > 45)) || (h != null && (h < 8 || h > 25))) return Alert.alert('Check the numbers', 'Weight is in pounds and ounces. Length and head are in inches.');
    const { error } = await supabase.from('babies').update({ birth_weight_oz: w, birth_length_in: l, birth_head_in: h, pediatrician: doc.trim() || null, blood_type: blood.trim() || null, allergies: allergies.trim() || null, profile_notes: notes.trim() || null }).eq('id', baby.id);
    if (error) return Alert.alert('Could not save', error.message);
    tap(); if (onChange) onChange(); load(); Alert.alert('Saved');
  };
  const sec = { color: t.sub, fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' as const, marginBottom: 8 };
  const stat = (title: string, value: string, sub?: string, doctor?: boolean) => (
    <Card t={t} style={{ flex: 1, marginBottom: 0 }}>
      <Text style={{ color: t.sub, fontSize: 12 }}>{title}</Text>
      <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 17, marginTop: 4 }}>{value}</Text>
      {sub ? <Text style={{ color: t.sub, fontSize: 11, marginTop: 2 }}>{sub}</Text> : null}
      {doctor ? <Text style={{ color: t.accent, fontFamily: F.semi, fontSize: 11, marginTop: 2 }}>🩺 Doctor</Text> : null}
    </Card>
  );
  const row = { flexDirection: 'row' as const, gap: 10 };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView {...KB} ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
          <View style={{ marginRight: 14 }}><Avatar uri={photoUri} size={72} t={t} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[s.h1, { color: t.text, marginBottom: 0 }]}>{fullName(baby)}</Text>
            <Text style={{ color: t.sub, fontFamily: F.semi }}>{ageTxt}{baby.birth_date ? `${ageTxt ? ' · ' : ''}Born ${dateTxt(String(baby.birth_date))}` : ''}</Text>
          </View>
        </View>
        <Text style={sec}>Latest measurements</Text>
        <View style={[row, { marginBottom: 14 }]}>
          {stat('Weight', lw ? fmtW(lw.w) : '—', lw ? dateTxt(lw.date) : 'Not added yet', lw?.doctor)}
          {stat('Length', ll ? `${r1(ll.l)} in` : '—', ll ? dateTxt(ll.date) : undefined, ll?.doctor)}
          {stat('Head', lh ? `${r1(lh.h)} in` : '—', lh ? dateTxt(lh.date) : undefined, lh?.doctor)}
        </View>
        <View onLayout={(e) => { formY.current = e.nativeEvent.layout.y; }}>
        <Card t={t} style={editing ? { borderWidth: 2, borderColor: t.accent } : null}>
          <Text style={sec}>{editing ? 'Edit measurement' : 'Add a measurement'}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>Date</Text>
            <DateField t={t} value={on} onChange={setOn} max={new Date()} />
          </View>
          <View style={row}>
            <View style={{ flex: 1 }}><Input t={t} placeholder="Weight lb" keyboardType="decimal-pad" value={lb} onChangeText={setLb} /></View>
            <View style={{ flex: 1 }}><Input t={t} placeholder="oz" keyboardType="decimal-pad" value={oz} onChangeText={setOz} /></View>
          </View>
          <View style={row}>
            <View style={{ flex: 1 }}><Input t={t} placeholder="Length in" keyboardType="decimal-pad" value={len} onChangeText={setLen} /></View>
            <View style={{ flex: 1 }}><Input t={t} placeholder="Head in" keyboardType="decimal-pad" value={head} onChangeText={setHead} /></View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, marginBottom: 14 }}>
            <Text style={{ color: t.text, fontSize: 16, fontFamily: F.semi }}>🩺 From the doctor</Text>
            <Switch accessibilityLabel="From the doctor" value={fromDoc} onValueChange={setFromDoc} trackColor={{ true: t.accent, false: t.line }} />
          </View>
          <Btn t={t} label={saving ? 'Saving...' : editing ? 'Save changes' : 'Save measurement'} onPress={saving ? undefined : saveMeas} />
          {editing ? <View style={{ marginTop: 10 }}><Btn t={t} soft label="Cancel" onPress={resetForm} /></View> : null}
        </Card>
        </View>
        <Text style={sec}>Growth history</Text>
        {items.length === 0 ? <Text style={{ color: t.sub, marginBottom: 14 }}>Nothing yet. Add a measurement above, or add weight and length to a doctor visit.</Text> : items.map((i) => (
          <Card key={i.key} t={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontFamily: F.bold }}>{dateTxt(i.date)}{i.label ? ` · ${i.label}` : ''}</Text>
              <Text style={{ color: t.sub, marginTop: 2 }}>{[i.w != null ? fmtW(i.w) : null, i.l != null ? `${r1(i.l)} in long` : null, i.h != null ? `head ${r1(i.h)} in` : null].filter(Boolean).join(' · ')}</Text>
              {i.home && i.doctor ? <Text style={{ color: t.accent, fontFamily: F.semi, fontSize: 13, marginTop: 2 }}>🩺 From the doctor</Text> : null}
            </View>
            {i.home ? (
              <View style={{ flexDirection: 'row', gap: 18 }}>
                <Pressable accessibilityRole="button" onPress={() => openEdit(i)} hitSlop={10}><Text style={{ color: t.accent, fontFamily: F.bold }}>Edit</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => del(i.id)} hitSlop={10}><Text style={{ color: t.sub, fontFamily: F.bold }}>Delete</Text></Pressable>
              </View>
            ) : null}
          </Card>
        ))}
        <Card t={t} style={{ marginTop: 6 }}>
          <Text style={sec}>Birth details</Text>
          <View style={row}>
            <View style={{ flex: 1 }}><Input t={t} placeholder="Birth weight lb" keyboardType="decimal-pad" value={bLb} onChangeText={setBLb} /></View>
            <View style={{ flex: 1 }}><Input t={t} placeholder="oz" keyboardType="decimal-pad" value={bOz} onChangeText={setBOz} /></View>
          </View>
          <View style={row}>
            <View style={{ flex: 1 }}><Input t={t} placeholder="Birth length in" keyboardType="decimal-pad" value={bLen} onChangeText={setBLen} /></View>
            <View style={{ flex: 1 }}><Input t={t} placeholder="Birth head in" keyboardType="decimal-pad" value={bHead} onChangeText={setBHead} /></View>
          </View>
          <Text style={[sec, { marginTop: 6 }]}>Health details</Text>
          <Input t={t} placeholder="Pediatrician" maxLength={100} value={doc} onChangeText={setDoc} />
          <Input t={t} placeholder="Blood type (optional)" maxLength={10} value={blood} onChangeText={setBlood} />
          <Input t={t} placeholder="Allergies (optional)" maxLength={500} multiline value={allergies} onChangeText={setAllergies} />
          <Input t={t} placeholder="Other notes (optional)" maxLength={1000} multiline value={notes} onChangeText={setNotes} />
        </Card>
        <Text style={{ color: t.sub, fontSize: 12 }}>These are your own records, shared with your family only. They are not medical advice. Talk to your pediatrician about growth questions.</Text>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10, padding: 16, paddingBottom: 28, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.card }}>
        <View style={{ flex: 1 }}><Btn t={t} soft label="Close" onPress={onClose} /></View>
        <View style={{ flex: 1 }}><Btn t={t} label="Save details" onPress={saveDetails} /></View>
      </View>
      </View>
    </Modal>
  );
}
