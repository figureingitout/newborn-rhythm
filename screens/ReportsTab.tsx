import React, { useState } from 'react';
import { View } from 'react-native';
import Report from './Report';
import Inventory from './Inventory';
import { Chip } from '../lib/ui';

export default function ReportsTab({ t, familyId }: any) {
  const [v, setV] = useState('rep');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12 }}>
        <Chip t={t} label="Reports" on={v === 'rep'} onPress={() => setV('rep')} />
        <Chip t={t} label="Supplies" on={v === 'sup'} onPress={() => setV('sup')} />
      </View>
      {v === 'rep' ? <Report t={t} familyId={familyId} /> : <Inventory t={t} familyId={familyId} />}
    </View>
  );
}
