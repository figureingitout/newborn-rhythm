import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Card, F, s } from '../lib/ui';
import { AGE_NOTES, AGE_NOTE_FOOTER, FEED_MILESTONES, ageInDays } from '../lib/milestones';

export default function Milestones({ t, familyId, baby, active = true }: any) {
  const [feeds, setFeeds] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let on = true;
    supabase.from('feedings').select('id', { count: 'exact', head: true }).eq('family_id', familyId).eq('baby_id', baby.id).then(({ count, error }: any) => { if (on && !error) setFeeds(count ?? 0); });
    return () => { on = false; };
  }, [familyId, baby.id, active]);

  const birth = baby && baby.birth_date ? String(baby.birth_date).slice(0, 10) + 'T12:00:00' : null;
  const days = birth ? ageInDays(birth) : 0;
  const dateFor = (d: number) => (birth ? new Date(+new Date(birth) + d * 86400000).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const total = feeds ?? 0;
  const next = FEED_MILESTONES.find((m) => m > total) ?? null;

  return (
    <ScrollView scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
      <Text style={[s.h1, { color: t.text }]}>Milestones</Text>

      <Card t={t}>
        <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 18 }}>{(baby && baby.name) || 'Baby'} is {days} {days === 1 ? 'day' : 'days'} old</Text>
        <Text style={{ color: t.sub, marginTop: 4 }}>Here is what many babies do at each stage.</Text>
      </Card>

      {AGE_NOTES.map((n) => {
        const reached = days >= n.fromDay;
        return (
          <Card key={n.title} t={t} style={{ opacity: reached ? 1 : 0.55 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 17 }}>{(reached ? '\u2705 ' : '\u23F3 ') + n.title}</Text>
              <Text style={{ color: t.sub, fontSize: 12 }}>{(reached ? '' : 'Coming ') + dateFor(n.fromDay)}</Text>
            </View>
            {reached ? <Text style={{ color: t.text, marginTop: 6, lineHeight: 20 }}>{n.body}</Text> : null}
          </Card>
        );
      })}

      <Card t={t}>
        <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 18 }}>Feeds logged</Text>
        <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 30, marginTop: 4 }}>{feeds == null ? '...' : total}</Text>
        <Text style={{ color: t.sub, marginTop: 2 }}>{next ? 'Next milestone: ' + next + ' feeds (' + (next - total) + ' to go)' : 'Every feed milestone reached. Amazing.'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
          {FEED_MILESTONES.map((m) => {
            const hit = total >= m;
            return (
              <View key={m} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, marginRight: 8, marginBottom: 8, backgroundColor: hit ? t.accent : t.line }}>
                <Text style={{ color: hit ? '#fff' : t.sub, fontFamily: F.bold }}>{(hit ? '\u2713 ' : '') + m}</Text>
              </View>
            );
          })}
        </View>
      </Card>

      <Text style={{ color: t.sub, fontSize: 12, marginTop: 4, lineHeight: 17 }}>{AGE_NOTE_FOOTER}</Text>
    </ScrollView>
  );
}
