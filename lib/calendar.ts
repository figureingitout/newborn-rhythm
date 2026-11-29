import * as Calendar from 'expo-calendar';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'cal_events';
export type CalItem = { id: string; title: string; starts_at: string };

export async function loadCalMap(): Promise<Record<string, string>> {
  try { const v = await AsyncStorage.getItem(KEY); return v ? JSON.parse(v) : {}; } catch { return {}; }
}
async function saveCalMap(m: Record<string, string>) { try { await AsyncStorage.setItem(KEY, JSON.stringify(m)); } catch {} }

export async function askCalendar(): Promise<boolean> {
  try { const p = await Calendar.requestCalendarPermissionsAsync(); return p.status === 'granted'; } catch { return false; }
}

export async function addToCalendar(item: CalItem): Promise<{ ok: boolean; msg?: string }> {
  try {
    if (!(await askCalendar())) return { ok: false, msg: 'Calendar access is off. Turn it on in iPhone Settings, then Newborn Rhythm.' };
    const cal = await Calendar.getDefaultCalendarAsync();
    const start = new Date(item.starts_at);
    const end = new Date(+start + 30 * 60000);
    const eventId = await Calendar.createEventAsync(cal.id, { title: item.title, startDate: start, endDate: end, notes: 'Added from Newborn Rhythm' });
    const m = await loadCalMap();
    m[item.id] = eventId;
    await saveCalMap(m);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, msg: e?.message ?? 'Could not add to Calendar.' };
  }
}

export async function removeFromCalendar(itemId: string) {
  try {
    const m = await loadCalMap();
    const ev = m[itemId];
    if (!ev) return;
    await Calendar.deleteEventAsync(ev);
    delete m[itemId];
    await saveCalMap(m);
  } catch {}
}
