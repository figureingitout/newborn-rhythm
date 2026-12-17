// Owner-only usage report (Settings > Usage report). Numbers come from admin_usage() in Supabase,
// which refuses anyone not in app_admins. See supabase/admin_usage.sql and lib/analytics.ts.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { report } from '../lib/analytics';
import { F, tap } from '../lib/ui';

const shadow = { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } };
const KIND: Record<string, string> = { nurseL: 'Nurse L', nurseR: 'Nurse R', bottle: 'Bottle', sleep: 'Sleep', pee: 'Pee', poop: 'Poop', pump: 'Pump', diaper: 'Diaper' };
const SCREEN: Record<string, string> = {
  'Reports/Supplies': 'Supplies', 'Settings/feed': 'Settings: feeding reminder', 'Settings/family': 'Settings: family', 'Settings/look': 'Settings: look',
  'Settings/ai': 'Settings: Ask AI', 'Settings/account': 'Settings: account', 'Settings/help': 'Settings: help', 'Settings/child': 'Settings: child page',
  'Settings/add': 'Settings: add a child', 'Settings/admin': 'Usage report',
};
const ACTION: Record<string, string> = { log_add: 'Added', log_edit: 'Edited', log_delete: 'Deleted', log_undo: 'Undid delete', timer_start: 'Timer started', timer_stop: 'Timer stopped', notification: 'Notification', bubble_moved: 'Moved chat bubble' };

// Everything the app offers, so the report can show what nobody touches.
// [label, event name, target (| for any of several), or null for any target]
const FEATURES: [string, string, string | null][] = [
  ['Today', 'screen', 'Today'], ['Schedule', 'screen', 'Schedule'], ['Reports', 'screen', 'Reports'], ['Supplies', 'screen', 'Reports/Supplies'], ['Milestones', 'screen', 'Milestones'],
  ['Log nursing', 'log_add', 'nurseL|nurseR'], ['Log bottle', 'log_add', 'bottle'], ['Log sleep', 'log_add', 'sleep'], ['Log pee', 'log_add', 'pee'], ['Log poop', 'log_add', 'poop'], ['Log pump', 'log_add', 'pump'],
  ['Hold a tile to start a timer', 'timer_start', null], ['Edit a past log', 'log_edit', null], ['Undo a delete', 'log_undo', null],
  ['Ask (chat bubble)', 'tap', 'Bubble: Ask'], ['Send feedback', 'tap', 'Bubble: Feedback'], ['Move the chat bubble', 'bubble_moved', null], ['Snooze from a notification', 'notification', 'Snooze'],
  ['Switch child', 'tap', 'Switch child'], ['Feeding reminder settings', 'screen', 'Settings/feed'], ['Family and invite code', 'screen', 'Settings/family'], ['Look settings', 'screen', 'Settings/look'],
  ['Ask AI settings', 'screen', 'Settings/ai'], ['Child page', 'screen', 'Settings/child'], ['Add a child', 'screen', 'Settings/add'], ['Account', 'screen', 'Settings/account'], ['Help and about', 'screen', 'Settings/help'],
];

const n = (v: any) => Number(v ?? 0);
const fmt = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));
const dur = (sec: number) => (sec < 60 ? `${Math.round(sec)}s` : sec < 3600 ? `${Math.round(sec / 60)}m` : `${(sec / 3600).toFixed(1)}h`);
const ago = (iso?: string | null) => {
  if (!iso) return 'never';
  const m = (Date.now() - new Date(iso).getTime()) / 60000;
  return m < 60 ? `${Math.max(1, Math.round(m))}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};
const hourName = (h: number) => (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`);
const screenName = (k: string) => SCREEN[k] ?? k;
const actionName = (a: any) => (a.name === 'tap' ? String(a.target ?? '').replace(/^Tile: /, 'Tile: ').replace(/^Tile: (\w+)/, (_: string, k: string) => `Tile: ${KIND[k] ?? k}`) : `${ACTION[a.name] ?? a.name}${a.target ? `: ${KIND[a.target] ?? a.target}` : ''}`);

export function featureUse(r: any) {
  return FEATURES.map(([label, name, target]) => {
    const wants = target ? target.split('|') : null;
    const rows = name === 'screen' ? (r.screens ?? []).filter((x: any) => wants?.includes(x.screen)) : (r.actions ?? []).filter((x: any) => x.name === name && (!wants || wants.includes(x.target)));
    const count = rows.reduce((a: number, x: any) => a + n(name === 'screen' ? x.views : x.count), 0);
    const users = rows.reduce((a: number, x: any) => Math.max(a, n(x.users)), 0);
    return { label, count, users };
  }).sort((a, b) => a.count - b.count);
}

/** Plain-text version of the report, to share or paste to Claude. */
export function asText(r: any, days: number) {
  const T = r.totals ?? {};
  const lines = [
    `Newborn Rhythm usage, last ${days} days`,
    `Active people ${n(T.active_users)} (today ${n(T.active_today)}, this week ${n(T.active_week)}) of ${n(T.accounts)} accounts, ${n(T.families)} families, ${n(T.new_accounts)} new`,
    `Visits ${n(T.sessions)}, average ${dur(n(T.avg_session_sec))}, taps ${n(T.taps)}, errors ${n(T.errors)}, feedback ${n(T.feedback)}`,
    '', 'Screens (views, people, time):', ...(r.screens ?? []).map((x: any) => `- ${screenName(x.screen)}: ${x.views}, ${x.users}, ${dur(n(x.seconds))}`),
    '', 'Top actions (count, people):', ...(r.actions ?? []).slice(0, 25).map((x: any) => `- ${actionName(x)}${x.screen ? ` [${screenName(x.screen)}]` : ''}: ${x.count}, ${x.users}`),
    '', 'Least used features:', ...featureUse(r).slice(0, 12).map((f) => `- ${f.label}: ${f.count}`),
    '', 'Logged in the app:', ...Object.entries(r.logged ?? {}).map(([k, v]) => `- ${k}: ${v}`),
    '', 'Errors:', ...((r.errors ?? []).length ? (r.errors ?? []).map((x: any) => `- ${x.message} [${x.screen ?? ''}] x${x.count}`) : ['- none']),
  ];
  return lines.join('\n');
}

const Box = ({ t, title, note, children }: any) => (
  <View style={{ marginBottom: 14 }}>
    {title ? <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase', marginLeft: 6, marginBottom: 6 }}>{title}</Text> : null}
    <View style={[{ backgroundColor: t.card, borderRadius: 22, padding: 14 }, shadow]}>{children}</View>
    {note ? <Text style={{ color: t.sub, fontSize: 12.5, lineHeight: 17, marginHorizontal: 6, marginTop: 6 }}>{note}</Text> : null}
  </View>
);
const Tile = ({ t, label, value, sub }: any) => (
  <View style={[{ width: '48.5%', backgroundColor: t.card, borderRadius: 18, padding: 12, marginBottom: 8 }, shadow]}>
    <Text style={{ color: t.sub, fontFamily: F.semi, fontSize: 12.5 }}>{label}</Text>
    <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 26, marginTop: 2 }}>{value}</Text>
    {sub ? <Text style={{ color: t.sub, fontFamily: F.semi, fontSize: 12 }}>{sub}</Text> : null}
  </View>
);
const Bar = ({ t, label, value, max, right, color }: any) => (
  <View style={{ marginBottom: 9 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
      <Text numberOfLines={1} style={{ color: t.text, fontFamily: F.bold, fontSize: 14, flex: 1, marginRight: 8 }}>{label}</Text>
      <Text style={{ color: t.sub, fontFamily: F.semi, fontSize: 13 }}>{right}</Text>
    </View>
    <View style={{ height: 7, borderRadius: 4, backgroundColor: t.line }}>
      <View style={{ height: 7, borderRadius: 4, width: `${max ? Math.max(2, (value / max) * 100) : 0}%`, backgroundColor: color ?? t.accent }} />
    </View>
  </View>
);
const Columns = ({ t, items, height = 70, labelEvery = 1 }: { t: any; items: { k: string; v: number; label?: string }[]; height?: number; labelEvery?: number }) => {
  const max = Math.max(1, ...items.map((x) => x.v));
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height }}>
        {items.map((x) => <View key={x.k} style={{ flex: 1, marginHorizontal: 1, height: Math.max(2, (x.v / max) * height), borderRadius: 3, backgroundColor: x.v ? t.accent : t.line }} />)}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 4 }}>
        {items.map((x, i) => <Text key={x.k} style={{ flex: 1, color: t.sub, fontSize: 9.5, textAlign: 'center' }}>{i % labelEvery === 0 ? x.label ?? '' : ''}</Text>)}
      </View>
    </View>
  );
};

export default function AdminReport({ t }: any) {
  const [days, setDays] = useState(30);
  const [me, setMe] = useState(false);
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [allActions, setAllActions] = useState(false);
  const load = useCallback(async () => {
    setBusy(true); setErr('');
    try { setR(await report(days, me)); } catch (e: any) { setErr(e?.message ?? 'Could not load the report'); }
    setBusy(false);
  }, [days, me]);
  useEffect(() => { load(); }, [load]);

  const T = r?.totals ?? {};
  const screens: any[] = r?.screens ?? [];
  const actions: any[] = r?.actions ?? [];
  const feats = r ? featureUse(r) : [];
  const never = feats.filter((f) => !f.count);
  const rare = feats.filter((f) => f.count > 0).slice(0, 8);
  const daily: any[] = r?.daily ?? [];
  const byDay = new Map(daily.map((d) => [String(d.day).slice(0, 10), d]));
  const span = Math.min(days, 30);
  const dayCols = Array.from({ length: span }, (_, i) => {
    const d = new Date(Date.now() - (span - 1 - i) * 86400000);
    const k = d.toISOString().slice(0, 10);
    return { k, v: n(byDay.get(k)?.users), label: `${d.getMonth() + 1}/${d.getDate()}` };
  });
  const hours = new Map((r?.hours ?? []).map((h: any) => [n(h.hour), n(h.count)]));
  const hourCols = Array.from({ length: 24 }, (_, h) => ({ k: String(h), v: n(hours.get(h)), label: hourName(h) }));
  const busiest = hourCols.reduce((a, b) => (b.v > a.v ? b : a), hourCols[0]);
  const logged = Object.entries(r?.logged ?? {}).map(([k, v]) => [k, n(v)] as [string, number]).sort((a, b) => b[1] - a[1]);
  const maxScreen = Math.max(1, ...screens.map((x) => n(x.views)));
  const maxAction = Math.max(1, ...actions.map((x) => n(x.count)));
  const maxLogged = Math.max(1, ...logged.map((x) => x[1]));

  return (
    <View>
      <View style={[{ flexDirection: 'row', backgroundColor: t.line, borderRadius: 14, padding: 3, marginBottom: 10 }]}>
        {[7, 30, 90].map((d) => (
          <Pressable key={d} accessibilityRole="button" onPress={() => { tap(); setDays(d); }} style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 11, backgroundColor: days === d ? t.accent : 'transparent' }}>
            <Text style={{ color: days === d ? '#fff' : t.text, fontFamily: F.bold }}>{d} days</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, marginHorizontal: 6 }}>
        <Text style={{ color: t.text, fontFamily: F.bold }}>Include my own use</Text>
        <Switch value={me} onValueChange={setMe} trackColor={{ true: t.accent, false: t.line }} />
      </View>

      {busy && !r ? <ActivityIndicator style={{ marginTop: 30 }} color={t.accent} /> : null}
      {err ? <Box t={t}><Text style={{ color: t.text, fontFamily: F.bold }}>Could not load the report</Text><Text style={{ color: t.sub, marginTop: 4 }}>{err}</Text></Box> : null}

      {r ? (
        <View style={{ opacity: busy ? 0.5 : 1 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 6 }}>
            <Tile t={t} label="Active people" value={n(T.active_users)} sub={`${n(T.active_today)} today · ${n(T.active_week)} this week`} />
            <Tile t={t} label="Accounts" value={n(T.accounts)} sub={`${n(T.families)} families · ${n(T.new_accounts)} new`} />
            <Tile t={t} label="Visits" value={fmt(n(T.sessions))} sub={`avg ${dur(n(T.avg_session_sec))} each`} />
            <Tile t={t} label="Taps" value={fmt(n(T.taps))} sub={`${n(T.feedback)} feedback sent`} />
          </View>

          <Box t={t} title="People using it each day" note={days > 30 ? 'Showing the last 30 days.' : undefined}>
            <Columns t={t} items={dayCols} labelEvery={Math.ceil(span / 6)} />
          </Box>

          <Box t={t} title="Screens" note="Views, and total time spent on each.">
            {screens.length ? screens.map((x) => <Bar key={x.screen} t={t} label={screenName(x.screen)} value={n(x.views)} max={maxScreen} right={`${n(x.views)} · ${dur(n(x.seconds))} · ${n(x.users)} ppl`} />) : <Text style={{ color: t.sub }}>No screens opened yet.</Text>}
          </Box>

          <Box t={t} title="Most tapped">
            {(allActions ? actions : actions.slice(0, 12)).map((x, i) => <Bar key={i} t={t} label={actionName(x)} value={n(x.count)} max={maxAction} right={`${n(x.count)} · ${n(x.users)} ppl`} color="#7CC4A4" />)}
            {!actions.length ? <Text style={{ color: t.sub }}>Nothing tapped yet.</Text> : null}
            {actions.length > 12 ? (
              <Pressable onPress={() => { tap(); setAllActions(!allActions); }} style={{ paddingTop: 6 }}><Text style={{ color: t.accent, fontFamily: F.bold }}>{allActions ? 'Show fewer' : `Show all ${actions.length}`}</Text></Pressable>
            ) : null}
          </Box>

          <Box t={t} title="Barely used" note="Candidates to improve, move somewhere easier to find, or remove.">
            {rare.map((f) => (
              <View key={f.label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Text style={{ color: t.text, fontFamily: F.bold, flex: 1 }}>{f.label}</Text>
                <Text style={{ color: t.sub, fontFamily: F.semi }}>{f.count}× · {f.users} ppl</Text>
              </View>
            ))}
            {never.length ? (
              <View style={{ marginTop: 6 }}>
                <Text style={{ color: t.sub, fontFamily: F.bold, fontSize: 12, marginBottom: 6 }}>NEVER USED</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {never.map((f) => <View key={f.label} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: t.line, marginRight: 6, marginBottom: 6 }}><Text style={{ color: t.text, fontFamily: F.semi, fontSize: 13 }}>{f.label}</Text></View>)}
                </View>
              </View>
            ) : null}
          </Box>

          <Box t={t} title="When people use it" note={busiest.v ? `Busiest around ${hourName(n(busiest.k))}. Phone's own time.` : undefined}>
            <Columns t={t} items={hourCols} height={56} labelEvery={6} />
          </Box>

          <Box t={t} title="Entries saved" note="All logs saved in this period, from every family.">
            {logged.map(([k, v]) => <Bar key={k} t={t} label={k[0].toUpperCase() + k.slice(1)} value={v} max={maxLogged} right={String(v)} color="#F2B880" />)}
          </Box>

          <Box t={t} title="People">
            {(r.people ?? []).map((p: any, i: number) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontFamily: F.bold }}>{p.name}</Text>
                  <Text style={{ color: t.sub, fontSize: 12.5 }}>Last seen {ago(p.last)}{p.version ? ` · ${p.version}` : ''}</Text>
                </View>
                <Text style={{ color: t.sub, fontFamily: F.semi, fontSize: 13 }}>{n(p.sessions)} visits · {fmt(n(p.taps))} taps</Text>
              </View>
            ))}
          </Box>

          <Box t={t} title="App versions">
            {(r.versions ?? []).map((v: any) => (
              <View key={String(v.version)} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
                <Text style={{ color: t.text, fontFamily: F.bold }}>{v.version || 'unknown'}</Text>
                <Text style={{ color: t.sub }}>{v.users} ppl · {ago(v.last)}</Text>
              </View>
            ))}
          </Box>

          <Box t={t} title="Errors">
            {(r.errors ?? []).length ? (r.errors ?? []).map((e: any, i: number) => (
              <View key={i} style={{ paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: t.line }}>
                <Text style={{ color: t.text, fontFamily: F.bold }} numberOfLines={2}>{e.message}</Text>
                <Text style={{ color: t.sub, fontSize: 12.5 }}>{screenName(e.screen ?? '')} · {e.count}× · {e.users} ppl · {ago(e.last)}</Text>
              </View>
            )) : <View style={{ flexDirection: 'row', alignItems: 'center' }}><Ionicons name="checkmark-circle" size={18} color="#4BA67C" /><Text style={{ color: t.text, fontFamily: F.bold, marginLeft: 6 }}>No errors reported</Text></View>}
          </Box>

          <Pressable onPress={() => { tap(); Share.share({ message: asText(r, days) }); }} style={{ backgroundColor: t.accent, padding: 14, borderRadius: 16, alignItems: 'center', marginBottom: 8 }}>
            <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 16 }}>Share report as text</Text>
          </Pressable>
          <Pressable onPress={() => { tap(); load(); }} style={{ padding: 12, alignItems: 'center' }}><Text style={{ color: t.accent, fontFamily: F.bold }}>Refresh</Text></Pressable>
        </View>
      ) : null}
    </View>
  );
}
