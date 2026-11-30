import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { F, tap } from '../lib/ui';
import { logTime } from '../lib/timeLog';

const STEPS: [string, number][] = [['-1h', -60], ['-5m', -5], ['-1m', -1], ['+1m', 1], ['+5m', 5], ['+1h', 60]];

export default function TimeStepper({ t, value, onChange }: any) {
  const v: Date = value instanceof Date && !isNaN(+value) ? value : new Date();
  const move = (m: number) => {
    tap();
    logTime('step ' + m + 'min');
    onChange((p: Date) => {
      const n = new Date(+p + m * 60000);
      n.setSeconds(0, 0);
      return +n > Date.now() ? p : n;
    });
  };
  const pm = v.getHours() >= 12;
  const btn = { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14, marginLeft: 6, marginTop: 6, backgroundColor: t.line };
  return (
    <View style={{ flex: 1, alignItems: 'flex-end' }}>
      <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 28 }}>{v.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {STEPS.map(([l, m]) => (
          <Pressable key={l} onPress={() => move(m)} style={btn}><Text style={{ color: t.text, fontFamily: F.bold }}>{l}</Text></Pressable>
        ))}
        <Pressable onPress={() => move(pm ? -720 : 720)} style={[btn, { backgroundColor: t.accent }]}><Text style={{ color: '#fff', fontFamily: F.bold }}>{pm ? 'PM > AM' : 'AM > PM'}</Text></Pressable>
      </View>
    </View>
  );
}
