import React, { useEffect, useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import { Btn, Card, F, tap } from './ui';

export function usePhoto(path?: string | null) {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    if (!path) { setUri(null); return; }
    // Signed links last an hour. Renew them before that so a photo does not go blank when the app stays open.
    const get = () => supabase.storage.from('baby-photos').createSignedUrl(path, 3600).then(({ data }) => { if (on && data?.signedUrl) setUri(data.signedUrl); });
    get();
    const timer = setInterval(get, 50 * 60 * 1000);
    return () => { on = false; clearInterval(timer); };
  }, [path]);
  return uri;
}

export function Avatar({ uri, size, t }: any) {
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: t.accent + '66' }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.accent + '33', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.48 }}>👶</Text>
    </View>
  );
}

export function PhotoControls({ t, familyId, baby, uri, onChange }: any) {
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    if (busy) return;
    let path: string | null = null;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Photos', 'Allow photo access in iPhone Settings > Newborn Rhythm, then try again.');
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5, base64: true });
      if (res.canceled || !res.assets?.[0]?.base64) return;
      setBusy(true);
      const bin = (globalThis as any).atob(res.assets[0].base64 as string);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const newPath = `${familyId}/baby-${Date.now()}.jpg`;
      const up = await supabase.storage.from('baby-photos').upload(newPath, bytes, { contentType: 'image/jpeg' });
      if (up.error) throw up.error;
      path = newPath;
      const old = baby.photo_path;
      const { error } = await supabase.from('babies').update({ photo_path: newPath }).eq('id', baby.id);
      if (error) throw error;
      path = null;
      if (old) await supabase.storage.from('baby-photos').remove([old]);
      tap(); onChange();
    } catch (e: any) {
      // The upload worked but saving it to the baby failed: do not leave the new file behind.
      if (path) supabase.storage.from('baby-photos').remove([path]).catch(() => {});
      Alert.alert('Could not save the photo', e?.message ?? 'Try again.');
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    const old = baby.photo_path;
    if (!old || busy) return;
    Alert.alert('Remove this photo?', 'It is deleted for everyone in your family.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        setBusy(true);
        const { error } = await supabase.from('babies').update({ photo_path: null }).eq('id', baby.id);
        if (error) { setBusy(false); return Alert.alert('Could not remove the photo', error.message); }
        await supabase.storage.from('baby-photos').remove([old]).catch(() => {});
        setBusy(false); tap(); onChange();
      } },
    ]);
  };
  return (
    <Card t={t} style={{ alignItems: 'center' }}>
      <Avatar uri={uri} size={110} t={t} />
      <Text style={{ color: t.sub, marginVertical: 10, textAlign: 'center' }}>Only your family can see this photo. It is stored privately.</Text>
      <View style={{ width: '100%' }}>
        <Btn t={t} label={busy ? 'Saving...' : baby.photo_path ? 'Change photo' : 'Add a photo'} onPress={pick} />
        {baby.photo_path ? <View style={{ marginTop: 10 }}><Btn t={t} soft label="Remove photo" onPress={remove} /></View> : null}
      </View>
    </Card>
  );
}
