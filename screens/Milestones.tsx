import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '../lib/supabase';
import { Card, F, s, tap } from '../lib/ui';
import { Confetti } from '../lib/confetti';
import { firstName } from '../lib/kids';
import { AGE_NOTES, AGE_NOTE_FOOTER, FEED_MILESTONES, ageInDays, daysToGo, feedBadge, stageProgress } from '../lib/milestones';

const HERO_MARK: Record<string, string> = { girl: '🌸', boy: '🚀' };
const GOLD = '#FFE7A8';

const count = (table: string, familyId: string, babyId: string) =>
  supabase.from(table).select('id', { count: 'exact', head: true }).eq('family_id', familyId).eq('baby_id', babyId)
    .then(({ count: n, error }: any) => (error ? null : n ?? 0));

export default function Milestones({ t, familyId, baby, active = true }: any) {
  const [feeds, setFeeds] = useState<number | null>(null);
  const [diapers, setDiapers] = useState<number | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [party, setParty] = useState(false);
  useEffect(() => {
    if (!active) return;
    let on = true;
    count('feedings', familyId, baby.id).then((n) => { if (on && n != null) setFeeds(n); });
    count('diapers', familyId, baby.id).then((n) => { if (on && n != null) setDiapers(n); });
    return () => { on = false; };
  }, [familyId, baby.id, active]);

  const name = firstName(baby);
  const birth = baby && baby.birth_date ? String(baby.birth_date).slice(0, 10) + 'T12:00:00' : null;
  const days = birth ? ageInDays(birth) : 0;
  const dateFor = (d: number) => (birth ? new Date(+new Date(birth) + d * 86400000).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '');
  const total = feeds ?? 0;
  const next = FEED_MILESTONES.find((m) => m > total) ?? null;
  const prev = [...FEED_MILESTONES].reverse().find((m) => m <= total) ?? 0;
  const earned = FEED_MILESTONES.filter((m) => total >= m);
  const stage = stageProgress(days);
  const pace = next ? daysToGo(total, days, next) : null;
  const cheer = () => { tap(); setParty(true); };
  const wins = [`${stage.reached} ${stage.reached === 1 ? 'stage' : 'stages'} reached`, feeds != null ? `${feeds} feeds` : null, diapers != null ? `${diapers} diapers` : null].filter(Boolean).join(' · ');

  return (
    <View style={{ flex: 1 }}>
      <ScrollView scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
        <Text style={[s.h1, { color: t.text }]}>Milestones</Text>

        <Pressable onPress={cheer}>
          <LinearGradient colors={[t.accent, t.accent + 'B0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 16, marginBottom: 14, overflow: 'hidden' }}>
            <Text style={{ position: 'absolute', right: -6, top: -10, fontSize: 72, opacity: 0.25 }}>{HERO_MARK[t.mode] ?? '🎉'}</Text>
            <Text style={{ color: '#fff', fontFamily: F.heavy, fontSize: 12, letterSpacing: 0.8, opacity: 0.9 }}>YOU'VE GOT THIS</Text>
            <Text style={{ color: '#fff', fontFamily: F.heavy, fontSize: 22, marginTop: 2 }}>{days} {days === 1 ? 'day' : 'days'} with {name}</Text>
            <Text style={{ color: '#fff', fontFamily: F.semi, fontSize: 14, marginTop: 4 }}>{wins}</Text>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: '#ffffff55', marginTop: 12 }}>
              <View style={{ width: `${Math.round(stage.frac * 100)}%`, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />
            </View>
            <Text style={{ color: '#fff', fontFamily: F.semi, fontSize: 12, marginTop: 6 }}>
              {stage.next ? `${stage.left} ${stage.left === 1 ? 'day' : 'days'} to the ${stage.next.title} stage` : 'Every stage reached. What a year!'}
            </Text>
          </LinearGradient>
        </Pressable>

        <View>
          <View style={{ position: 'absolute', left: 22, top: 10, bottom: 10, borderLeftWidth: 3, borderColor: t.accent + '40' }} />
          {AGE_NOTES.map((n, i) => {
            const reached = days >= n.fromDay;
            const now = i === stage.reached - 1;
            const shown = now || open === n.title;
            return (
              <View key={n.title} style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10, opacity: reached ? 1 : 0.55 }}>
                <Pressable onPress={reached ? cheer : undefined} style={{ width: 46, height: 46, borderRadius: 23, marginRight: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: now ? t.accent : reached ? GOLD : t.line, borderWidth: now ? 5 : 0, borderColor: t.accent + '33' }}>
                  <Text style={{ fontSize: now ? 18 : 22 }}>{now ? '🌟' : reached ? '🏅' : '🔒'}</Text>
                </Pressable>
                <Pressable disabled={!reached || now} onPress={() => { tap(); setOpen(open === n.title ? null : n.title); }} style={[s.card, { flex: 1, marginBottom: 0, backgroundColor: t.card }, now ? { borderWidth: 2, borderColor: t.accent } : null]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16, flex: 1 }}>{n.title} · {n.nick}</Text>
                    {now ? (
                      <View style={{ backgroundColor: t.accent + '22', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 6 }}><Text style={{ color: t.accent, fontFamily: F.heavy, fontSize: 12 }}>NOW</Text></View>
                    ) : (
                      <Text style={{ color: t.sub, fontSize: 12, marginLeft: 6 }}>{reached ? dateFor(n.fromDay) : birth ? `in ${n.fromDay - days} days` : ''}</Text>
                    )}
                  </View>
                  {shown ? <Text style={{ color: t.text, marginTop: 6, lineHeight: 20 }}>{n.body}</Text> : reached ? <Text style={{ color: t.sub, fontSize: 12, marginTop: 3 }}>Tap to read again</Text> : null}
                </Pressable>
              </View>
            );
          })}
        </View>

        <Card t={t} style={{ marginTop: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 17 }}>Feeding badges</Text>
            <Text style={{ color: t.sub, fontSize: 12 }}>{earned.length} of {FEED_MILESTONES.length}</Text>
          </View>
          {earned.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
              {earned.map((m) => (
                <Pressable key={m} onPress={cheer} style={{ width: '25%', alignItems: 'center', marginBottom: 10 }}>
                  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}><Text style={{ fontSize: 24 }}>{feedBadge(m)}</Text></View>
                  <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12 }}>{m}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={{ color: t.sub, marginTop: 6 }}>Log feeds to earn your first badge.</Text>
          )}
          {next ? (
            <>
              <Text style={{ color: t.text, fontFamily: F.bold, marginTop: 6 }}>Next: {next} feeds {feedBadge(next)}</Text>
              <View style={{ height: 10, borderRadius: 5, backgroundColor: t.line, marginTop: 8, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(((total - prev) / (next - prev)) * 100)}%`, height: 10, borderRadius: 5, backgroundColor: t.accent }} />
              </View>
              <Text style={{ color: t.sub, fontSize: 12, marginTop: 4 }}>{feeds == null ? '...' : `${next - total} to go.${pace ? ` About ${pace} ${pace === 1 ? 'day' : 'days'} at this pace.` : ''}`}</Text>
            </>
          ) : (
            <Text style={{ color: t.text, fontFamily: F.bold, marginTop: 6 }}>Every feeding badge earned. Amazing.</Text>
          )}
        </Card>

        <Text style={{ color: t.sub, fontSize: 12, marginTop: 4, lineHeight: 17 }}>{AGE_NOTE_FOOTER}</Text>
      </ScrollView>
      {party ? <Confetti mode={t.mode} onDone={() => setParty(false)} /> : null}
    </View>
  );
}
