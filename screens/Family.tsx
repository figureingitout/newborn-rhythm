import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Btn, F, Input, tap } from '../lib/ui';

const needsName = (n?: string | null) => !n || !n.trim() || n.trim().toLowerCase() === 'parent';

async function saveName(familyId: string, name: string) {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Please sign in again.');
  const { data, error } = await supabase.from('family_members').update({ display_name: name }).eq('family_id', familyId).eq('user_id', uid).select('user_id');
  if (error) throw error;
  if (!data || data.length === 0) throw new Error('Could not save your name.');
}

export function NamePrompt({ t, familyId }: any) {
  const [show, setShow] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return;
      const { data } = await supabase.from('family_members').select('display_name').eq('family_id', familyId).eq('user_id', uid).limit(1);
      if (live && data && data[0] && needsName(data[0].display_name)) setShow(true);
    })().catch(() => {});
    return () => { live = false; };
  }, [familyId]);
  const save = async () => {
    const v = name.trim();
    if (!v) return Alert.alert('Type your name first');
    setBusy(true);
    try { await saveName(familyId, v); tap(); setShow(false); } catch (e: any) { Alert.alert('Could not save', e?.message ?? 'Try again.'); }
    setBusy(false);
  };
  if (!show) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setShow(false)}>
      <View style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: t.card, borderRadius: 24, padding: 20 }}>
          <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 22, marginBottom: 6 }}>Who are you?</Text>
          <Text style={{ color: t.sub, marginBottom: 12 }}>Add your name so everyone in your family can see who is using the app.</Text>
          <Input t={t} placeholder="Your name" value={name} onChangeText={setName} maxLength={30} autoFocus />
          <Btn t={t} label={busy ? 'Saving...' : 'Save'} onPress={busy ? undefined : save} />
          <View style={{ height: 10 }} />
          <Btn t={t} soft label="Later" onPress={() => setShow(false)} />
        </View>
      </View>
    </Modal>
  );
}

export default function FamilyCard({ t, familyId }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [name, setName] = useState('');
  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? null);
    const { data } = await supabase.from('family_members').select('user_id,display_name,role,created_at').eq('family_id', familyId).order('created_at');
    setRows(data ?? []);
  }, [familyId]);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const save = async () => {
    const v = name.trim();
    if (!v) return Alert.alert('Type your name first');
    try { await saveName(familyId, v); tap(); setName(''); await load(); Alert.alert('Saved'); } catch (e: any) { Alert.alert('Could not save', e?.message ?? 'Try again.'); }
  };
  return (
    <View style={{ backgroundColor: t.card, borderRadius: 20, padding: 16, marginBottom: 14 }}>
      <Text style={{ color: t.sub, marginBottom: 10 }}>Everyone using your family code. Each person sets their own name.</Text>
      {rows.map((r) => (
        <View key={r.user_id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}>
          <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>{needsName(r.display_name) ? 'Name not set yet' : r.display_name}{r.user_id === me ? ' (you)' : ''}</Text>
          <Text style={{ color: t.sub }}>{r.role ?? 'parent'}</Text>
        </View>
      ))}
      <Text style={{ color: t.sub, marginTop: 10, marginBottom: 6 }}>Your name</Text>
      <Input t={t} placeholder="Type your name" value={name} onChangeText={setName} maxLength={30} />
      <Btn t={t} soft label="Save my name" onPress={save} />
    </View>
  );
}
