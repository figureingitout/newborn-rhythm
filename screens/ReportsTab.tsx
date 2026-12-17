import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Report from './Report';
import Inventory from './Inventory';
import { F, tap } from '../lib/ui';
import { Keep } from '../lib/keep';
import { view } from '../lib/analytics';
const TABS: [string, string, string][] = [['rep', 'Reports', 'bar-chart'], ['sup', 'Supplies', 'cube']];
export default function ReportsTab({ t, familyId, babyId, active = true }: any) {
  const [v, setV] = useState('rep');
  useEffect(() => { if (active) view(v === 'rep' ? 'Reports' : 'Reports/Supplies'); }, [active, v]);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <Keep active={v === 'rep'}><Report t={t} familyId={familyId} babyId={babyId} active={active && v === 'rep'} /></Keep>
        <Keep active={v === 'sup'}><Inventory t={t} familyId={familyId} active={active && v === 'sup'} /></Keep>
      </View>
      <View style={{ flexDirection: 'row', marginLeft: 16, marginRight: 16, marginBottom: 8, padding: 4, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
        {TABS.map(([k, label, icon]) => {
          const on = v === k;
          return (
            <Pressable key={k} onPress={() => { tap(); setV(k); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 16, backgroundColor: on ? t.accent : 'transparent' }}>
              <Ionicons name={icon as any} size={20} color={on ? '#fff' : t.text} style={{ marginRight: 8 }} />
              <Text style={{ color: on ? '#fff' : t.text, fontFamily: F.heavy, fontSize: 17 }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
