import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { Btn, Card, F, KB, Sec, tap } from '../lib/ui';
import * as usage from '../lib/analytics';
import { useTick } from '../lib/keep';
import { apply, fmtHours, learn, nextFeeds, normalize, suggest, summary, week, type Kept } from '../lib/feedingIntervals';
import { Group, HowOften, Toggle } from './Settings';

const NAMES: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', overnight: 'Overnight' };
const KEEP = 'pattern_keep';
// "3:10 PM" as two lines. Phones on a 24 hour clock have no second part.
const parts = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).split(/[\s\u202f]+/);

// A week of feeds, one row per day from noon to noon, with the overnight hours shaded.
function Dots({ t, starts }: any) {
  const rows = week(starts);
  const LEFT = 38;
  return (
    <View accessible accessibilityLabel={`Feeds in the last 7 days: ${rows.reduce((n, r) => n + r.dots.length, 0)}`} style={{ marginTop: 12 }}>
      <View>
        <View style={{ position: 'absolute', left: LEFT, right: 6, top: 0, bottom: 0 }}>
          <View style={{ position: 'absolute', left: '37.5%', width: '33.33%', top: 0, bottom: 0, borderRadius: 8, backgroundColor: t.dark ? '#ffffff12' : '#F1ECF8' }} />
          {[0, 25, 50, 75, 100].map((p) => <View key={p} style={{ position: 'absolute', left: `${p}%`, top: 0, bottom: 0, width: 1, backgroundColor: t.line }} />)}
        </View>
        {rows.map((r) => (
          <View key={r.from} style={{ height: 22, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ width: LEFT, color: t.sub, fontSize: 12 }}>{new Date(r.from).toLocaleDateString([], { weekday: 'short' })}</Text>
            <View style={{ flex: 1, marginRight: 6, height: 22 }}>
              {r.dots.map((x) => <View key={x} style={{ position: 'absolute', left: `${x * 100}%`, top: 5, marginLeft: -6, width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: t.card, backgroundColor: t.accent }} />)}
            </View>
          </View>
        ))}
      </View>
      <View style={{ height: 18, marginLeft: LEFT, marginRight: 6, marginTop: 4 }}>
        {([[0, 'noon'], [25, '6 PM'], [50, 'midnight'], [75, '6 AM'], [100, 'noon']] as [number, string][]).map(([p, l]) => (
          <Text key={p} style={{ position: 'absolute', left: `${p}%`, width: 60, marginLeft: p === 100 ? -54 : -30, textAlign: p === 100 ? 'right' : 'center', color: t.sub, fontSize: 11 }}>{l}</Text>
        ))}
      </View>
    </View>
  );
}

function NextFeeds({ t, feed, lastFeed }: any) {
  const list = nextFeeds(feed, lastFeed);
  if (!feed.on) return null;
  return (
    <View style={{ marginTop: 6 }}>
      <Sec t={t}>Next feeds at this pace</Sec>
      <Card t={t}>
        {list.length ? (
          <View style={{ flexDirection: 'row' }}>
            {list.map((x) => {
              const [time, half] = parts(x.at);
              return (
                <View key={x.at} style={{ flex: 1, alignItems: 'center' }}>
                  <Text style={{ fontSize: 17 }}>{x.night ? '🌙' : '🍼'}</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: t.text, fontFamily: F.bold, fontSize: 16, marginTop: 2 }}>{time}</Text>
                  <Text style={{ color: x.due ? '#D9733F' : t.sub, fontFamily: x.due ? F.bold : undefined, fontSize: 11 }}>{x.due ? 'due' : half ?? ''}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
        <Text style={{ color: t.sub, fontSize: 12.5, marginTop: list.length ? 8 : 0 }}>{list.length ? `Counts from the last feed, ${parts(+new Date(lastFeed)).join(' ')}. Moves when you log one.` : 'Log a feed to see the next times here.'}</Text>
      </Card>
    </View>
  );
}

export default function Patterns({ t, familyId, babyId, name = 'Baby', many, lastFeed, feed, setFeed, active = true }: any) {
  const [got, setGot] = useState<{ babyId: string; times: string[] } | null>(null);
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);
  const [adjust, setAdjust] = useState(false);
  const [kept, setKept] = useState<Record<string, Kept>>({});
  useTick(active, 60000);
  useEffect(() => { AsyncStorage.getItem(KEEP).then((v) => { if (v) setKept(JSON.parse(v)); }).catch(() => {}); }, []);
  // Reads again when the screen opens, when a feed is logged, and when another child is picked.
  useEffect(() => {
    if (!active) return;
    let live = true;
    setError('');
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    supabase.from('feedings').select('started_at').eq('family_id', familyId).eq('baby_id', babyId).gte('started_at', since).lte('started_at', new Date().toISOString()).order('started_at', { ascending: false }).limit(1000)
      .then(({ data, error: e }) => {
        if (!live) return;
        if (e) setError('Could not load the feeds. Check your connection and try again.'); else setGot({ babyId, times: (data ?? []).map((x: any) => x.started_at) });
      });
    return () => { live = false; };
  }, [familyId, babyId, active, lastFeed, again]);

  const ready = got && got.babyId === babyId ? got : null; // never show one child's pattern for another
  const { starts, usual } = useMemo(() => learn(ready?.times ?? []), [ready]);
  const c = normalize(feed);
  const line = summary(usual, name);
  const ideas = feed.on && setFeed ? suggest(usual, c, kept[babyId]) : [];
  const use = () => {
    try { setFeed(apply(feed, usual, ideas.map((x) => x.key))); tap(); usage.track('pattern_use'); } catch (e: any) { Alert.alert('Could not change the reminder', e.message); }
  };
  const keep = () => {
    tap(); usage.track('pattern_keep');
    const next = { ...kept, [babyId]: { ...kept[babyId], ...Object.fromEntries(ideas.map((x) => [x.key, { from: x.from, to: x.to }])) } };
    setKept(next); AsyncStorage.setItem(KEEP, JSON.stringify(next)).catch(() => {});
  };
  const only = ideas.length === 1 ? ideas[0] : null;
  const shared = many ? ' The same reminder times are used for all your children.' : '';

  if (adjust) {
    return (
      <ScrollView key="adjust" {...KB} scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 150 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Feeding patterns" onPress={() => { tap(); setAdjust(false); }} hitSlop={12} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Ionicons name="chevron-back" size={22} color={t.accent} /></Pressable>
          <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 26, flex: 1 }}>Reminder times</Text>
        </View>
        <Group t={t}><Toggle t={t} label="Remind me to feed" value={feed.on} onChange={(v: boolean) => setFeed({ ...feed, on: v })} /></Group>
        <HowOften t={t} feed={feed} setFeed={setFeed} usual={usual} name={name} />
        <NextFeeds t={t} feed={feed} lastFeed={lastFeed} />
        <Text style={{ color: t.sub, fontSize: 12.5, lineHeight: 17, marginHorizontal: 6, marginTop: 4 }}>Changes save right away and only on this phone.{shared}</Text>
      </ScrollView>
    );
  }
  return (
    <ScrollView key="main" scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 150 }}>
      <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 30, marginBottom: 10 }}>Feeding patterns</Text>
      {error && !ready ? (
        <Card t={t}><Text style={{ color: t.text, marginBottom: 12 }}>{error}</Text><Btn t={t} soft label="Try again" onPress={() => setAgain(again + 1)} /></Card>
      ) : !ready ? <Card t={t}><ActivityIndicator color={t.accent} style={{ marginVertical: 40 }} /></Card> : (
        <Card t={t}>
          <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 20, lineHeight: 26 }}>{line ?? `Still learning when ${name} eats`}</Text>
          <Text style={{ color: t.sub, fontSize: 14, lineHeight: 19, marginTop: 3 }}>{line ? 'Each dot is a feed. Shaded is overnight. Based on 14 days, showing the last 7.' : 'Keep logging feeds and the pattern shows up here, usually after a few days.'}</Text>
          {starts.length ? <Dots t={t} starts={starts} /> : null}
        </Card>
      )}

      {ideas.length ? (
        <Card t={t} style={{ backgroundColor: t.accent + (t.dark ? '33' : '1F'), borderWidth: 1.5, borderColor: t.accent + '66' }}>
          <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 17 }}>{only ? `${NAMES[only.key]} has been running ${only.to > only.from ? 'longer' : 'shorter'}` : `${name}'s feeds don't match the reminder`}</Text>
          {only ? <Text style={{ color: t.text, opacity: 0.75, fontSize: 14, lineHeight: 19, marginTop: 3 }}>Reminder is every {fmtHours(only.from)}. {name} usually goes about{'\u00a0'}{fmtHours(only.to)}.</Text>
            : ideas.map((x) => <Text key={x.key} style={{ color: t.text, opacity: 0.75, fontSize: 14, marginTop: 4 }}>{NAMES[x.key]}: reminder {fmtHours(x.from)}, usually {fmtHours(x.to)}</Text>)}
          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            <View style={{ flex: 3, marginRight: 8 }}><Btn t={t} label={only ? `Use ${fmtHours(only.to)}` : 'Use these times'} onPress={use} /></View>
            <Pressable accessibilityRole="button" onPress={keep} style={({ pressed }) => ({ flex: 2, padding: 14, borderRadius: 16, alignItems: 'center', backgroundColor: t.card, opacity: pressed ? 0.7 : 1 })}><Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>{only ? `Keep ${fmtHours(only.from)}` : 'Keep mine'}</Text></Pressable>
          </View>
          {many ? <Text style={{ color: t.sub, fontSize: 12, marginTop: 8 }}>This changes the reminder for all your children.</Text> : null}
        </Card>
      ) : null}

      <NextFeeds t={t} feed={feed} lastFeed={lastFeed} />
      {setFeed ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Adjust reminder times" onPress={() => { tap(); usage.tapped('Adjust reminder times'); setAdjust(true); }}>
          <Card t={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>Reminder times</Text>
              <Text style={{ color: t.sub, fontSize: 14, marginTop: 1 }}>{!feed.on ? 'Off' : c.smart ? 'By time of day' : `Every ${fmtHours(c.hours)}, all day`}</Text>
            </View>
            <Text style={{ color: t.accent, fontFamily: F.bold, fontSize: 16 }}>Adjust</Text>
            <Ionicons name="chevron-forward" size={18} color={t.accent} />
          </Card>
        </Pressable>
      ) : null}
      <Text style={{ color: t.sub, fontSize: 12, lineHeight: 17, marginHorizontal: 6, marginTop: 2 }}>Timing from your logs, not a target. Feeds that were not logged can throw it off. Go by baby's cues and your pediatrician, not the reminder.</Text>
    </ScrollView>
  );
}
