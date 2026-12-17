import React, { useState } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';
import { photoFailed, photoSource, usePhoto } from './photo';
import { F, tap } from './ui';

const BUCKET = 'baby-photos';

async function upload(familyId: string, base64: string) {
  const bin = (globalThis as any).atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const path = `${familyId}/log-${Date.now()}.jpg`;
  const up = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  return path;
}

export function LogThumb({ path, size = 44, onPress }: { path?: string | null; size?: number; onPress?: () => void }) {
  const uri = usePhoto(path);
  if (!path || !uri) return null;
  return (
    <Pressable onPress={onPress} disabled={!onPress}>
      <Image source={photoSource(uri)} onError={() => photoFailed(uri)} style={{ width: size, height: size, borderRadius: 10 }} />
    </Pressable>
  );
}

export function LogPhoto({ t, familyId, path, onChange }: { t: any; familyId: string; path?: string | null; onChange: (p: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const uri = usePhoto(path);

  const run = async (camera: boolean) => {
    try {
      const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return Alert.alert('Photos', 'Allow access in iPhone Settings > Newborn Rhythm, then try again.');
      const opts: any = { mediaTypes: ['images'], allowsEditing: false, quality: 0.5, base64: true };
      const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled || !res.assets?.[0]?.base64) return;
      setBusy(true);
      const p = await upload(familyId, res.assets[0].base64 as string);
      tap();
      onChange(p);
    } catch (e: any) {
      Alert.alert('Could not save the photo', e?.message ?? 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const choose = () => Alert.alert('Add a photo', undefined, [
    { text: 'Take photo', onPress: () => run(true) },
    { text: 'Choose from library', onPress: () => run(false) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 6 }}>
      {path && uri ? <Image source={photoSource(uri)} onError={() => photoFailed(uri)} style={{ width: 72, height: 72, borderRadius: 14, marginRight: 12 }} /> : null}
      <Pressable onPress={choose} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, backgroundColor: t.line }}>
        <Ionicons name="camera-outline" size={18} color={t.text} style={{ marginRight: 6 }} />
        <Text style={{ color: t.text, fontFamily: F.bold }}>{busy ? 'Saving...' : path ? 'Change photo' : 'Add photo'}</Text>
      </Pressable>
      {path ? (
        <Pressable onPress={() => onChange(null)} hitSlop={10} style={{ marginLeft: 12 }}>
          <Text style={{ color: t.sub, fontFamily: F.semi }}>Remove</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
