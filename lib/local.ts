import AsyncStorage from '@react-native-async-storage/async-storage';
import { ASK_KEY } from './askHistory';

// Small copies kept on this phone so the app opens right away. Cleared on sign-out.
const BOOT = 'nr_boot_v1', LOGS = 'nr_logs_v1', PHOTOS = 'nr_photos_v1';
export type Boot = { uid: string; familyId: string; baby: any; babies?: any[] };

async function read(key: string): Promise<any> {
  try { const v = await AsyncStorage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
}
const write = (key: string, v: any) => { AsyncStorage.setItem(key, JSON.stringify(v)).catch(() => {}); };

export async function readBoot(): Promise<Boot | null> {
  const b = await read(BOOT);
  return b && b.uid && b.familyId && b.baby?.id ? b : null;
}
export const writeBoot = (b: Boot) => write(BOOT, b);
export const readLogs = async (familyId: string): Promise<any[] | null> => {
  const v = await read(LOGS);
  return v && v.familyId === familyId && Array.isArray(v.rows) ? v.rows : null;
};
export const writeLogs = (familyId: string, rows: any[]) => write(LOGS, { familyId, rows });
export const readPhotos = async (): Promise<[string, { url: string; exp: number }][]> => (await read(PHOTOS)) ?? [];
export const writePhotos = (v: [string, { url: string; exp: number }][]) => write(PHOTOS, v);
export const clearLocal = () => Promise.all([BOOT, LOGS, PHOTOS, ASK_KEY].map((k) => AsyncStorage.removeItem(k).catch(() => {})));
