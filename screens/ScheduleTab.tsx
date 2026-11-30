import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Schedule from './Schedule';
import Visits from './Visits';
import Patterns from './Patterns';
import { F, tap } from '../lib/ui';
const TABS: [string, string, string][] = [['cal', 'Calendar', 'calendar'], ['pat', 'Feeding patterns', 'time'], ['doc', 'Doctor visits', 'medkit']];
export default function ScheduleTab(p: any) {
  const [v, setV] = useState('cal');
  const t = p.t;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {v === 'cal' ? <Schedule {...p} /> : v === 'pat' ? <Patterns t={p.t} familyId={p.familyId} feed={p.feed} setFeed={p.setFeed} /> : <Visits t={p.t} familyId={p.familyId} babyId={p.babyId} sync={p.sync} />}
      </View>
      <View style={{ flexDirection: 'row', marginLeft: 16, marginRight: 70, marginBottom: 8, padding: 4, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
        {TABS.map(([k, label, icon]) => {
          const on = v === k;
          return (
            <Pressable key={k} onPress={() => { tap(); setV(k); }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 2, borderRadius: 16, backgroundColor: on ? t.accent : 'transparent' }}>
              <Ionicons name={icon as any} size={20} color={on ? '#fff' : t.text} />
              <Text numberOfLines={2} style={{ color: on ? '#fff' : t.text, fontFamily: F.heavy, fontSize: 12, textAlign: 'center', marginTop: 2 }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
