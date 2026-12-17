import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Publishable (anon) key is safe in the app. Row Level Security protects the data.
const URL = 'https://cpdknajoloyjqbwbbgte.supabase.co';
const KEY = 'sb_publishable_W0yJ3-WEYZPj3Aiqjmo5SQ_LB5eOdpX';

export const supabase = createClient(URL, KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

// Only keep the login fresh while the app is open.
AppState.addEventListener('change', (s) => { if (s === 'active') supabase.auth.startAutoRefresh(); else supabase.auth.stopAutoRefresh(); });

// These read the saved login on the phone, so they do not need a network call.
export const currentUserId = async (): Promise<string | null> => (await supabase.auth.getSession()).data.session?.user.id ?? null;
export const hasSession = async () => !!(await currentUserId());
