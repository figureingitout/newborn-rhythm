import React, { useEffect, useState } from 'react';
import { Linking, Pressable, Text } from 'react-native';
import { supabase } from '../lib/supabase';
import { Card, F } from '../lib/ui';

export default function TipCard({ t }: any) {
  const [tips, setTips] = useState<any[]>([]);
  useEffect(() => { supabase.from('tips').select('*').order('id').then(({ data }) => setTips(data ?? [])); }, []);
  const doy = Math.floor((Date.now() - +new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const today = tips.length ? tips[doy % tips.length] : null;
  if (!today) return null;
  return (
    <Card t={t} style={{ backgroundColor: t.accent + '1F', borderLeftWidth: 6, borderLeftColor: t.accent }}>
      <Text style={{ color: t.accent, fontFamily: F.heavy, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' }}>💡 Today's tip</Text>
      <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 18, marginTop: 6 }}>{today.title}</Text>
      <Text style={{ color: t.text, lineHeight: 21, marginTop: 6 }}>{today.summary}</Text>
      <Pressable onPress={() => Linking.openURL(today.source_url)}><Text style={{ color: t.accent, fontFamily: F.bold, marginTop: 8 }}>Source: {today.source_name} ›</Text></Pressable>
    </Card>
  );
}
