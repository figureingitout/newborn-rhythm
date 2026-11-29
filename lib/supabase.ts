import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Publishable (anon) key is safe in the app. Row Level Security protects the data.
const URL = 'https://cpdknajoloyjqbwbbgte.supabase.co';
const KEY = 'sb_publishable_W0yJ3-WEYZPj3Aiqjmo5SQ_LB5eOdpX';

export const supabase = createClient(URL, KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
