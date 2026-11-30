import React, { useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../lib/supabase';
import { Btn, Chip, F, Input, KB, tap } from '../lib/ui';
import Ask from './Ask';
const KINDS: [string, string][] = [['idea', 'Idea'], ['problem', 'Problem'], ['love', 'Love it']];
const VERSION: string = require('../app.json').expo.version;
const SHOW_SCREENSHOT = false; // set to true to bring back the screenshot button
export default function FeedbackModal({ t, familyId, screen, onClose, entries, baby, reload }: any) {
  const [mode, setMode] = useState('ask');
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
      const { error } = await supabase.from('feedback').insert({ family_id: familyId, user_id: uid, author, kind, message: text, screen, app_version: VERSION, screenshot_path: path });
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
        <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 16 }}>
          <Chip t={t} label="Ask" on={mode === 'ask'} onPress={() => setMode('ask')} />
          <Chip t={t} label="Feedback" on={mode === 'feedback'} onPress={() => setMode('feedback')} />
        </View>
        {mode === 'ask' ? (
          <View style={{ flex: 1 }}>
            <Ask t={t} entries={entries ?? []} baby={baby} familyId={familyId} reload={reload} />
            <View style={{ padding: 16 }}><Btn t={t} soft label="Close" onPress={onClose} /></View>
          </View>
        ) : (
          <ScrollView {...KB} style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 26, marginBottom: 12 }}>Feedback</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {KINDS.map(([k, l]) => <Chip key={k} t={t} label={l} on={kind === k} onPress={() => setKind(k)} />)}
            </View>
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
            <View style={{ height: 10 }} />
            <Btn t={t} soft label="Cancel" onPress={onClose} />
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
