import React, { useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../lib/supabase';
import { Btn, F, Input, KB, tap } from '../lib/ui';
import Ask from './Ask';
import { timeLog } from '../lib/timeLog';
const KINDS: [string, string, string][] = [['idea', 'Idea', 'bulb'], ['problem', 'Problem', 'alert-circle'], ['love', 'Love it', 'heart']];
const MODES: [string, string, string][] = [['ask', 'Ask', 'chatbubble-ellipses'], ['feedback', 'Feedback', 'create']];
const VERSION: string = require('../app.json').expo.version;
const SHOW_SCREENSHOT = false; // set to true to bring back the screenshot button
const Seg = ({ t, items, value, onChange, big }: any) => (
  <View style={{ flexDirection: 'row', padding: 4, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
    {items.map(([k, l, ic]: [string, string, string]) => {
      const on = value === k;
      return (
        <Pressable key={k} onPress={() => { tap(); onChange(k); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: big ? 14 : 11, borderRadius: 16, backgroundColor: on ? t.accent : 'transparent' }}>
          {ic ? <Ionicons name={ic as any} size={18} color={on ? '#fff' : t.text} style={{ marginRight: 6 }} /> : null}
          <Text style={{ color: on ? '#fff' : t.text, fontFamily: F.heavy, fontSize: big ? 17 : 15 }}>{l}</Text>
        </Pressable>
      );
    })}
  </View>
);
export default function FeedbackModal({ t, familyId, screen, onClose, entries, baby, reload, initial }: any) {
  const [mode, setMode] = useState(initial === 'feedback' ? 'feedback' : 'ask');
  const [kind, setKind] = useState('idea');
  const [msg, setMsg] = useState('');
  const [shot, setShot] = useState<{ uri: string; base64: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Photos', 'Allow photo access in iPhone Settings > Newborn Rhythm, then try again.');
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.6, base64: true });
      if (res.canceled || !res.assets?.[0]?.base64) return;
      setShot({ uri: res.assets[0].uri, base64: res.assets[0].base64 as string });
    } catch (e: any) {
      Alert.alert('Could not open photos', e?.message ?? 'Try again.');
    }
  };
  const send = async () => {
    const text = msg.trim();
    if (!text) return Alert.alert('Write a short note first');
    setBusy(true);
    let path: string | null = null;
    try {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) throw new Error('Please sign in again.');
      let author = 'parent';
      const { data: p } = await supabase.from('profiles').select('username,display_name').eq('user_id', uid).maybeSingle();
      author = p?.username || p?.display_name || author;
      if (shot) {
        const bin = (globalThis as any).atob(shot.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        path = `${familyId}/feedback-${Date.now()}.jpg`;
        const up = await supabase.storage.from('baby-photos').upload(path, bytes, { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
      }
      const { error } = await supabase.from('feedback').insert({ family_id: familyId, user_id: uid, author, kind, message: kind === 'problem' ? text + '\n\n[time log] ' + timeLog().join(' | ') : text, screen, app_version: VERSION, screenshot_path: path });
      if (error) throw error;
      tap();
      Alert.alert('Thank you', 'Your feedback was saved.');
      onClose();
    } catch (e: any) {
      if (path) await supabase.storage.from('baby-photos').remove([path]);
      Alert.alert('Could not send feedback', e?.message ?? 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.bg }}>
        {mode === 'ask' ? (
          <View style={{ flex: 1 }}>
            <Ask t={t} entries={entries ?? []} baby={baby} familyId={familyId} reload={reload} />
          </View>
        ) : (
          <ScrollView {...KB} style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 26, marginBottom: 12 }}>Feedback</Text>
            <View style={{ marginBottom: 12 }}><Seg t={t} items={KINDS} value={kind} onChange={setKind} /></View>
            <Input t={t} placeholder="What is on your mind?" value={msg} onChangeText={setMsg} multiline maxLength={2000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
            {!SHOW_SCREENSHOT ? null : shot ? (
              <View style={{ marginVertical: 12 }}>
                <Image source={{ uri: shot.uri }} style={{ width: '100%', height: 240, borderRadius: 14 }} resizeMode="contain" />
                <Pressable onPress={() => setShot(null)} style={{ marginTop: 8 }}><Text style={{ color: t.accent, fontFamily: F.bold }}>Remove screenshot</Text></Pressable>
              </View>
            ) : (
              <View style={{ marginVertical: 12 }}><Btn t={t} soft label="Attach a screenshot" onPress={pick} /></View>
            )}
            <Text style={{ color: t.sub, fontSize: 12, marginBottom: 12 }}>Only your family can see feedback and screenshots. Please do not include passwords.</Text>
            <Btn t={t} label={busy ? 'Sending...' : 'Send feedback'} onPress={busy ? undefined : send} />
          </ScrollView>
        )}
        <View style={{ padding: 16, paddingBottom: 28, borderTopWidth: 1, borderTopColor: t.line, backgroundColor: t.bg }}>
          <Seg t={t} big items={MODES} value={mode} onChange={setMode} />
          <View style={{ height: 10 }} />
          <Btn t={t} soft label="Close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
