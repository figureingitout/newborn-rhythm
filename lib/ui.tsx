import React, { useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';

export const F = { semi: 'Nunito_600SemiBold', bold: 'Nunito_700Bold', heavy: 'Nunito_800ExtraBold' };
export const tap = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); };
export const KB = { automaticallyAdjustKeyboardInsets: true, keyboardShouldPersistTaps: 'handled' as const, keyboardDismissMode: 'interactive' as const };

export const s = StyleSheet.create({
  h1: { fontSize: 32, fontFamily: 'Nunito_800ExtraBold', marginBottom: 12 },
  h2: { fontSize: 19, fontFamily: 'Nunito_700Bold', marginVertical: 10 },
  input: { padding: 14, borderRadius: 16, marginBottom: 10, fontSize: 16 },
  card: { padding: 14, borderRadius: 22, marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 18, marginBottom: 8 },
});

export const Btn = ({ t, label, onPress, soft, danger }: any) => (
  <Pressable onPress={onPress} style={({ pressed }) => ({ backgroundColor: danger ? '#F4B6B6' : soft ? t.line : t.accent, padding: 14, borderRadius: 16, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ color: danger ? '#5A1F1F' : soft ? t.text : '#fff', fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
  </Pressable>
);
export const Chip = ({ t, label, on, onPress }: any) => (
  <Pressable onPress={onPress} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, marginBottom: 8, backgroundColor: on ? t.accent : t.line }}>
    <Text style={{ color: on ? '#fff' : t.text, fontFamily: F.bold }}>{label}</Text>
  </Pressable>
);
export const Card = ({ t, children, style }: any) => <View style={[s.card, { backgroundColor: t.card }, style]}>{children}</View>;
export const Input = ({ t, style, ...p }: any) => <TextInput placeholderTextColor={t.sub} {...p} style={[s.input, { backgroundColor: t.card, color: t.text }, style]} />;
export const Sec = ({ t, children }: any) => (
  <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8, marginTop: 6 }}>{children}</Text>
);
export function Empty({ t, emoji, title, body }: any) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 20 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 17, marginTop: 8 }}>{title}</Text>
      <Text style={{ color: t.sub, textAlign: 'center', marginTop: 4 }}>{body}</Text>
    </View>
  );
}
export function SwipeRow({ children, onDelete }: any) {
  const x = useRef(new Animated.Value(0)).current;
  const open = useRef(false);
  const snap = (to: number) => { open.current = to !== 0; Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0 }).start(); };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderMove: (_e, g) => { const b = open.current ? -88 : 0; x.setValue(Math.max(-88, Math.min(0, b + g.dx))); },
    onPanResponderRelease: (_e, g) => { const b = open.current ? -88 : 0; snap(b + g.dx < -44 ? -88 : 0); },
    onPanResponderTerminate: () => snap(open.current ? -88 : 0),
  })).current;
  return (
    <View style={{ marginBottom: 8 }}>
      <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 96, borderRadius: 18, backgroundColor: '#E5484D' }}>
        <Pressable onPress={() => { snap(0); onDelete(); }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="trash" size={22} color="#fff" />
          <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 12, marginTop: 2 }}>Delete</Text>
        </Pressable>
      </View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
    </View>
  );
}
