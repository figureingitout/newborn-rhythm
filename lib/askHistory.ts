import AsyncStorage from '@react-native-async-storage/async-storage';

// Questions asked on this phone and their answers. Kept only on this phone and cleared on sign-out (see lib/local.ts).
export const ASK_KEY = 'nr_asks_v1';
const MAX = 50;
export type Source = { title: string; name: string; url: string };
export type Asked = { id: string; at: string; q: string; a: string; sources?: Source[] };

export async function readAsks(familyId: string): Promise<Asked[]> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(ASK_KEY)) ?? 'null');
    return v && v.familyId === familyId && Array.isArray(v.items) ? v.items : [];
  } catch { return []; }
}
const save = (familyId: string, items: Asked[]) => { AsyncStorage.setItem(ASK_KEY, JSON.stringify({ familyId, items })).catch(() => {}); return items; };

export const addAsk = async (familyId: string, x: Omit<Asked, 'id' | 'at'>) => {
  const at = new Date().toISOString();
  return save(familyId, [{ ...x, at, id: at }, ...(await readAsks(familyId))].slice(0, MAX));
};
export const removeAsk = async (familyId: string, id: string) => save(familyId, (await readAsks(familyId)).filter((x) => x.id !== id));
export const clearAsks = (familyId: string) => save(familyId, []);
