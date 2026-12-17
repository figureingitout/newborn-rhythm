import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Btn, Card, Chip, Empty, F, Input, KB, Sec, SwipeRow, s, tap } from '../lib/ui';
import Scanner from './Scanner';

const CATS: [string, string, string][] = [['diapers', 'Diapers', 'diaper'], ['formula', 'Formula', 'formula'], ['wipes', 'Wipes', 'none'], ['other', 'Other', 'none']];
const num = (v: string) => { const n = parseFloat(v.replace(',', '.')); return isNaN(n) ? null : n; };

export default function Inventory({ t, familyId, active = true }: any) {
  const [items, setItems] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [use, setUse] = useState<{ diapers: number[]; formula: { at: number; oz: number }[] }>({ diapers: [], formula: [] });
  const [open, setOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [cat, setCat] = useState('diapers');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [qty, setQty] = useState('');
  const [low, setLow] = useState('');
  const [perUnit, setPerUnit] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('inventory_items').select('*').eq('family_id', familyId).order('created_at');
    if (error) return;
    const list = data ?? [];
    if (!list.length) { setItems(list); setLoaded(true); return; }
    const since = new Date(Math.min(Date.now() - 14 * 86400000, ...list.map((i: any) => +new Date(i.counted_at)))).toISOString();
    const [d, f] = await Promise.all([
      supabase.from('diapers').select('logged_at').eq('family_id', familyId).gte('logged_at', since),
      supabase.from('feedings').select('started_at,amount_oz,feed_type,kind').eq('family_id', familyId).gte('started_at', since),
    ]);
    if (d.error || f.error) return;
    setItems(list); setLoaded(true); // together with the usage, so counts do not jump
    setUse({
      diapers: (d.data ?? []).map((x: any) => +new Date(x.logged_at)),
      formula: (f.data ?? []).filter((x: any) => x.kind === 'bottle' && x.feed_type === 'formula' && x.amount_oz != null).map((x: any) => ({ at: +new Date(x.started_at), oz: Number(x.amount_oz) })),
    });
  }, [familyId]);
  useEffect(() => { if (active) load(); }, [load, active]);

  const calc = (it: any) => {
    const since = +new Date(it.counted_at);
    const sum = (from: number) => it.auto_track === 'diaper' ? use.diapers.filter((a) => a >= from).length : it.auto_track === 'formula' && Number(it.oz_per_unit) > 0 ? use.formula.filter((x) => x.at >= from).reduce((a, x) => a + x.oz, 0) / Number(it.oz_per_unit) : 0;
    const left = Math.max(0, Number(it.quantity) - sum(since));
    const wStart = Math.max(since, Date.now() - 7 * 86400000);
    const days = Math.max(1, (Date.now() - wStart) / 86400000);
    const rate = sum(wStart) / days;
    return { left, rate, runway: it.auto_track !== 'none' && rate > 0 ? left / rate : null };
  };
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const isLow = (it: any) => it.low_at != null && calc(it).left <= Number(it.low_at);

  const openNew = () => { setEditId(null); setName(''); setCat('diapers'); setBrand(''); setSize(''); setQty(''); setLow(''); setPerUnit(''); setOpen(true); };
  const fromScan = (p: any) => {
    const n = String(p.name || '').toLowerCase();
    const c = /formula|similac|enfamil|gerber good start/.test(n) ? 'formula' : /wipe/.test(n) ? 'wipes' : /diaper|pampers|huggies|luvs/.test(n) ? 'diapers' : 'other';
    setEditId(null); setName(p.name || ''); setCat(c); setBrand(p.brand || ''); setSize(''); setQty(''); setLow(''); setPerUnit('');
    setScanOpen(false);
    setTimeout(() => setOpen(true), 500);
  };
  const openEdit = (it: any) => {
    setEditId(it.id); setName(it.name); setCat(it.category); setBrand(it.brand ?? ''); setSize(it.size ?? '');
    setQty(String(r1(calc(it).left))); setLow(it.low_at != null ? String(it.low_at) : ''); setPerUnit(it.oz_per_unit != null ? String(it.oz_per_unit) : ''); setOpen(true);
  };
  const save = async () => {
    if (!name.trim()) return Alert.alert('Add a name first');
    const auto = (CATS.find((c) => c[0] === cat) ?? CATS[3])[2];
    const row = { family_id: familyId, name: name.trim(), category: cat, brand: brand.trim() || null, size: size.trim() || null, quantity: num(qty) ?? 0, counted_at: new Date().toISOString(), auto_track: auto, oz_per_unit: auto === 'formula' ? num(perUnit) : null, low_at: num(low) };
    const { error } = editId ? await supabase.from('inventory_items').update(row).eq('id', editId) : await supabase.from('inventory_items').insert(row);
    if (error) return Alert.alert('Error', error.message);
    tap(); setOpen(false); load();
  };
  const del = async (id: string) => {
    setItems((p) => p.filter((x) => x.id !== id));
    const { error } = await supabase.from('inventory_items').delete().eq('id', id);
    if (error) Alert.alert('Could not delete', error.message);
    load();
  };
  const lowItems = items.filter(isLow);
  const shareList = () => Share.share({ message: 'Shopping list\n' + lowItems.map((i) => `• ${i.name}${i.brand ? ` (${i.brand}${i.size ? ' ' + i.size : ''})` : ''} - ${r1(calc(i).left)} left`).join('\n') });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView {...KB} scrollsToTop={active} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
        <Text style={[s.h1, { color: t.text }]}>Supplies</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Btn t={t} label="+ Add an item" onPress={openNew} /></View>
          <View style={{ flex: 1 }}><Btn t={t} soft label="📷 Scan a barcode" onPress={() => { tap(); setScanOpen(true); }} /></View>
        </View>
        <View style={{ height: 12 }} />

        {lowItems.length > 0 && (
          <Card t={t} style={{ borderLeftWidth: 6, borderLeftColor: '#E58A5B' }}>
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 16 }}>🛒 Shopping list</Text>
            {lowItems.map((i) => <Text key={i.id} style={{ color: t.text, marginTop: 6 }}>• {i.name}{i.brand ? ` (${i.brand}${i.size ? ' ' + i.size : ''})` : ''} · {r1(calc(i).left)} left</Text>)}
            <View style={{ marginTop: 10 }}><Btn t={t} soft label="Share this list" onPress={shareList} /></View>
          </Card>
        )}

        {items.map((it) => {
          const c = calc(it);
          const low2 = isLow(it);
          const emoji = it.category === 'diapers' ? '👶' : it.category === 'formula' ? '🍼' : '📦';
          return (
            <SwipeRow key={it.id} onDelete={() => Alert.alert('Delete this item?', '', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => del(it.id) }])}>
              <Pressable onPress={() => openEdit(it)} style={[s.row, { backgroundColor: t.card, marginBottom: 0 }]}>
                <Text style={{ fontSize: 28, marginRight: 12 }}>{emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontFamily: F.bold }}>{it.name}</Text>
                  {(it.brand || it.size) ? <Text style={{ color: t.sub }}>{[it.brand, it.size].filter(Boolean).join(' · ')}</Text> : null}
                  {c.runway != null ? <Text style={{ color: t.sub, marginTop: 2 }}>About {Math.max(0, Math.round(c.runway))} days left at your recent pace</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: low2 ? '#E58A5B' : t.text, fontFamily: F.heavy, fontSize: 22 }}>{r1(c.left)}</Text>
                  <Text style={{ color: low2 ? '#E58A5B' : t.sub, fontSize: 12 }}>{low2 ? 'running low' : 'left'}</Text>
                </View>
              </Pressable>
            </SwipeRow>
          );
        })}
        {loaded && items.length === 0 && <Empty t={t} emoji="📦" title="No supplies yet" body="Add diapers, formula and wipes, or scan a barcode. Diapers and formula count down as you log, and the app estimates when you will run out." />}
        <Text style={{ color: t.sub, fontSize: 12, marginTop: 12 }}>Tap an item to recount. Swipe left to delete. Diapers count down once per pee or poop logged. Mark bottles as Formula so formula can count down. Estimates are rough.</Text>
      </ScrollView>

      <Scanner t={t} visible={scanOpen} onClose={() => setScanOpen(false)} onAdd={fromScan} />

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <ScrollView {...KB} style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 20, paddingBottom: 220 }}>
          <Text style={[s.h1, { color: t.text }]}>{editId ? 'Recount item' : 'New item'}</Text>
          <Sec t={t}>Type</Sec>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{CATS.map(([k, l]) => <Chip key={k} t={t} label={l} on={cat === k} onPress={() => setCat(k)} />)}</View>
          <Input t={t} placeholder="Name (e.g. Diapers)" value={name} onChangeText={setName} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Input t={t} style={{ flex: 1 }} placeholder="Brand" value={brand} onChangeText={setBrand} />
            <Input t={t} style={{ flex: 1 }} placeholder="Size" value={size} onChangeText={setSize} />
          </View>
          <Sec t={t}>How many do you have right now?</Sec>
          <Input t={t} placeholder="Count" keyboardType="decimal-pad" value={qty} onChangeText={setQty} />
          <Sec t={t}>Tell me when it gets down to</Sec>
          <Input t={t} placeholder="Running-low number (optional)" keyboardType="decimal-pad" value={low} onChangeText={setLow} />
          {cat === 'formula' && (
            <View>
              <Sec t={t}>Prepared ounces in one container</Sec>
              <Input t={t} placeholder="e.g. 90 (see the label)" keyboardType="decimal-pad" value={perUnit} onChangeText={setPerUnit} />
            </View>
          )}
          <Btn t={t} label="Save" onPress={save} />
          <View style={{ height: 10 }} />
          <Btn t={t} soft label="Cancel" onPress={() => setOpen(false)} />
        </ScrollView>
      </Modal>
    </View>
  );
}
