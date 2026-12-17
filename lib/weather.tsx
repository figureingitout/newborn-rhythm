import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

type Loc = { mode: 'city' | 'gps'; lat: number; lon: number; name: string };
type Wx = { temp: number; feels: number; code: number; wind: number; hi: number; lo: number; rain: number; day: boolean; at: number };
type Tip = { emoji: string; text: string; warn: boolean; more?: string[] };

const KEY = 'nr_weather_loc';
const LAST = 'nr_weather_last';
const SHOW_MS = 3 * 60 * 60 * 1000; // an older reading may show while a new one loads
const keyFor = (l: Loc) => l.lat.toFixed(2) + ',' + l.lon.toFixed(2);
const FRESH_MS = 15 * 60 * 1000;
let cache: { key: string; wx: Wx } | null = null;

function sky(code: number, day: boolean): [string, string] {
  if (code === 0) return [day ? '☀️' : '🌙', 'Clear'];
  if (code === 1) return [day ? '🌤️' : '🌙', 'Mostly clear'];
  if (code === 2) return ['⛅', 'Partly cloudy'];
  if (code === 3) return ['☁️', 'Overcast'];
  if (code === 45 || code === 48) return ['🌫️', 'Foggy'];
  if (code >= 51 && code <= 57) return ['🌦️', 'Drizzle'];
  if (code >= 61 && code <= 67) return ['🌧️', 'Rain'];
  if (code >= 71 && code <= 77) return ['❄️', 'Snow'];
  if (code >= 80 && code <= 82) return ['🌧️', 'Rain showers'];
  if (code === 85 || code === 86) return ['🌨️', 'Snow showers'];
  if (code >= 95) return ['⛈️', 'Thunderstorm'];
  return ['🌡️', 'Weather'];
}

// The practical things that are easy to miss on a cold or wet day with a newborn.
const COLD = [
  'Car seat: no puffy coat or snowsuit under the straps. Buckle baby in regular clothes, snug, then lay a blanket or the coat over the top.',
  'Dress baby in one more layer than you have on. A hat matters most, since babies lose a lot of heat through their head.',
  'Check warmth on the back of the neck or the chest. Cool hands and feet are normal; sweaty or flushed means too warm.',
  'Take the hat and extra layers off once you are inside a warm store, house or car.',
  'Warm up the car before you bring baby out, and pack a spare outfit and an extra blanket.',
  'For sleep: a sleep sack instead of loose blankets, and keep the room around 68 to 72°F.',
];
const VERY_COLD = [
  'Keep time outside to a few minutes at a time. Cheeks, ears and fingers get cold fast.',
  'Pale or blotchy skin, or a baby who is unusually quiet and floppy, means get inside and warm up now. Call the doctor if it does not pass.',
];
const RAIN = [
  'Bring the stroller rain cover, or a light blanket over the car seat canopy. Keep baby\'s face uncovered so air gets in.',
  'Pack a spare outfit, extra diapers, burp cloths and a plastic bag for anything wet.',
  'Damp clothes make a baby cold quickly. Change them as soon as you are inside.',
  'Wet steps and parking lots are slippery when you are carrying the car seat. Take your time, and park close if you can.',
  'Leave a little earlier. Traffic is slower and you will want time to get baby in and out without rushing.',
];
const SNOW = [
  'Clear snow from the car\'s tailpipe before running the heat with baby inside.',
  'Clear and salt the steps before you carry baby out, or use a carrier to keep both hands free.',
];
const STORM = [
  'Charge your phones and keep a flashlight where you can find it in the dark.',
  'If you use formula, keep a few bottles of ready-to-feed on hand in case the power or water goes out.',
  'If you pump, know where the hand pump is. In a power cut keep the freezer shut: a full one keeps milk frozen for about two days.',
];

function tips(w: Wx): Tip[] {
  const out: Tip[] = [];
  const f = w.feels;
  const wet = (w.code >= 51 && w.code <= 67) || (w.code >= 80 && w.code <= 82);
  const snow = (w.code >= 71 && w.code <= 77) || w.code === 85 || w.code === 86;
  if (w.code >= 95) out.push({ emoji: '⛈️', text: 'Thunderstorms around. Best to stay in with the baby.', warn: true, more: STORM });
  if (f <= 25) out.push({ emoji: '🥶', text: 'Very cold. Keep outings short and well bundled, and cover head, hands and feet.', warn: true, more: [...COLD, ...VERY_COLD] });
  else if (f <= 45) out.push({ emoji: '🧥', text: 'Cold out. Dress baby in warm layers and cover head, hands and feet.', warn: true, more: COLD });
  if (f >= 90) out.push({ emoji: '🥵', text: 'Hot out. Stay in shade or air conditioning, offer feeds often, and never leave baby in a parked car.', warn: true });
  else if (f >= 80) out.push({ emoji: '😎', text: 'Warm. Dress baby in light layers and keep out of direct sun.', warn: true });
  if (wet) out.push({ emoji: '☔', text: 'Wet weather. Plan for a cover and dry clothes if you go out.', warn: true, more: RAIN });
  else if (!snow && w.rain >= 50) out.push({ emoji: '☔', text: 'Rain is likely today (' + Math.round(w.rain) + '%). Keep a cover handy.', warn: true, more: RAIN });
  if (snow) out.push({ emoji: '❄️', text: 'Snow in the forecast. Watch for slick paths and keep baby warm and dry.', warn: true, more: SNOW });
  if (w.wind >= 20) out.push({ emoji: '💨', text: 'Windy (' + Math.round(w.wind) + ' mph). Shield baby from the wind outdoors.', warn: true });
  if (!out.length && f > 45 && f < 80) out.push({ emoji: '🌳', text: 'Comfortable out. A short stroller walk could be nice.', warn: false });
  return out;
}

async function fetchWx(l: Loc): Promise<Wx> {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + l.lat + '&longitude=' + l.lon +
    '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day' +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
    '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=1';
  const r = await fetch(url);
  if (!r.ok) throw new Error('weather ' + r.status);
  const j = await r.json();
  const c = j.current;
  const d = j.daily;
  return {
    temp: c.temperature_2m, feels: c.apparent_temperature, code: c.weather_code, wind: c.wind_speed_10m,
    hi: d.temperature_2m_max[0], lo: d.temperature_2m_min[0], rain: d.precipitation_probability_max?.[0] ?? 0,
    day: c.is_day === 1, at: Date.now(),
  };
}

async function geocode(q: string): Promise<Loc | null> {
  const raw = q.trim();
  if (!raw) return null;
  if (/^\d{5}$/.test(raw)) {
    const r = await fetch('https://api.zippopotam.us/us/' + raw);
    if (!r.ok) return null;
    const j = await r.json();
    const p = j.places?.[0];
    if (!p) return null;
    return { mode: 'city', lat: parseFloat(p.latitude), lon: parseFloat(p.longitude), name: p['place name'] + ', ' + p['state abbreviation'] };
  }
  const parts = raw.split(',').map((x) => x.trim());
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(parts[0]) + '&count=10&language=en&format=json');
  if (!r.ok) return null;
  const j = await r.json();
  const list: any[] = j.results ?? [];
  if (!list.length) return null;
  const h = (parts[1] ?? '').toLowerCase();
  const pick = (h && list.find((x) => (x.admin1 ?? '').toLowerCase().startsWith(h) || (x.country_code ?? '').toLowerCase() === h || (x.country ?? '').toLowerCase() === h)) || list[0];
  return { mode: 'city', lat: pick.latitude, lon: pick.longitude, name: pick.name + (pick.admin1 ? ', ' + pick.admin1 : '') };
}

export function WeatherChip({ t, F, active = true }: { t: any; F: any; active?: boolean }) {
  const [loc, setLoc] = useState<Loc | null>(null);
  const [wx, setWx] = useState<Wx | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [more, setMore] = useState<number | null>(null);

  const refresh = useCallback(async (l: Loc, force: boolean) => {
    const key = keyFor(l);
    if (!force && cache && cache.key === key && Date.now() - cache.wx.at < FRESH_MS) { setWx(cache.wx); return; }
    setBusy(true); setErr('');
    try { const w = await fetchWx(l); cache = { key, wx: w }; setWx(w); AsyncStorage.setItem(LAST, JSON.stringify(cache)).catch(() => {}); }
    catch { setErr("Couldn't load the weather. Check your connection and try again."); }
    setBusy(false);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const v = await AsyncStorage.getItem(KEY);
        if (!v) return;
        let l: Loc = JSON.parse(v);
        if (l.mode === 'gps') {
          try {
            const perm = await Location.getForegroundPermissionsAsync();
            if (perm.status === 'granted') {
              const p = await Location.getLastKnownPositionAsync();
              if (p) { l = { ...l, lat: p.coords.latitude, lon: p.coords.longitude }; AsyncStorage.setItem(KEY, JSON.stringify(l)).catch(() => {}); }
            }
          } catch {}
        }
        if (!cache) { try { const last = JSON.parse((await AsyncStorage.getItem(LAST)) ?? 'null'); if (last?.wx?.at) cache = last; } catch {} }
        if (cache && cache.key === keyFor(l) && Date.now() - cache.wx.at < SHOW_MS) setWx(cache.wx);
        setLoc(l);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!loc || !active) return;
    refresh(loc, false);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(loc, false); });
    return () => sub.remove();
  }, [loc, refresh, active]);

  const saveLoc = async (l: Loc) => {
    setWx(null); setLoc(l);
    try { await AsyncStorage.setItem(KEY, JSON.stringify(l)); } catch {}
  };

  const useCity = async () => {
    setBusy(true); setErr('');
    try {
      const l = await geocode(q);
      if (!l) setErr("Couldn't find that place. Try a ZIP code, or City, State name (like Austin, Texas).");
      else { await saveLoc(l); setQ(''); }
    } catch { setErr('Lookup failed. Check your connection and try again.'); }
    setBusy(false);
  };

  const useGps = async () => {
    setBusy(true); setErr('');
    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted') perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') { setErr('Location is off for this app. Turn it on in iPhone Settings, or type a city or ZIP instead.'); setBusy(false); return; }
      const pos: any = (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
        new Promise((r) => setTimeout(() => r(null), 10000)),
      ])) ?? (await Location.getLastKnownPositionAsync());
      if (!pos) setErr("Couldn't get your location yet. Try again, or type a city or ZIP.");
      else await saveLoc({ mode: 'gps', lat: pos.coords.latitude, lon: pos.coords.longitude, name: 'Current location' });
    } catch { setErr("Couldn't get your location. Try again, or type a city or ZIP."); }
    setBusy(false);
  };

  const removeLoc = async () => {
    setLoc(null); setWx(null); setErr('');
    try { await AsyncStorage.removeItem(KEY); await AsyncStorage.removeItem(LAST); } catch {}
  };

  const openCard = () => {
    setOpen(true);
    if (loc && (!wx || Date.now() - wx.at > FRESH_MS)) refresh(loc, true);
  };

  const list = wx ? tips(wx) : [];
  const warn = list.some((x) => x.warn);
  const [em, desc] = wx ? sky(wx.code, wx.day) : ['🌤️', ''];
  const chipText = wx ? em + ' ' + Math.round(wx.temp) + '°' + (warn ? ' ⚠️' : '') : loc ? '🌤️ …' : '🌤️ Weather';
  const sub = { color: t.sub, fontFamily: F.semi } as any;
  const btn = { backgroundColor: t.accent, borderRadius: 14, paddingVertical: 12, alignItems: 'center' } as any;

  return (
    <>
      <Pressable onPress={openCard} hitSlop={8} style={{ alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: t.accent + '22' }}>
        <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 13 }}>{chipText}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: '#00000066', paddingTop: 90, paddingHorizontal: 16 }}>
          <Pressable onPress={() => {}} style={{ backgroundColor: t.card, borderRadius: 24, maxHeight: '88%' }}>
           <ScrollView contentContainerStyle={{ padding: 18 }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 18 }}>Weather{loc ? ' · ' + loc.name : ''}</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10}><Text style={{ color: t.accent, fontFamily: F.bold }}>Close</Text></Pressable>
            </View>
            {busy && !wx ? <ActivityIndicator style={{ marginVertical: 16 }} color={t.accent} /> : null}
            {wx ? (
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 34 }}>{em} {Math.round(wx.temp)}°F</Text>
                <Text style={sub}>{desc} · feels like {Math.round(wx.feels)}°</Text>
                <View style={{ flexDirection: 'row', marginTop: 10 }}>
                  <View style={{ flex: 1 }}><Text style={sub}>High / Low</Text><Text style={{ color: t.text, fontFamily: F.bold }}>{Math.round(wx.hi)}° / {Math.round(wx.lo)}°</Text></View>
                  <View style={{ flex: 1 }}><Text style={sub}>Rain chance</Text><Text style={{ color: t.text, fontFamily: F.bold }}>{Math.round(wx.rain)}%</Text></View>
                  <View style={{ flex: 1 }}><Text style={sub}>Wind</Text><Text style={{ color: t.text, fontFamily: F.bold }}>{Math.round(wx.wind)} mph</Text></View>
                </View>
                {list.map((x, i) => (
                  <View key={i} style={{ marginTop: 10, padding: 10, borderRadius: 14, backgroundColor: x.warn ? t.accent + '22' : t.line }}>
                    <Pressable disabled={!x.more} onPress={() => setMore(more === i ? null : i)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ fontSize: 22, marginRight: 10 }}>{x.emoji}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: t.text, lineHeight: 19 }}>{x.text}</Text>
                        {x.more ? <Text style={{ color: t.accent, fontFamily: F.bold, marginTop: 4 }}>{more === i ? 'Hide' : 'What to know (' + x.more.length + ')'}</Text> : null}
                      </View>
                    </Pressable>
                    {x.more && more === i ? x.more.map((m, j) => (
                      <View key={j} style={{ flexDirection: 'row', marginTop: 8, paddingLeft: 32 }}>
                        <Text style={{ color: t.sub, marginRight: 6 }}>•</Text>
                        <Text style={{ color: t.text, flex: 1, lineHeight: 19 }}>{m}</Text>
                      </View>
                    )) : null}
                  </View>
                ))}
                <Text style={{ color: t.sub, fontSize: 11, marginTop: 8 }}>General comfort tips only, not medical advice. Updated {new Date(wx.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</Text>
              </View>
            ) : null}
            {err ? <Text style={{ color: '#D64545', marginTop: 10 }}>{err}</Text> : null}
            <Text style={{ color: t.text, fontFamily: F.bold, marginTop: 16, marginBottom: 6 }}>Location</Text>
            <TextInput value={q} onChangeText={setQ} placeholder="ZIP, or City, State name" placeholderTextColor={t.sub} autoCapitalize="words" returnKeyType="search" onSubmitEditing={useCity} style={{ borderWidth: 1, borderColor: t.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: t.text }} />
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <Pressable onPress={useCity} disabled={busy || !q.trim()} style={[btn, { flex: 1, marginRight: 8, opacity: busy || !q.trim() ? 0.5 : 1 }]}><Text style={{ color: t.ink ?? '#fff', fontFamily: F.bold }}>Use this place</Text></Pressable>
              <Pressable onPress={useGps} disabled={busy} style={[btn, { flex: 1, opacity: busy ? 0.5 : 1 }]}><Text style={{ color: t.ink ?? '#fff', fontFamily: F.bold }}>📍 Use my location</Text></Pressable>
            </View>
            {loc ? <Pressable onPress={removeLoc} style={{ marginTop: 10, alignItems: 'center' }}><Text style={{ color: t.sub }}>Remove location</Text></Pressable> : null}
            <Text style={{ color: t.sub, fontSize: 11, marginTop: 10 }}>Weather data by Open-Meteo.com</Text>
           </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
