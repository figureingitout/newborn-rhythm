import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Visits from './Visits';
import Inventory from './Inventory';
import Patterns from './Patterns';
import Report from './Report';
import { Card, F, s, tap } from '../lib/ui';

const ROWS: [string, string, string, string][] = [
  ['Report', '📊', 'Reports', 'Day, week and month at a glance'],
  ['Patterns', '🕰️', 'Feeding patterns', 'Timing learned from your own logs'],
  ['Visits', '🩺', 'Doctor visits', 'Weight, length, vaccines and notes'],
  ['Inventory', '📦', 'Supplies', 'Diapers, formula, barcode scan and shopping list'],
  ['Settings', '⚙️', 'Settings', 'Photo, theme, units, reminders and family'],
];

export default function More({ t, familyId, baby, renderSettings, sync, feed, setFeed }: any) {
  const [sub, setSub] = useState<string | null>(null);
  if (sub) {
    return (
      <View style={{ flex: 1 }}>
        <Pressable onPress={() => { tap(); setSub(null); }} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, paddingBottom: 0 }}>
          <Ionicons name="chevron-back" size={22} color={t.accent} />
          <Text style={{ color: t.accent, fontFamily: F.bold, fontSize: 16 }}>More</Text>
        </Pressable>
        {sub === 'Report' && <Report t={t} familyId={familyId} />}
        {sub === 'Patterns' && <Patterns t={t} familyId={familyId} feed={feed} setFeed={setFeed} />}
        {sub === 'Visits' && <Visits t={t} familyId={familyId} babyId={baby.id} sync={sync} />}
        {sub === 'Inventory' && <Inventory t={t} familyId={familyId} />}
        {sub === 'Settings' && renderSettings()}
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140 }}>
      <Text style={[s.h1, { color: t.text }]}>More</Text>
      {ROWS.map(([k, e, title, body]) => (
        <Pressable key={k} onPress={() => { tap(); setSub(k); }}>
          <Card t={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ fontSize: 30, marginRight: 14 }}>{e}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 17 }}>{title}</Text>
              <Text style={{ color: t.sub, marginTop: 2 }}>{body}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={t.sub} />
          </Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}
