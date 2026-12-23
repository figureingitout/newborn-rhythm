import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import * as usage from '../lib/analytics';
import { moveTab, orderTabs } from '../lib/tabOrder';
import { F, tap } from '../lib/ui';

type Tab = { k: string; on: string; off: string };
const SIDE = 14, PAD = 6;

// The bottom tabs. Hold one to rearrange them, drag, then tap Done.
// Tabs are always drawn in the same order and slid to their place, so nothing jumps when one is dropped.
export default function TabBar({ t, tabs, colors, tab, onTab, saved, onOrder }: { t: any; tabs: Tab[]; colors: Record<string, string>; tab: string; onTab: (k: string) => void; saved?: string[] | null; onOrder: (order: string[]) => void }) {
  const all = tabs.map((x) => x.k);
  const w = (useWindowDimensions().width - 2 * (SIDE + PAD)) / all.length;
  const [edit, setEdit] = useState(false);
  const [lifted, setLifted] = useState<string | null>(null);
  const order = useRef<string[]>(orderTabs(all, saved));
  const spot = (k: string) => (order.current.indexOf(k) - all.indexOf(k)) * w;
  const anim = useRef<Record<string, { x: Animated.Value; up: Animated.Value }>>({}).current;
  all.forEach((k) => { anim[k] ??= { x: new Animated.Value(spot(k)), up: new Animated.Value(0) }; });
  const settle = (skip?: string | null) => all.forEach((k) => { if (k !== skip) Animated.spring(anim[k].x, { toValue: spot(k), useNativeDriver: true, speed: 22, bounciness: 5 }).start(); });

  const savedKey = orderTabs(all, saved).join();
  useEffect(() => { if (order.current.join() !== savedKey) { order.current = savedKey.split(','); settle(); } }, [savedKey]);
  useEffect(() => { all.forEach((k) => anim[k].x.setValue(spot(k))); }, [w]);

  const wig = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!edit) return;
    let loop: Animated.CompositeAnimation | null = null, live = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (!live || still) return;
      loop = Animated.loop(Animated.sequence([1, -1, 0].map((v) => Animated.timing(wig, { toValue: v, duration: v ? 130 : 65, useNativeDriver: true }))));
      loop.start();
    });
    return () => { live = false; loop?.stop(); wig.setValue(0); };
  }, [edit]);

  const held = useRef<string | null>(null); // the tab under a finger that has been held long enough
  const drag = useRef<{ k: string; from: number } | null>(null);
  const lift = (k: string | null) => { setLifted(k); all.forEach((x) => Animated.spring(anim[x].up, { toValue: x === k ? 1 : 0, useNativeDriver: true, speed: 30, bounciness: 4 }).start()); };
  const drop = () => {
    const d = drag.current;
    drag.current = null; held.current = null;
    lift(null); settle();
    if (d && order.current.indexOf(d.k) !== d.from) { usage.track('tabs_moved'); onOrder(order.current); }
  };
  const now = useRef<any>(null);
  now.current = {
    edit,
    grab: (pageX: number) => {
      const k = held.current ?? order.current[Math.max(0, Math.min(all.length - 1, Math.floor((pageX - SIDE - PAD) / w)))];
      anim[k].x.stopAnimation();
      drag.current = { k, from: order.current.indexOf(k) };
      lift(k);
    },
    move: (dx: number) => {
      const d = drag.current;
      if (!d) return;
      const at = Math.max(0, Math.min(all.length - 1, d.from + dx / w));
      anim[d.k].x.setValue((at - all.indexOf(d.k)) * w);
      const to = Math.round(at);
      if (to !== order.current.indexOf(d.k)) { order.current = moveTab(order.current, d.k, to); Haptics.selectionAsync().catch(() => {}); settle(d.k); }
    },
    drop,
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponderCapture: () => now.current.edit,
    onMoveShouldSetPanResponderCapture: (_e, g) => !!held.current && Math.abs(g.dx) + Math.abs(g.dy) > 2,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => now.current.grab(e.nativeEvent.pageX),
    onPanResponderMove: (_e, g) => now.current.move(g.dx),
    onPanResponderRelease: () => now.current.drop(),
    onPanResponderTerminate: () => now.current.drop(),
  })).current;

  const begin = (k: string) => { held.current = k; if (edit) return; Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); usage.track('tabs_edit'); setEdit(true); };
  const done = () => { tap(); setEdit(false); };
  // For VoiceOver, which cannot drag.
  const nudge = (k: string, by: number) => {
    const from = order.current.indexOf(k);
    order.current = moveTab(order.current, k, from + by);
    settle();
    if (order.current.indexOf(k) !== from) onOrder(order.current);
  };

  return (
    <>
      {edit ? <Pressable accessibilityLabel="Done moving tabs" onPress={done} style={[StyleSheet.absoluteFill, { backgroundColor: t.bg, opacity: 0.6, zIndex: 25 }]} /> : null}
      <View style={{ zIndex: 30 }}>
        {edit ? (
          <View style={{ position: 'absolute', left: SIDE, right: SIDE, bottom: '100%', marginBottom: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: t.ink, borderRadius: 18, paddingVertical: 8, paddingLeft: 16, paddingRight: 8 }}>
            <Text style={{ flex: 1, color: '#fff', fontFamily: F.semi, fontSize: 14.5 }}>Drag the tabs where you want them</Text>
            <Pressable accessibilityRole="button" onPress={done} hitSlop={8} style={{ backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9 }}><Text style={{ color: t.ink, fontFamily: F.heavy, fontSize: 15 }}>Done</Text></Pressable>
          </View>
        ) : null}
        <View {...pan.panHandlers} style={[st.bar, { backgroundColor: t.card }]}>
          {tabs.map((x, i) => {
            const on = tab === x.k, tint = colors[x.k] ?? t.accent, up = lifted === x.k, a = anim[x.k];
            const turn = wig.interpolate({ inputRange: [-1, 1], outputRange: i % 2 ? ['-2.5deg', '2.5deg'] : ['2.5deg', '-2.5deg'] });
            const scale = a.up.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }), rise = a.up.interpolate({ inputRange: [0, 1], outputRange: [0, -16] });
            return (
              <Animated.View key={x.k} style={{ flex: 1, zIndex: up ? 2 : 1, transform: [{ translateX: a.x }, { translateY: rise }, { scale }, { rotate: up ? '0deg' : turn }] }}>
                <Pressable
                  accessibilityRole="tab" accessibilityState={{ selected: on }}
                  accessibilityActions={[{ name: 'activate' }, { name: 'left', label: 'Move left' }, { name: 'right', label: 'Move right' }]}
                  onAccessibilityAction={(e) => { const n = e.nativeEvent.actionName; if (n === 'activate') onTab(x.k); else nudge(x.k, n === 'left' ? -1 : 1); }}
                  delayLongPress={400} onLongPress={() => begin(x.k)} onPressOut={() => { held.current = null; }}
                  onPress={() => { if (edit) return; tap(); if (!on) usage.tapped('Tab: ' + x.k); onTab(x.k); }}
                  style={[st.tab, up ? [st.up, { backgroundColor: t.card }] : on ? { backgroundColor: tint + '26' } : null]}
                >
                  <Ionicons name={(on ? x.on : x.off) as any} size={23} color={on || up ? tint : t.sub} />
                  <Text style={{ color: on || up ? tint : t.sub, fontSize: 10, marginTop: 2, fontFamily: on || up ? F.bold : F.semi }}>{x.k}</Text>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </View>
    </>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', marginHorizontal: SIDE, marginBottom: Platform.OS === 'ios' ? 6 : 10, padding: PAD, borderRadius: 30, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  tab: { alignItems: 'center', paddingVertical: 7, borderRadius: 22 },
  up: { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 5 } },
});
