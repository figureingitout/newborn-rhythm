import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { F } from '../lib/ui';
import { logTime } from '../lib/timeLog';

const ITEM = 44;
const ROWS = 5;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const AMPM = ['AM', 'PM'];

// The starting position is only read once, so picking a time does not rebuild the wheel.
const Col = memo(function Col({ t, items, index, onPick, width, align, loop }: any) {
  const n = items.length;
  const reps = loop ? Math.max(3, Math.floor(108 / n / 2) * 2 + 1) : 1;
  const mid = (reps - 1) / 2;
  const total = n * reps;
  const start = useRef(mid * n + index).current;
  // First only the rows you can see, so the sheet slides up smoothly. The rest right after.
  const [full, setFull] = useState(false);
  useEffect(() => { const id = setTimeout(() => setFull(true), 450); return () => clearTimeout(id); }, []);
  const from = full ? 0 : Math.max(0, start - 6);
  const to = full ? total : Math.min(total, start + 7);
  const y = useRef(new Animated.Value(start * ITEM)).current;
  const last = useRef(start);
  const ref = useRef<any>(null);
  const done = (v: number) => {
    const i = Math.max(0, Math.min(total - 1, Math.round(v / ITEM)));
    const idx = i % n;
    onPick(idx);
    if (loop && Math.floor(i / n) !== mid) {
      last.current = mid * n + idx;
      ref.current?.scrollTo?.({ y: (mid * n + idx) * ITEM, animated: false });
    }
  };
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
    useNativeDriver: true,
    listener: (e: any) => {
      const i = Math.round(e.nativeEvent.contentOffset.y / ITEM);
      if (i !== last.current && i >= 0 && i < total) {
        last.current = i;
        Haptics.selectionAsync().catch(() => {});
      }
    },
  });
  return (
    <Animated.ScrollView
      ref={ref}
      style={{ width, height: ITEM * ROWS }}
      contentOffset={{ x: 0, y: start * ITEM }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM}
      decelerationRate="fast"
      nestedScrollEnabled
      scrollEventThrottle={16}
      onScroll={onScroll}
      onMomentumScrollEnd={(e) => done(e.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(e) => {
        const v = e.nativeEvent.velocity;
        if (!v || Math.abs(v.y) < 0.05) done(e.nativeEvent.contentOffset.y);
      }}
    >
      <View key="top" style={{ height: ITEM * (2 + from) }} />
      {Array.from({ length: to - from }, (_, k) => from + k).map((i) => {
        const c = i * ITEM;
        const range = [c - ITEM * 2, c - ITEM, c, c + ITEM, c + ITEM * 2];
        const opacity = y.interpolate({ inputRange: range, outputRange: [0.12, 0.4, 1, 0.4, 0.12], extrapolate: 'clamp' });
        const scale = y.interpolate({ inputRange: range, outputRange: [0.78, 0.9, 1, 0.9, 0.78], extrapolate: 'clamp' });
        return (
          <Animated.View key={i} style={{ height: ITEM, justifyContent: 'center', alignItems: align, paddingHorizontal: 12, opacity, transform: [{ scale }] }}>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 27 }}>{items[i % n]}</Text>
          </Animated.View>
        );
      })}
      <View key="bottom" style={{ height: ITEM * (2 + total - to) }} />
    </Animated.ScrollView>
  );
}, (a: any, b: any) => a.t === b.t);

const pick = (d: Date) => ({ h: (d.getHours() % 12 || 12) - 1, m: d.getMinutes(), pm: d.getHours() >= 12 ? 1 : 0 });

export default function TimeWheel({ t, value, onChange }: any) {
  const v: Date = value instanceof Date && !isNaN(+value) ? value : new Date();
  const sel = useRef(pick(v));
  const [key, setKey] = useState(0);
  useEffect(() => {
    const n = pick(v), c = sel.current;
    if (n.h === c.h && n.m === c.m && n.pm === c.pm) return; // the wheel already shows this time
    sel.current = n;
    setKey((k) => k + 1);
  }, [+v]);
  const push = (patch: any) => {
    const n = { ...sel.current, ...patch };
    sel.current = n;
    const hh = ((n.h + 1) % 12) + (n.pm ? 12 : 0);
    logTime('wheel ' + (n.h + 1) + ':' + n.m + (n.pm ? ' PM' : ' AM'));
    onChange((p: Date) => new Date(p.getFullYear(), p.getMonth(), p.getDate(), hh, n.m));
  };
  const latest = useRef(push);
  latest.current = push;
  const set = useRef({ h: (i: number) => latest.current({ h: i }), m: (i: number) => latest.current({ m: i }), pm: (i: number) => latest.current({ pm: i }) }).current;
  return (
    <View key={key} style={{ width: 256, height: ITEM * ROWS, alignItems: 'center', alignSelf: 'center' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: ITEM * 2, left: 6, right: 6, height: ITEM, borderRadius: 14, backgroundColor: t.accent + '1F', borderWidth: 1, borderColor: t.accent + '40' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Col t={t} items={HOURS} index={sel.current.h} loop width={84} align="flex-end" onPick={set.h} />
        <Text style={{ width: 14, textAlign: 'center', color: t.text, fontFamily: F.heavy, fontSize: 27, marginTop: -2 }}>:</Text>
        <Col t={t} items={MINS} index={sel.current.m} loop width={84} align="flex-start" onPick={set.m} />
        <Col t={t} items={AMPM} index={sel.current.pm} width={74} align="center" onPick={set.pm} />
      </View>
    </View>
  );
}
