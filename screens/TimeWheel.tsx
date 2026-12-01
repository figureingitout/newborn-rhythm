import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { F } from '../lib/ui';
import { logTime } from '../lib/timeLog';

const ITEM = 40;
const ROWS = 5;
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINS = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const AMPM = ['AM', 'PM'];

function Col({ t, items, index, onPick, width }: any) {
  const done = (y: number) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(y / ITEM)));
    onPick(i);
  };
  return (
    <ScrollView
      style={{ width, height: ITEM * ROWS }}
      contentOffset={{ x: 0, y: index * ITEM }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM}
      decelerationRate="fast"
      nestedScrollEnabled
      onMomentumScrollEnd={(e) => done(e.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(e) => {
        const v = e.nativeEvent.velocity;
        if (!v || Math.abs(v.y) < 0.05) done(e.nativeEvent.contentOffset.y);
      }}
    >
      <View style={{ height: ITEM * 2 }} />
      {items.map((x: string, i: number) => (
        <View key={i} style={{ height: ITEM, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 22 }}>{x}</Text>
        </View>
      ))}
      <View style={{ height: ITEM * 2 }} />
    </ScrollView>
  );
}

const pick = (d: Date) => ({ h: (d.getHours() % 12 || 12) - 1, m: d.getMinutes(), pm: d.getHours() >= 12 ? 1 : 0 });

export default function TimeWheel({ t, value, onChange }: any) {
  const v: Date = value instanceof Date && !isNaN(+value) ? value : new Date();
  const sel = useRef(pick(v));
  const mine = useRef<number | null>(null);
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (mine.current !== null && mine.current === +v) return;
    sel.current = pick(v);
    setKey((k) => k + 1);
  }, [+v]);
  const push = (patch: any) => {
    const n = { ...sel.current, ...patch };
    sel.current = n;
    const hh = ((n.h + 1) % 12) + (n.pm ? 12 : 0);
    mine.current = +new Date(v.getFullYear(), v.getMonth(), v.getDate(), hh, n.m);
    logTime('wheel ' + (n.h + 1) + ':' + n.m + (n.pm ? ' PM' : ' AM'));
    onChange((p: Date) => new Date(p.getFullYear(), p.getMonth(), p.getDate(), hh, n.m));
  };
  return (
    <View key={key} style={{ width: 220, height: ITEM * ROWS, alignItems: 'center' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: ITEM * 2, left: 0, right: 0, height: ITEM, borderRadius: 12, backgroundColor: t.line }} />
      <View style={{ flexDirection: 'row' }}>
        <Col t={t} items={HOURS} index={sel.current.h} width={70} onPick={(i: number) => push({ h: i })} />
        <Col t={t} items={MINS} index={sel.current.m} width={80} onPick={(i: number) => push({ m: i })} />
        <Col t={t} items={AMPM} index={sel.current.pm} width={70} onPick={(i: number) => push({ pm: i })} />
      </View>
    </View>
  );
}
