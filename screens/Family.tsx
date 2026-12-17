import React, { useEffect, useState } from 'react';
import { Alert, Modal, Text, View } from 'react-native';
import { currentUserId, supabase } from '../lib/supabase';
import { Btn, F, Input, tap } from '../lib/ui';

export const needsName = (n?: string | null) => !n || !n.trim() || n.trim().toLowerCase() === 'parent';

export async function saveName(familyId: string, name: string) {
  const uid = await currentUserId();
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
      const uid = await currentUserId();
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
