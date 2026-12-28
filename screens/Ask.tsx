import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { supabase } from '../lib/supabase';
import { notAhead } from '../lib/logDates';
import { Btn, Card, Chip, Empty, F, Input, KB, s, tap } from '../lib/ui';
import { addAsk, Asked, clearAsks, readAsks, removeAsk, Source } from '../lib/askHistory';

const ASKS = ['Where can I buy size 1 diapers?', 'How much has the baby eaten today?', 'Summarize the last week', 'How often should a newborn eat?', 'How many wet diapers are normal?', 'How much should a newborn sleep?'];
const FEEDS = ['nurseL', 'nurseR', 'bottle'];
const SHOW_TIPS = false; // tips are parked. Set to true to bring them back.
const mins = (a: string, b: string | null) => Math.max(0, Math.round(((b ? +new Date(b) : Date.now()) - +new Date(a)) / 60000));

// Trusted pages the answer was based on. An older server sends no list at all, and then nothing is shown.
function Sources({ t, items }: { t: any; items?: Source[] }) {
  if (!items) return null;
  if (!items.length) return <Text style={{ color: t.sub, fontSize: 12, marginTop: 10 }}>No source page for this one. It came from your logs or the AI's general knowledge.</Text>;
  return (
    <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: t.line, paddingTop: 10 }}>
      <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, marginBottom: 4 }}>Where this comes from</Text>
      {items.map((x) => (
        <Pressable key={x.url} accessibilityRole="link" onPress={() => { Linking.openURL(x.url).catch(() => {}); }} style={{ paddingVertical: 6 }}>
          <Text style={{ color: t.accent, fontFamily: F.bold }}>{x.title} ›</Text>
          <Text style={{ color: t.sub, fontSize: 12 }}>{x.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Ask({ t, entries, baby, familyId, reload }: any) {
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [sources, setSources] = useState<Source[] | undefined>();
  const [past, setPast] = useState<Asked[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; readAsks(familyId).then((v) => { if (on) setPast(v); }); return () => { on = false; }; }, [familyId]);
  const [tips, setTips] = useState<any[]>([]);
  const [all, setAll] = useState(false);
  const [acts, setActs] = useState<any[]>([]);
  const [shops, setShops] = useState<any[]>([]);
  useEffect(() => { if (SHOW_TIPS) supabase.from('tips').select('*').order('id').then(({ data }) => setTips(data ?? [])); }, []);

  const doy = Math.floor((Date.now() - +new Date(new Date().getFullYear(), 0, 0)) / 86400000);
  const today = tips.length ? tips[doy % tips.length] : null;

  const send = async () => {
    const asked = q.trim();
    if (!asked || busy) return;
    setBusy(true); setA(''); setSources(undefined); setActs([]); setShops([]);
    const since = Date.now() - 86400000;
    const l = entries.filter((e: any) => +new Date(e.at) >= since);
    const lastFeed = entries.find((e: any) => FEEDS.includes(e.kind) && notAhead(e));
    const sleepMin = Math.round(l.filter((e: any) => e.kind === 'sleep').reduce((x: number, e: any) => x + mins(e.at, e.end), 0));
    const age = baby?.birth_date ? `${Math.max(0, Math.floor((Date.now() - +new Date(baby.birth_date)) / 86400000))} days old. ` : '';
    const summary = await buildSummary(age);
    let userKey: string | null = null, userProvider: string | null = null;
    try { userKey = await SecureStore.getItemAsync('ai_key'); userProvider = await SecureStore.getItemAsync('ai_provider'); } catch {}
    const { data, error } = await supabase.functions.invoke('ask-ai', { body: { question: q, actions: true, shop: true, sources: true, nowLocal: new Date().toString(), logSummary: summary, userKey: userKey || undefined, userProvider: userProvider || undefined } });
    let msg = data?.answer ?? data?.error ?? 'No answer.';
    if (error) { msg = 'The assistant is not available right now.'; try { const j = await (error as any).context.json(); if (j?.error) msg = j.error; } catch {} }
    setBusy(false); setA(msg); const all: any[] = Array.isArray(data?.actions) ? data.actions : []; setActs(all.filter((x: any) => x.type !== "shop")); setShops(all.filter((x: any) => x.type === "shop"));
    const src: Source[] | undefined = !all.length && Array.isArray(data?.sources) ? data.sources.filter((x: any) => typeof x?.url === 'string' && x.url.startsWith('https://')) : undefined;
    setSources(src);
    if (!error && data?.answer && !all.some((x: any) => x.type !== 'shop')) setPast(await addAsk(familyId, { q: asked, a: msg, sources: src }));
  };

  const STORES: [string, string][] = [
    ['Amazon', 'https://www.amazon.com/s?k='],
    ['Walmart', 'https://www.walmart.com/search?q='],
    ['Target', 'https://www.target.com/s?searchTerm='],
  ];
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

  const buildSummary = async (age: string) => {
    try {
      const ML2 = 29.5735;
      const since = new Date(Date.now() - 7 * 86400000).toISOString();
      const nowD = new Date();
      const empty = { data: [] as any[] };
      const [f, d, z] = familyId && baby ? await Promise.all([
        supabase.from('feedings').select('kind,started_at,amount_oz').eq('family_id', familyId).eq('baby_id', baby.id).gte('started_at', since),
        supabase.from('diapers').select('kind,logged_at').eq('family_id', familyId).eq('baby_id', baby.id).gte('logged_at', since),
        supabase.from('sleeps').select('started_at,ended_at').eq('family_id', familyId).eq('baby_id', baby.id).gte('started_at', since),
      ]) : [empty, empty, empty];
      const feeds = ((f as any).data ?? []).map((x: any) => ({ at: +new Date(x.started_at), kind: x.kind, oz: x.amount_oz == null ? 0 : Number(x.amount_oz) }));
      const dia = ((d as any).data ?? []).map((x: any) => ({ at: +new Date(x.logged_at), kind: x.kind }));
      const slp = ((z as any).data ?? []).map((x: any) => ({ a: +new Date(x.started_at), b: x.ended_at ? +new Date(x.ended_at) : Math.min(Date.now(), +new Date(x.started_at) + 18 * 3600000) }));
      const agoTxt = (ms: number) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`; };
      const lastOf = (arr: any[], fn: (x: any) => boolean) => arr.filter((x) => fn(x) && notAhead(x)).sort((p, q) => q.at - p.at)[0];
      const lf = lastOf(feeds, () => true);
      const lp = lastOf(dia, (x) => x.kind === 'pee');
      const lk = lastOf(dia, (x) => x.kind === 'poop');
      const s8 = new Date(); s8.setHours(0, 0, 0, 0);
      const since8Oz = feeds.filter((x: any) => x.kind === 'bottle' && x.at >= +s8).reduce((s: number, x: any) => s + x.oz, 0);
      const days: string[] = [];
      for (let i = 0; i < 7; i++) {
        const day = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() - i);
        const a = +day, b = a + 86400000;
        const inD = (t: number) => t >= a && t < b;
        const fd = feeds.filter((x: any) => inD(x.at));
        const oz = fd.filter((x: any) => x.kind === 'bottle').reduce((s: number, x: any) => s + x.oz, 0);
        const sl = slp.reduce((s: number, x: any) => s + Math.max(0, Math.min(x.b, b) - Math.max(x.a, a)), 0);
        days.push(`${day.toLocaleDateString([], { weekday: 'short' })}${i === 0 ? ' (today so far)' : ''}: ${fd.length} feeds, bottle ${Math.round(oz * ML2)}ml, ${dia.filter((x: any) => inD(x.at) && x.kind === 'pee').length} pee, ${dia.filter((x: any) => inD(x.at) && x.kind === 'poop').length} poop, sleep ${Math.round((sl / 3600000) * 10) / 10}h`);
      }
      const txt = `Use ONLY these numbers for questions about the baby's logs. If something is not here, say you do not have it. ${age}Now: ${nowD.toLocaleString()}. Last feed: ${lf ? agoTxt(lf.at) : 'none'}. Last pee: ${lp ? agoTxt(lp.at) : 'none'}. Last poop: ${lk ? agoTxt(lk.at) : 'none'}. Since midnight: bottle ${Math.round(since8Oz * ML2)}ml (${Math.round(since8Oz * 10) / 10}oz). Calendar days, newest first: ${days.join('; ')}.`;
      return txt.slice(0, 1450);
    } catch (_e) {
      return `${age}Log summary unavailable.`;
    }
  };

  return (
    <ScrollView {...KB} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
      <Text style={[s.h1, { color: t.text, marginRight: 52 }]}>Ask</Text>


      <Text style={[s.h2, { color: t.text }]}>Ask a question</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{ASKS.map((x) => <Chip key={x} t={t} label={x} on={false} onPress={() => setQ(x)} />)}</View>
      <Input t={t} style={{ height: 90 }} multiline placeholder="Ask about feeding, sleep, diapers..." value={q} onChangeText={setQ} />
      <Btn t={t} label={busy ? 'Thinking...' : 'Ask'} onPress={send} />
      {a ? <Card t={t} style={{ marginTop: 12 }}><Text style={{ color: t.text, lineHeight: 22 }}>{a}</Text><Sources t={t} items={sources} /></Card> : null}

      {shops.map((x, i) => (
        <Card key={'shop' + i} t={t} style={{ marginTop: 12, borderLeftWidth: 6, borderLeftColor: t.accent }}>
          <Text style={{ color: t.text, fontFamily: F.bold, marginBottom: 8 }}>{'Shop: ' + x.query}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {STORES.map(([name, base]) => <Chip key={name} t={t} label={name} on={false} onPress={() => Linking.openURL(base + encodeURIComponent(x.query))} />)}
          </View>
          <Text style={{ color: t.sub, fontSize: 12 }}>These open a search on the store website. Check size, count and price before you buy.</Text>
        </Card>
      ))}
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

      {past.length ? (
        <View style={{ marginTop: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[s.h2, { color: t.text }]}>Asked before</Text>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => Alert.alert('Clear all questions?', 'This removes them from this phone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Clear', style: 'destructive', onPress: async () => { setOpen(null); setPast(await clearAsks(familyId)); } }])}><Text style={{ color: t.accent, fontFamily: F.bold }}>Clear</Text></Pressable>
          </View>
          {past.map((x) => {
            const on = open === x.id;
            return (
              <Card key={x.id} t={t}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => { tap(); setOpen(on ? null : x.id); }}>
                  <Text numberOfLines={on ? undefined : 2} style={{ color: t.text, fontFamily: F.bold }}>{x.q}</Text>
                  <Text style={{ color: t.sub, fontSize: 12, marginTop: 2 }}>{new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>
                </Pressable>
                {on ? (
                  <View style={{ marginTop: 10 }}>
                    <Text style={{ color: t.text, lineHeight: 22 }}>{x.a}</Text>
                    <Sources t={t} items={x.sources} />
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={async () => setPast(await removeAsk(familyId, x.id))} style={{ marginTop: 12 }}><Text style={{ color: t.sub, fontFamily: F.bold }}>Remove</Text></Pressable>
                  </View>
                ) : null}
              </Card>
            );
          })}
          <Text style={{ color: t.sub, fontSize: 12 }}>Your last 50 questions, kept only on this phone. Answers show what was true when you asked.</Text>
        </View>
      ) : null}

      {SHOW_TIPS && (<>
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
      </>)}
      <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>General information only, not medical advice. AI can be wrong and is not a doctor. For fever in a baby under 3 months, trouble breathing, or any emergency, call your pediatrician or 911.</Text>
    </ScrollView>
  );
}
