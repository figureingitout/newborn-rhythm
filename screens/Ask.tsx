import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { supabase } from '../lib/supabase';
import { Btn, Card, Chip, Empty, F, Input, KB, s } from '../lib/ui';

const ASKS = ['How often should a newborn eat?', 'How many wet diapers are normal?', 'How much should a newborn sleep?'];
const FEEDS = ['nurseL', 'nurseR', 'bottle'];
const mins = (a: string, b: string | null) => Math.max(0, Math.round(((b ? +new Date(b) : Date.now()) - +new Date(a)) / 60000));

export default function Ask({ t, entries, baby, familyId, reload }: any) {
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [busy, setBusy] = useState(false);
  const [tips, setTips] = useState<any[]>([]);
  const [all, setAll] = useState(false);
  const [acts, setActs] = useState<any[]>([]);
  useEffect(() => { supabase.from('tips').select('*').order('id').then(({ data }) => setTips(data ?? [])); }, []);

  const doy = Math.floor((Date.now() - +new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const today = tips.length ? tips[doy % tips.length] : null;

  const send = async () => {
    if (!q.trim()) return;
    setBusy(true); setA(''); setActs([]);
    const since = Date.now() - 86400000;
    const l = entries.filter((e: any) => +new Date(e.at) >= since);
    const lastFeed = entries.find((e: any) => FEEDS.includes(e.kind));
    const sleepMin = Math.round(l.filter((e: any) => e.kind === 'sleep').reduce((x: number, e: any) => x + mins(e.at, e.end), 0));
    const age = baby?.birth_date ? `${Math.max(0, Math.floor((Date.now() - +new Date(baby.birth_date)) / 86400000))} days old. ` : '';
    const summary = `${age}Last 24h: ${l.filter((e: any) => FEEDS.includes(e.kind)).length} feedings, ${l.filter((e: any) => e.kind === 'pee').length} wet diapers, ${l.filter((e: any) => e.kind === 'poop').length} dirty diapers, about ${sleepMin} minutes of sleep logged.${lastFeed ? ` Last feeding ${mins(lastFeed.at, null)} minutes ago.` : ''}`;
    let userKey: string | null = null, userProvider: string | null = null;
    try { userKey = await SecureStore.getItemAsync('ai_key'); userProvider = await SecureStore.getItemAsync('ai_provider'); } catch {}
    const { data, error } = await supabase.functions.invoke('ask-ai', { body: { question: q, actions: true, nowLocal: new Date().toString(), logSummary: summary, userKey: userKey || undefined, userProvider: userProvider || undefined } });
    let msg = data?.answer ?? data?.error ?? 'No answer.';
    if (error) { msg = 'The assistant is not available right now.'; try { const j = await (error as any).context.json(); if (j?.error) msg = j.error; } catch {} }
    setBusy(false); setA(msg); setActs(Array.isArray(data?.actions) ? data.actions : []);
  };

  const ML = 29.5735;
  const label = (x: any) => {
    const when = x.minutes_ago > 0 ? `${x.minutes_ago} min ago` : 'now';
    if (x.type === 'bottle') return `Bottle${x.amount_ml ? ` ${x.amount_ml} ml` : ''}${x.feed_type ? ` (${String(x.feed_type).replace('_', ' ')})` : ''}, ${when}`;
    return `${x.type === 'pee' ? 'Pee' : 'Poop'} diaper, ${when}`;
  };
  const confirmActs = async () => {
    if (!familyId || !baby) { Alert.alert('Cannot log', 'Open Ask from the Today screen.'); return; }
    for (const x of acts) {
      const at = new Date(Date.now() - (x.minutes_ago || 0) * 60000).toISOString();
      const base = { family_id: familyId, baby_id: baby.id };
      const notes = x.notes ? String(x.notes).slice(0, 200) : null;
      const r = x.type === 'bottle'
        ? await supabase.from('feedings').insert({ ...base, kind: 'bottle', amount_oz: x.amount_ml ? Math.round((x.amount_ml / ML) * 10000) / 10000 : null, started_at: at, notes, feed_type: x.feed_type ?? null })
        : await supabase.from('diapers').insert({ ...base, kind: x.type, logged_at: at, notes });
      if (r.error) { Alert.alert('Could not log', r.error.message); return; }
    }
    setActs([]); setA('Logged. You can see it on the Today screen.');
    if (reload) reload();
  };

  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
      <Text style={[s.h1, { color: t.text, marginRight: 52 }]}>Ask</Text>


      <Text style={[s.h2, { color: t.text }]}>Ask a question</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{ASKS.map((x) => <Chip key={x} t={t} label={x} on={false} onPress={() => setQ(x)} />)}</View>
      <Input t={t} style={{ height: 90 }} multiline placeholder="Ask about feeding, sleep, diapers..." value={q} onChangeText={setQ} />
      <Btn t={t} label={busy ? 'Thinking...' : 'Ask'} onPress={send} />
      {a ? <Card t={t} style={{ marginTop: 12 }}><Text style={{ color: t.text, lineHeight: 22 }}>{a}</Text></Card> : null}

      {acts.length ? (
        <Card t={t} style={{ marginTop: 12, borderLeftWidth: 6, borderLeftColor: t.accent }}>
          <Text style={{ color: t.text, fontFamily: F.bold, marginBottom: 8 }}>Log this?</Text>
          {acts.map((x, i) => <Text key={i} style={{ color: t.text, marginBottom: 4 }}>{'\u2022 '}{label(x)}</Text>)}
          <View style={{ height: 8 }} />
          <Btn t={t} label="Confirm and log" onPress={confirmActs} />
          <View style={{ height: 8 }} />
          <Btn t={t} soft label="Cancel" onPress={() => setActs([])} />
        </Card>
      ) : null}

      <View style={{ marginTop: 16 }}>
        <Btn t={t} soft label={all ? 'Hide all tips' : `Browse all tips (${tips.length})`} onPress={() => setAll(!all)} />
      </View>
      {all && tips.map((item) => (
        <Card key={item.id} t={t} style={{ borderLeftWidth: 5, borderLeftColor: t.accent, marginTop: 10 }}>
          <Text style={[s.h2, { color: t.text, marginTop: 0 }]}>{item.title}</Text>
          <Text style={{ color: t.text, marginVertical: 6, lineHeight: 21 }}>{item.summary}</Text>
          <Pressable onPress={() => Linking.openURL(item.source_url)}><Text style={{ color: t.accent, fontFamily: F.bold }}>Source: {item.source_name} ›</Text></Pressable>
        </Card>
      ))}
      {tips.length === 0 && <Empty t={t} emoji="💡" title="No tips loaded" body="Check your connection and reopen this tab." />}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>General information only, not medical advice. AI can be wrong and is not a doctor. For fever in a baby under 3 months, trouble breathing, or any emergency, call your pediatrician or 911.</Text>
    </ScrollView>
  );
}
