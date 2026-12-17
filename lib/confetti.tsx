import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

const CONFETTI: Record<string, string[]> = { girl: ['🌸', '💖', '🎀', '✨', '🌷', '🦋'], boy: ['🚀', '⭐', '💙', '✨', '🎈', '🦖'] };
export function Confetti({ onDone, mode }: any) {
  const set = CONFETTI[mode] ?? ['🎉', '✨', '💖', '⭐', '🎈'];
  const items = useRef(Array.from({ length: 28 }, (_, i) => ({ x: Math.random() * 90, delay: Math.random() * 500, v: new Animated.Value(0), e: set[i % set.length] }))).current;
  useEffect(() => {
    Animated.parallel(items.map((it) => Animated.timing(it.v, { toValue: 1, duration: 2000, delay: it.delay, useNativeDriver: true }))).start(() => onDone && onDone());
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {items.map((it, i) => (
        <Animated.Text key={i} style={{ position: 'absolute', left: `${it.x}%`, top: 0, fontSize: 24, opacity: it.v.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: it.v.interpolate({ inputRange: [0, 1], outputRange: [-30, 650] }) }] }}>{it.e}</Animated.Text>
      ))}
    </View>
  );
}
