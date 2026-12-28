import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { allRows, weeklyBottle, weeklyIncrease } from '../lib/growth';
import { Btn, Card, Chip, Empty, F, s, tap } from '../lib/ui';

type Mode = 'day' | 'week' | 'month' | 'all';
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
  if (mode === 'all') return { start: new Date(2000, 0, 1), end: addDays(startOfDay(new Date()), 1) }; // the first log sets the real start
  const st = new Date(a.getFullYear(), a.getMonth(), 1);
  return { start: st, end: new Date(a.getFullYear(), a.getMonth() + 1, 1) };
}

// Tap a bar, or slide across the bars, to read one. say(i) is the line shown for a bar.
function Bars({ t, title, data, labels, color, say, hint }: any) {
  const [on, setOn] = useState<number | null>(null);
  const width = useRef(1);
  const n = data.length, max = Math.max(...data, 1);
  const pick = (e: any, start?: boolean) => {
    const i = Math.max(0, Math.min(n - 1, Math.floor((e.nativeEvent.locationX / width.current) * n)));
    if (start && i === on) return setOn(null);
    if (i !== on) { tap(); setOn(i); }
  };
  const move = (d: number) => setOn((p) => (p == null ? (d > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, p + d))));
  return (
    <Card t={t}>
      <Text style={{ color: t.text, fontFamily: F.bold }}>{title}</Text>
      <Text style={{ color: on == null ? t.sub : t.accent, fontFamily: on == null ? F.semi : F.bold, fontSize: 13, marginTop: 2 }}>{on == null ? hint : say(on)}</Text>
      <View
        accessible accessibilityRole="adjustable" accessibilityLabel={title} accessibilityValue={{ text: on == null ? hint : say(on) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => { width.current = e.nativeEvent.layout.width || 1; }}
        onStartShouldSetResponder={() => true} onResponderGrant={(e) => pick(e, true)} onResponderMove={(e) => pick(e)}
        style={{ marginTop: 6 }}
      >
        <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'flex-end', height: 96 }}>
          {data.map((v: number, i: number) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', opacity: on == null || on === i ? 1 : 0.35 }}>
              <View style={{ width: '70%', maxWidth: 22, height: Math.max(3, (v / max) * 70), backgroundColor: v > 0 ? color : t.line, borderRadius: 6 }} />
              <Text numberOfLines={1} style={{ color: t.sub, fontSize: 9, marginTop: 4 }}>{labels[i]}</Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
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
  const { start: from, end } = rangeFor(mode, anchor);
  const key = [familyId, babyId, +from, +end].join('|');
  const rows = got?.key === key ? got.rows : seen.get(key) ?? null;

  const load = useCallback(async () => {
    const a = from.toISOString(), b = end.toISOString();
    const [f, d, z, p] = await Promise.all([
      allRows((x, y) => supabase.from('feedings').select('kind,side,amount_oz,started_at').eq('family_id', familyId).eq('baby_id', babyId).gte('started_at', a).lt('started_at', b).order('started_at').order('id').range(x, y)),
      allRows((x, y) => supabase.from('diapers').select('kind,logged_at').eq('family_id', familyId).eq('baby_id', babyId).gte('logged_at', a).lt('logged_at', b).order('logged_at').order('id').range(x, y)),
      allRows((x, y) => supabase.from('sleeps').select('started_at,ended_at').eq('family_id', familyId).eq('baby_id', babyId).lt('started_at', b).gte('started_at', new Date(+from - 86400000).toISOString()).order('started_at').order('id').range(x, y)),
      allRows((x, y) => supabase.from('pumpings').select('amount_oz,started_at').eq('family_id', familyId).gte('started_at', a).lt('started_at', b).order('started_at').order('id').range(x, y)),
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

  // All time begins on the day of the first log.
  const start = useMemo(() => {
    if (mode !== 'all') return from;
    const firsts = rows ? [rows.f[0]?.started_at, rows.d[0]?.logged_at, rows.z[0]?.started_at, rows.p[0]?.started_at].filter(Boolean).map((x: string) => +new Date(x)) : [];
    return firsts.length ? startOfDay(new Date(Math.min(...firsts))) : startOfDay(new Date());
  }, [rows, key]);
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
        for (let i = Math.max(0, dayIdx(x.started_at)); i < days.length && +days[i] < en; i++) { const lo = Math.max(st, +days[i]), hi = Math.min(en, +addDays(days[i], 1)); if (hi > lo) sleepH[i] += (hi - lo) / 3600000; }
      });
    }
    return { days, feeds, wet, poop, sleepH, bottle, pump, nurse, bottles };
  }, [rows, key, +start]);
  // All time shows one bar per week, as an average day in that week.
  const weeks = useMemo(() => {
    if (mode !== 'all' || !rows) return null;
    const list: { start: Date; at: number[] }[] = [];
    days.forEach((d, i) => { if (!list.length || d.getDay() === 0) list.push({ start: addDays(d, -d.getDay()), at: [] }); list[list.length - 1].at.push(i); });
    const bottles = weeklyBottle(rows.f.filter((x: any) => x.kind === 'bottle').map((x: any) => ({ at: x.started_at, oz: x.amount_oz })));
    return { list, bottles, up: weeklyIncrease(bottles) };
  }, [days, rows, mode]);
  const now = Date.now();
  const elapsed = Math.max(1, days.filter((d) => +d <= now).length);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const totFeeds = sum(feeds), totWet = sum(wet), totPoop = sum(poop), totSleep = sum(sleepH), totBottle = sum(bottle), totPump = sum(pump);

  const label = mode === 'all' ? `Since ${start.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}` : mode === 'day' ? start.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : mode === 'week' ? `${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} to ${addDays(end, -1).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : start.toLocaleDateString([], { month: 'long', year: 'numeric' });
  const shift = (n: number) => {
    tap();
    if (mode === 'day') setAnchor(addDays(anchor, n));
    else if (mode === 'week') setAnchor(addDays(anchor, 7 * n));
    else setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + n, 1));
  };
  const canNext = mode !== 'all' && +end <= now;
  const dl = days.map((d) => (mode === 'week' ? 'SMTWTFS'[d.getDay()] : mode === 'month' ? (d.getDate() % 5 === 1 ? String(d.getDate()) : '') : ''));
  const per = mode === 'day' ? '' : ' per day';
  const avg = (v: number) => (mode === 'day' ? v : v / elapsed);

  const dayName = (i: number) => days[i].toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const span = (w: { start: Date }) => `${w.start.toLocaleDateString([], { month: 'short', day: 'numeric' })} to ${addDays(w.start, 6).toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
  const md = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;
  const thin = (n: number, i: number) => i % Math.ceil(n / 7) === 0; // at most 7 labels fit
  const move = (v: number) => (Math.abs(v) < 0.05 ? 'about the same' : `${v > 0 ? 'up' : 'down'} ${oz(Math.abs(v))} a day`);
  // One set of bars: a bar per day, or in All time a bar per week with that week's average day.
  const bars = (title: string, data: number[], color: string, say: (v: number) => string, weekly?: (number | null)[]) => {
    if (!weeks) return <Bars key={title + key} t={t} title={`${title} each day`} data={data} labels={dl} color={color} hint="Tap a bar to see that day" say={(i: number) => `${dayName(i)}: ${+days[i] > now ? 'still to come' : say(data[i])}`} />;
    const per: (number | null)[] = weekly ?? weeks.list.map((w) => w.at.reduce((x, i) => x + data[i], 0) / w.at.length);
    return <Bars key={title + key} t={t} title={`${title} per day, by week`} data={per.map((v) => v ?? 0)} labels={weeks.list.map((w, i) => (thin(per.length, i) ? md(w.start) : ''))} color={color} hint="Tap a bar to see that week" say={(i: number) => `${span(weeks.list[i])}: ${per[i] == null ? 'no full days' : `about ${say(r1(per[i]!))} a day`}`} />;
  };

  const share = () => Share.share({ message: [
    `Newborn report: ${label}`,
    `Feeds: ${totFeeds} (${nurse} nursing, ${bottles} bottle)${mode === 'day' ? '' : `, about ${r1(avg(totFeeds))}${per}`}`,
    `Bottle total: ${oz(totBottle)}${mode === 'day' ? '' : `, about ${oz(avg(totBottle))}${per}`}`,
    weeks?.up != null ? `Bottle amount per day: ${move(weeks.up)} each week` : null,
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
        <View style={{ flex: 1, flexDirection: 'row', padding: 4, borderRadius: 18, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, marginBottom: 10 }}>{(['day', 'week', 'month', 'all'] as Mode[]).map((m) => <Pressable key={m} onPress={() => { tap(); setMode(m); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 14, backgroundColor: mode === m ? t.accent : 'transparent' }}><Text style={{ color: mode === m ? '#fff' : t.text, fontFamily: F.heavy, fontSize: 15 }}>{m === 'day' ? 'Day' : m === 'week' ? 'Week' : m === 'month' ? 'Month' : 'All time'}</Text></Pressable>)}</View>
      </View>
      <Card t={t}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {mode === 'all' ? <View style={{ width: 24 }} /> : <Pressable onPress={() => shift(-1)} hitSlop={12}><Ionicons name="chevron-back" size={24} color={t.accent} /></Pressable>}
          <Pressable onPress={() => { tap(); setAnchor(new Date()); }}><Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 17 }}>{label}</Text></Pressable>
          {mode === 'all' ? <View style={{ width: 24 }} /> : <Pressable onPress={() => canNext && shift(1)} hitSlop={12}><Ionicons name="chevron-forward" size={24} color={canNext ? t.accent : t.line} /></Pressable>}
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
              {weeks && weeks.bottles.length ? (
                <Card t={t}>
                  <Text style={{ color: t.text, fontFamily: F.bold }}>Bottle amount, week by week</Text>
                  <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 19, marginTop: 6 }}>{weeks.up == null ? 'Still learning' : move(weeks.up).replace(/^./, (c) => c.toUpperCase())}</Text>
                  <Text style={{ color: t.sub, fontSize: 12, marginTop: 2, marginBottom: 6 }}>{weeks.up == null ? 'Shows after two weeks with at least 3 full days of bottles.' : 'On average, each week compared with the one before'}</Text>
                  {[...weeks.bottles].reverse().map((w) => (
                    <View key={+w.start} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: t.line }}>
                      <Text style={{ color: t.text, fontFamily: F.semi, flex: 1 }}>{span(w)}</Text>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ color: t.text, fontFamily: F.bold }}>{w.avg == null ? 'No full days yet' : `${oz(w.avg)} a day`}</Text>
                        {w.change != null ? <Text style={{ color: t.accent, fontFamily: F.semi, fontSize: 12 }}>{Math.abs(w.change) < 0.05 ? 'same as the week before' : `${w.change > 0 ? '+' : '−'}${oz(Math.abs(w.change))}`}</Text> : w.avg != null && !w.full ? <Text style={{ color: t.sub, fontSize: 12 }}>{w.days === 1 ? 'only 1 full day' : `only ${w.days} full days`}</Text> : null}
                      </View>
                    </View>
                  ))}
                  <Text style={{ color: t.sub, fontSize: 12, marginTop: 6 }}>Average of the days with a bottle logged. Today and the very first day are left out because they are not full days.</Text>
                </Card>
              ) : null}
              {bars('Bottle amount', bottle, '#F2A97E', oz, weeks?.list.map((w) => weeks.bottles.find((b) => +b.start === +w.start)?.avg ?? null))}
              {bars('Feeds', feeds, t.accent, (v) => `${v} ${v === 1 ? 'feed' : 'feeds'}`)}
              {bars('Sleep', sleepH, '#8E9BE8', hrs)}
              {bars('Diapers', days.map((_, i) => wet[i] + poop[i]), '#6FB7E8', (v) => `${v} ${v === 1 ? 'diaper' : 'diapers'}`)}
            </View>
          )}
          <Btn t={t} soft label="Share this summary" onPress={share} />
        </View>
      )}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>These are counts from your own logs, grouped by calendar day (midnight to midnight). They are not targets and are not medical advice. Every baby is different. Talk to your pediatrician about any concern.</Text>
    </ScrollView>
  );
}