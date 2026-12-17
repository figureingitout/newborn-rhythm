import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { Btn, Card, Chip, Empty, F, s, tap } from '../lib/ui';

type Mode = 'day' | 'week' | 'month';
const ML = 29.5735;
const STAT_C: Record<string, string> = { '🍼': '#F8C8D4', '😴': '#C5D0F7', '💧': '#BFE0F5', '💩': '#E9D3BC', '🥛': '#FBD9C0', '🤱': '#D8C9F2' };
const r1 = (n: number) => Math.round(n * 10) / 10;
const oz = (v: number) => `${r1(v)} oz (${Math.round(v * ML)} ml)`;
const hrs = (h: number) => `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function rangeFor(mode: Mode, anchor: Date) {
  const a = startOfDay(anchor);
  if (mode === 'day') return { start: a, end: addDays(a, 1) };
  if (mode === 'week') { const st = addDays(a, -a.getDay()); return { start: st, end: addDays(st, 7) }; }
  const st = new Date(a.getFullYear(), a.getMonth(), 1);
  return { start: st, end: new Date(a.getFullYear(), a.getMonth() + 1, 1) };
}

function Bars({ t, data, labels, color }: any) {
  const max = Math.max(...data, 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 96, marginTop: 6 }}>
      {data.map((v: number, i: number) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
          <View style={{ width: '70%', maxWidth: 22, height: Math.max(3, (v / max) * 70), backgroundColor: v > 0 ? color : t.line, borderRadius: 6 }} />
          <Text style={{ color: t.sub, fontSize: 9, marginTop: 4 }}>{labels[i]}</Text>
        </View>
      ))}
    </View>
  );
}

// Shown in place of the six totals while a period loads.
function Loading({ t }: any) {
  const bar = (width: any, height: number, marginTop: number) => <View style={{ width, height, borderRadius: height / 2, backgroundColor: t.line, marginTop }} />;
  return (
    <View accessible accessibilityLabel="Loading report">
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
          {[0, 1].map((j) => <Card key={j} t={t} style={{ flex: 1, marginBottom: 0, height: 118 }}>{bar(24, 24, 0)}{bar('55%', 10, 12)}{bar('38%', 16, 10)}</Card>)}
        </View>
      ))}
    </View>
  );
}

export default function Report({ t, familyId, babyId, active = true }: any) {
  const [mode, setMode] = useState<Mode>('week');
  const [anchor, setAnchor] = useState(new Date());
  const seen = useRef(new Map<string, any>()).current; // periods already loaded show right away
  const [got, setGot] = useState<{ key: string; rows: any } | null>(null);
  const [failed, setFailed] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const { start, end } = rangeFor(mode, anchor);
  const key = [familyId, babyId, +start, +end].join('|');
  const rows = got?.key === key ? got.rows : seen.get(key) ?? null;

  const load = useCallback(async () => {
    const a = start.toISOString(), b = end.toISOString();
    const [f, d, z, p] = await Promise.all([
      supabase.from('feedings').select('kind,side,amount_oz,started_at').eq('family_id', familyId).eq('baby_id', babyId).gte('started_at', a).lt('started_at', b),
      supabase.from('diapers').select('kind,logged_at').eq('family_id', familyId).eq('baby_id', babyId).gte('logged_at', a).lt('logged_at', b),
      supabase.from('sleeps').select('started_at,ended_at').eq('family_id', familyId).eq('baby_id', babyId).lt('started_at', b).gte('started_at', new Date(+start - 86400000).toISOString()),
      supabase.from('pumpings').select('amount_oz,started_at').eq('family_id', familyId).gte('started_at', a).lt('started_at', b),
    ]);
    if (f.error || d.error || z.error || p.error) { setFailed(key); return; }
    const next = { f: f.data, d: d.data, z: z.data, p: p.data };
    seen.set(key, next);
    setFailed(''); setGot({ key, rows: next });
  }, [key]);
  useEffect(() => { if (active) load(); }, [load, active]);
  const today = useRef(new Date().toDateString());
  useEffect(() => {
    const d = new Date();
    if (active && today.current !== d.toDateString()) { today.current = d.toDateString(); setAnchor(d); }
  }, [active]);

  const { days, feeds, wet, poop, sleepH, bottle, pump, nurse, bottles } = useMemo(() => {
    const days: Date[] = [];
    for (let d = start; +d < +end; d = addDays(d, 1)) days.push(d);
    const now = Date.now();
    const dayIdx = (iso: string) => Math.round((+startOfDay(new Date(iso)) - +start) / 86400000);

    const feeds = days.map(() => 0), wet = days.map(() => 0), poop = days.map(() => 0), sleepH = days.map(() => 0), bottle = days.map(() => 0), pump = days.map(() => 0);
    let nurse = 0, bottles = 0;
    if (rows) {
      rows.f.forEach((x: any) => { const i = dayIdx(x.started_at); if (i >= 0 && i < days.length) { feeds[i]++; if (x.kind === 'bottle') { bottles++; bottle[i] += Number(x.amount_oz ?? 0); } else nurse++; } });
      rows.d.forEach((x: any) => { const i = dayIdx(x.logged_at); if (i >= 0 && i < days.length) { if (x.kind === 'pee') wet[i]++; else poop[i]++; } });
      rows.p.forEach((x: any) => { const i = dayIdx(x.started_at); if (i >= 0 && i < days.length) pump[i] += Number(x.amount_oz ?? 0); });
      rows.z.forEach((x: any) => {
        const st = +new Date(x.started_at);
        const en = x.ended_at ? +new Date(x.ended_at) : (now - st < 18 * 3600000 ? now : st);
        days.forEach((d, i) => { const lo = Math.max(st, +d), hi = Math.min(en, +addDays(d, 1)); if (hi > lo) sleepH[i] += (hi - lo) / 3600000; });
      });
    }
    return { days, feeds, wet, poop, sleepH, bottle, pump, nurse, bottles };
  }, [rows, key]);
  const now = Date.now();
  const elapsed = Math.max(1, days.filter((d) => +d <= now).length);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const totFeeds = sum(feeds), totWet = sum(wet), totPoop = sum(poop), totSleep = sum(sleepH), totBottle = sum(bottle), totPump = sum(pump);

  const label = mode === 'day' ? start.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : mode === 'week' ? `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} to ${addDays(end, -1).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : start.toLocaleDateString([], { month: 'long', year: 'numeric' });
  const shift = (n: number) => {
    tap();
    if (mode === 'day') setAnchor(addDays(anchor, n));
    else if (mode === 'week') setAnchor(addDays(anchor, 7 * n));
    else setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + n, 1));
  };
  const canNext = +end <= now;
  const dl = days.map((d) => (mode === 'week' ? 'SMTWTFS'[d.getDay()] : mode === 'month' ? (d.getDate() % 5 === 1 ? String(d.getDate()) : '') : ''));
  const per = mode === 'day' ? '' : ' per day';
  const avg = (v: number) => (mode === 'day' ? v : v / elapsed);

  const share = () => Share.share({ message: [
    `Newborn report: ${label}`,
    `Feeds: ${totFeeds} (${nurse} nursing, ${bottles} bottle)${mode === 'day' ? '' : `, about ${r1(avg(totFeeds))}${per}`}`,
    `Bottle total: ${oz(totBottle)}${mode === 'day' ? '' : `, about ${oz(avg(totBottle))}${per}`}`,
    totPump > 0 ? `Pumped: ${oz(totPump)}` : null,
    `Diapers: ${totWet} wet, ${totPoop} dirty${mode === 'day' ? '' : `, about ${r1(avg(totWet))} wet and ${r1(avg(totPoop))} dirty${per}`}`,
    `Sleep logged: ${hrs(totSleep)}${mode === 'day' ? '' : `, about ${hrs(avg(totSleep))}${per}`}`,
  ].filter(Boolean).join('\n') });

  const stat = (emoji: string, title: string, value: string, sub?: string) => (
    <Card t={t} style={{ flex: 1, marginBottom: 0, borderLeftWidth: 6, borderLeftColor: STAT_C[emoji] ?? t.accent }}>
      <Text style={{ fontSize: 22 }}>{emoji}</Text>
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 4 }}>{title}</Text>
      <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 19, marginTop: 2 }}>{value}</Text>
      {sub ? <Text style={{ color: t.sub, fontSize: 11, marginTop: 2 }}>{sub}</Text> : null}
    </Card>
  );

  return (
    <ScrollView scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 160 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <Text style={[s.h1, { color: t.text }]}>Reports</Text>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, flexDirection: 'row', padding: 4, borderRadius: 18, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, marginBottom: 10 }}>{(['day', 'week', 'month'] as Mode[]).map((m) => <Pressable key={m} onPress={() => { tap(); setMode(m); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: mode === m ? t.accent : 'transparent' }}><Text style={{ color: mode === m ? '#fff' : t.text, fontFamily: F.heavy, fontSize: 16 }}>{m === 'day' ? 'Day' : m === 'week' ? 'Week' : 'Month'}</Text></Pressable>)}</View>
      </View>
      <Card t={t}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => shift(-1)} hitSlop={12}><Ionicons name="chevron-back" size={24} color={t.accent} /></Pressable>
          <Pressable onPress={() => { tap(); setAnchor(new Date()); }}><Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 17 }}>{label}</Text></Pressable>
          <Pressable onPress={() => canNext && shift(1)} hitSlop={12}><Ionicons name="chevron-forward" size={24} color={canNext ? t.accent : t.line} /></Pressable>
        </View>
      </Card>

      {!rows ? (failed === key ? <Empty t={t} emoji="📡" title="Could not load this" body="Check your connection, then pull down to try again." /> : <Loading t={t} />) : totFeeds + totWet + totPoop + totSleep + totPump === 0 ? (
        <Empty t={t} emoji="📊" title="Nothing logged in this period" body="Try another day or week, or log something on Today." />
      ) : (
        <View>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
            {stat('🍼', 'Feeds', String(totFeeds), `${nurse} nursing · ${bottles} bottle${mode === 'day' ? '' : ` · about ${r1(avg(totFeeds))}${per}`}`)}
            {stat('😴', 'Sleep logged', hrs(totSleep), mode === 'day' ? undefined : `about ${hrs(avg(totSleep))}${per}`)}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
            {stat('💧', 'Wet diapers', String(totWet), mode === 'day' ? undefined : `about ${r1(avg(totWet))}${per}`)}
            {stat('💩', 'Dirty diapers', String(totPoop), mode === 'day' ? undefined : `about ${r1(avg(totPoop))}${per}`)}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
            {stat('🥛', 'Bottle total', oz(totBottle), mode === 'day' ? undefined : `about ${oz(avg(totBottle))}${per}`)}
            {stat('🤱', 'Pumped', oz(totPump))}
          </View>

          {mode !== 'day' && (
            <View>
              <Card t={t}><Text style={{ color: t.text, fontFamily: F.bold }}>Feeds each day</Text><Bars t={t} data={feeds} labels={dl} color={t.accent} /></Card>
              <Card t={t}><Text style={{ color: t.text, fontFamily: F.bold }}>Sleep each day (hours)</Text><Bars t={t} data={sleepH} labels={dl} color="#8E9BE8" /></Card>
              <Card t={t}><Text style={{ color: t.text, fontFamily: F.bold }}>Diapers each day</Text><Bars t={t} data={days.map((_, i) => wet[i] + poop[i])} labels={dl} color="#6FB7E8" /></Card>
            </View>
          )}
          <Btn t={t} soft label="Share this summary" onPress={share} />
        </View>
      )}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>These are counts from your own logs, grouped by calendar day (midnight to midnight). They are not targets and are not medical advice. Every baby is different. Talk to your pediatrician about any concern.</Text>
    </ScrollView>
  );
}