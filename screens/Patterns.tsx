import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Btn, Card, Empty, F, s, tap } from '../lib/ui';

const BLOCKS: { key: string; label: string; emoji: string; range: string; test: (h: number) => boolean }[] = [
  { key: 'morning', label: 'Morning', emoji: '🌅', range: '5 AM to noon', test: (h) => h >= 5 && h < 12 },
  { key: 'afternoon', label: 'Afternoon', emoji: '☀️', range: 'noon to 5 PM', test: (h) => h >= 12 && h < 17 },
  { key: 'evening', label: 'Evening', emoji: '🌆', range: '5 PM to 9 PM', test: (h) => h >= 17 && h < 21 },
  { key: 'overnight', label: 'Overnight', emoji: '🌙', range: '9 PM to 5 AM', test: (h) => h >= 21 || h < 5 },
];
const MIN_SAMPLES = 5;
const median = (a: number[]) => { const b = [...a].sort((x, y) => x - y); const m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const fmtH = (h: number) => { const m = Math.round(h * 4) * 15; return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`; };
const quarter = (h: number) => Math.min(8, Math.max(1, Math.round(h * 4) / 4));

export default function Patterns({ t, familyId, feed, setFeed }: any) {
  const [starts, setStarts] = useState<number[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const { data } = await supabase.from('feedings').select('started_at').eq('family_id', familyId).gte('started_at', since).order('started_at');
    setStarts((data ?? []).map((x: any) => +new Date(x.started_at)));
  }, [familyId]);
  useEffect(() => { load(); }, [load]);

  const feeds: number[] = [];
  (starts ?? []).forEach((x) => { if (!feeds.length || x - feeds[feeds.length - 1] >= 30 * 60000) feeds.push(x); });
  const gaps: { h: number; at: number }[] = [];
  for (let i = 1; i < feeds.length; i++) {
    const h = (feeds[i] - feeds[i - 1]) / 3600000;
    if (h <= 8) gaps.push({ h, at: feeds[i - 1] });
  }
  const perBlock = BLOCKS.map((b) => {
    const g = gaps.filter((x) => b.test(new Date(x.at).getHours())).map((x) => x.h);
    return { ...b, n: g.length, med: g.length >= MIN_SAMPLES ? median(g) : null };
  });
  const days = starts && starts.length ? Math.max(1, Math.min(14, Math.ceil((Date.now() - starts[0]) / 86400000))) : 0;
  const perDay = days ? Math.round((feeds.length / days) * 10) / 10 : 0;
  const longest = gaps.length ? Math.max(...gaps.map((x) => x.h)) : 0;
  const overall = gaps.length >= MIN_SAMPLES ? median(gaps.map((x) => x.h)) : null;
  const known = perBlock.filter((b) => b.med != null);

  const apply = () => {
    if (!setFeed || !feed) return;
    const blocks: Record<string, number> = { ...(feed.blocks ?? {}) };
    known.forEach((b) => { blocks[b.key] = quarter(b.med as number); });
    const lines = known.map((b) => `${b.label}: every ${quarter(b.med as number)}h`).join('\n');
    Alert.alert('Use these for your reminder?', `${lines}\n\nThe feeding reminder will use the interval for the time of day each feed started. You can change any of them in Settings, and turn this off there.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Use these', onPress: () => { tap(); setFeed({ ...feed, smart: true, blocks }); } },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <Text style={[s.h1, { color: t.text }]}>Feeding patterns</Text>
      <Text style={{ color: t.sub, marginBottom: 12, lineHeight: 20 }}>What your own logs show about timing, from the last 14 days. This describes what has happened. It is not a target and nothing here says how much to feed.</Text>

      {starts == null ? null : feeds.length < MIN_SAMPLES + 1 ? (
        <Empty t={t} emoji="🌱" title="Still learning" body={`Log a few more feeds and patterns will appear here. Right now there are ${feeds.length} in the last 14 days.`} />
      ) : (
        <View>
          <Card t={t} style={{ borderLeftWidth: 6, borderLeftColor: t.accent }}>
            <Text style={{ color: t.sub, fontSize: 12 }}>Overall</Text>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 22, marginTop: 2 }}>{overall ? `Usually about every ${fmtH(overall)}` : 'Not enough gaps yet'}</Text>
            <Text style={{ color: t.sub, marginTop: 6 }}>About {perDay} feeds per day · longest stretch {fmtH(longest)} · {gaps.length} gaps counted</Text>
          </Card>

          <Text style={[s.h2, { color: t.text }]}>By time of day</Text>
          {perBlock.map((b) => (
            <Card key={b.key} t={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 30, marginRight: 12 }}>{b.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>{b.label} <Text style={{ color: t.sub, fontFamily: F.semi, fontSize: 12 }}>{b.range}</Text></Text>
                <Text style={{ color: b.med ? t.text : t.sub, marginTop: 2 }}>{b.med ? `About every ${fmtH(b.med)}` : `Still learning (${b.n} of ${MIN_SAMPLES} gaps)`}</Text>
                {feed?.smart && feed?.blocks?.[b.key] ? <Text style={{ color: t.accent, fontSize: 12, marginTop: 2 }}>Your reminder uses {feed.blocks[b.key]}h</Text> : null}
              </View>
            </Card>
          ))}

          {known.length >= 2 ? (
            <Card t={t} style={{ backgroundColor: t.accent + '1F' }}>
              <Text style={{ color: t.accent, fontFamily: F.heavy, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' }}>Idea for your reminder</Text>
              <Text style={{ color: t.text, lineHeight: 21, marginTop: 6, marginBottom: 10 }}>{known.map((b) => `${b.label.toLowerCase()} about ${fmtH(b.med as number)}`).join(', ')}. You can have the feeding reminder follow these by time of day.</Text>
              {setFeed ? <Btn t={t} label="Use these for my reminder" onPress={apply} /> : <Text style={{ color: t.sub }}>Update the app to turn this on.</Text>}
            </Card>
          ) : null}
        </View>
      )}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>Feeds within 30 minutes of each other count as one. Gaps longer than 8 hours are ignored. Babies change fast, so patterns shift as they grow. Talk to your pediatrician about feeding frequency.</Text>
    </ScrollView>
  );
}
