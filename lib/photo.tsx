import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Easing, Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';
import { readPhotos, writePhotos } from './local';
import { F, tap } from './ui';

// Private photos need a signed link. Using the same link again lets the phone show its saved copy
// instead of downloading the photo every time. A link that stopped working is replaced by photoFailed.
type Link = { url: string; exp: number };
const links = new Map<string, Link>();
const asking = new Map<string, Promise<string | null>>();
const renewed = new Map<string, number>();
const watchers = new Set<(path: string, url: string) => void>();
let restoring: Promise<void> | null = null;
const restore = () => (restoring ??= readPhotos().then((v) => { for (const [k, l] of v) if (!links.has(k)) links.set(k, l); }).catch(() => {}));
export const forgetPhotos = () => { links.clear(); renewed.clear(); };

function sign(path: string): Promise<string | null> {
  let p = asking.get(path);
  if (!p) {
    p = Promise.resolve(supabase.storage.from('baby-photos').createSignedUrl(path, 3600)).then(({ data }) => {
      if (!data?.signedUrl) return null;
      links.delete(path);
      links.set(path, { url: data.signedUrl, exp: Date.now() + 3600000 });
      writePhotos([...links].slice(-60));
      watchers.forEach((w) => w(path, data.signedUrl));
      return data.signedUrl;
    }).catch(() => null).finally(() => { asking.delete(path); });
    asking.set(path, p);
  }
  return p;
}

export function photoFailed(uri?: string | null) {
  for (const [path, l] of links) {
    if (l.url !== uri || Date.now() - (renewed.get(path) ?? 0) < 30000) continue;
    renewed.set(path, Date.now());
    sign(path);
  }
}

export function usePhoto(path?: string | null) {
  const [got, setGot] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let on = true;
    const watch = (p: string, url: string) => { if (on && p === path) setGot({ path, url }); };
    watchers.add(watch);
    restore().then(() => { if (!on) return; const l = links.get(path); if (l) watch(path, l.url); else sign(path); });
    return () => { on = false; watchers.delete(watch); };
  }, [path]);
  if (!path) return null;
  return got?.path === path ? got.url : links.get(path)?.url ?? null;
}

// For <Image>: prefer the copy already on the phone.
export const photoSource = (uri: string) => ({ uri, cache: 'force-cache' as const });

// Soft colors for the boy and girl touches. Log button colors never change with these.
export const KID_LOOK: Record<string, { accent: string; soft: string; badge: string }> = {
  girl: { accent: '#E27BA5', soft: '#FBDCE7', badge: 'flower' },
  boy: { accent: '#5B9BE8', soft: '#D9E9FB', badge: 'rocket' },
};

export function Avatar({ uri, size, t, sex }: any) {
  const look = sex ? KID_LOOK[sex] : null;
  const face = uri
    ? <Image source={photoSource(uri)} onError={() => photoFailed(uri)} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: (look?.accent ?? t.accent) + '66' }} />
    : (
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: look ? look.soft : t.accent + '33', borderWidth: look ? Math.max(2, size / 30) : 0, borderColor: (look?.accent ?? t.accent) + '66', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: size * 0.48 }}>👶</Text>
      </View>
    );
  if (!look || size < 40) return face;
  const b = Math.round(size * 0.34);
  const badge = (
    <View style={{ width: b, height: b, borderRadius: b / 2, backgroundColor: look.accent, borderWidth: 2, borderColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={look.badge as any} size={Math.round(b * 0.55)} color="#fff" style={look.badge === 'rocket' ? { transform: [{ rotate: '-45deg' }] } : undefined} />
    </View>
  );
  return (
    <View style={{ width: size, height: size }}>
      {face}
      {look.badge === 'rocket'
        ? <Orbit size={size} b={b}>{badge}</Orbit>
        : <View style={{ position: 'absolute', right: -2, bottom: -2 }}>{badge}</View>}
    </View>
  );
}

// The rocket flies once around the photo, nose along the circle, then parks at the bottom right.
// A full-size layer turns; the rocket sits on its right edge pointing up, so it always follows the ring.
function Orbit({ size, b, children }: { size: number; b: number; children: React.ReactNode }) {
  const turn = useRef(new Animated.Value(45)).current;
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!live || still) return;
      turn.setValue(405);
      Animated.timing(turn, { toValue: 45, duration: 2400, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start();
    }).catch(() => {});
    return () => { live = false; };
  }, [turn]);
  const r = size / 2 + 1;
  const rotate = turn.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, transform: [{ rotate }] }}>
      <View style={{ position: 'absolute', left: size / 2 + r - b / 2, top: size / 2 - b / 2 }}>{children}</View>
    </Animated.View>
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
    <View style={{ alignItems: 'center', marginTop: 10, marginBottom: 18 }}>
      <Avatar uri={uri} size={120} t={t} sex={baby.sex} />
      <Pressable accessibilityRole="button" disabled={busy} hitSlop={8} onPress={pick}><Text style={{ color: t.accent, fontFamily: F.bold, fontSize: 16, marginTop: 10 }}>{busy ? 'Saving...' : baby.photo_path ? 'Change photo' : 'Add a photo'}</Text></Pressable>
      {baby.photo_path && !busy ? <Pressable accessibilityRole="button" hitSlop={8} onPress={remove}><Text style={{ color: t.sub, fontFamily: F.bold, marginTop: 10 }}>Remove photo</Text></Pressable> : null}
      <Text style={{ color: t.sub, marginTop: 8 }}>Only your family can see it.</Text>
    </View>
  );
}
