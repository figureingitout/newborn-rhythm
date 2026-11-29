import React, { useState } from 'react';
import { View } from 'react-native';
import Schedule from './Schedule';
import Visits from './Visits';
import { Chip } from '../lib/ui';

export default function ScheduleTab(p: any) {
  const [v, setV] = useState('cal');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12 }}>
        <Chip t={p.t} label="Calendar" on={v === 'cal'} onPress={() => setV('cal')} />
        <Chip t={p.t} label="Doctor visits" on={v === 'doc'} onPress={() => setV('doc')} />
      </View>
      {v === 'cal' ? <Schedule {...p} /> : <Visits t={p.t} familyId={p.familyId} babyId={p.babyId} sync={p.sync} />}
    </View>
  );
}
