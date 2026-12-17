import React, { useRef } from 'react';
import { Animated, Dimensions, PanResponder, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { tapped } from './analytics';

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
  <Pressable onPress={onPress ? (e: any) => { tapped(label); onPress(e); } : undefined} style={({ pressed }) => ({ backgroundColor: danger ? '#F4B6B6' : soft ? t.line : t.accent, padding: 14, borderRadius: 16, alignItems: 'center', opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ color: danger ? '#5A1F1F' : soft ? t.text : '#fff', fontFamily: F.bold, fontSize: 16 }}>{label}</Text>
  </Pressable>
);
export const Chip = ({ t, label, on, onPress }: any) => (
  <Pressable onPress={onPress ? (e: any) => { tapped(label); onPress(e); } : undefined} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8, marginBottom: 8, backgroundColor: on ? t.accent : t.line }}>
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

const SCREEN_W = Dimensions.get('window').width;
export function SwipeRow({ children, onDelete }: any) {
  const x = useRef(new Animated.Value(0)).current;
  const busy = useRef(false);
  const del = useRef(onDelete);
  del.current = onDelete;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_e, g) => { if (!busy.current) x.setValue(Math.min(0, g.dx)); },
    onPanResponderRelease: (_e, g) => {
      if (busy.current) return;
      if (g.dx < -SCREEN_W * 0.35 || (g.vx < -0.9 && g.dx < -60)) {
        busy.current = true;
        Animated.timing(x, { toValue: -SCREEN_W, duration: 160, useNativeDriver: true }).start(() => {
          del.current();
          x.setValue(0);
          busy.current = false;
        });
      } else {
        Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 4 }).start();
      }
    },
    onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
  })).current;
  const bgOpacity = x.interpolate({ inputRange: [-60, -10, 0], outputRange: [1, 0.6, 0], extrapolate: 'clamp' });
  return (
    <View style={{ marginBottom: 8 }}>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderRadius: 18, backgroundColor: '#E5484D', opacity: bgOpacity, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 22 }}>
        <Ionicons name="trash" size={24} color="#fff" />
      </Animated.View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
    </View>
  );
}
