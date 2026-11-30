import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Report from './Report';
import Inventory from './Inventory';
import { F, tap } from '../lib/ui';
const TABS: [string, string, string][] = [['rep', 'Reports', 'bar-chart'], ['sup', 'Supplies', 'cube']];
export default function ReportsTab({ t, familyId }: any) {
  const [v, setV] = useState('rep');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {v === 'rep' ? <Report t={t} familyId={familyId} /> : <Inventory t={t} familyId={familyId} />}
      </View>
      <View style={{ flexDirection: 'row', marginLeft: 16, marginRight: 70, marginBottom: 8, padding: 4, borderRadius: 20, backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}>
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
