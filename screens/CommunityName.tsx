import React, { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { currentUserId, supabase } from '../lib/supabase';
import { Btn, Card, F, Input, s, tap } from '../lib/ui';

// Parked together with the Community tab, so nothing shows this yet.
// To bring it back, add <CommunityName t={t} /> to a page in screens/Settings.tsx.
export default function CommunityName({ t }: any) {
  const [uname, setUname] = useState('');
  const [curUname, setCurUname] = useState<string | null>(null);
  useEffect(() => {
    currentUserId().then((me) => {
      if (!me) return;
      supabase.from('profiles').select('username').eq('user_id', me).limit(1).then(({ data: p }) => setCurUname(p?.[0]?.username ?? null));
    });
  }, []);
  const saveUname = async (clear?: boolean) => {
    const v = clear ? '' : uname.trim();
    if (v && !/^[A-Za-z0-9_]{3,20}$/.test(v)) return Alert.alert('Username', 'Use 3 to 20 letters, numbers or underscores. No spaces, no email addresses.');
    const { error } = await supabase.rpc('set_username', { new_name: v });
    if (error) {
      if ((error as any).code === '23505') return Alert.alert('Username', 'That username is taken. Try another.');
      return Alert.alert('Error', error.message);
    }
    setCurUname(v || null); setUname(''); tap();
    Alert.alert('Saved', v ? `Community posts will show "${v}".` : 'Community posts will show "Anonymous parent".');
  };
  return (
    <View>
      <Text style={[s.h2, { color: t.text }]}>Community name</Text>
      <Card t={t}>
        <Text style={{ color: t.text, fontFamily: F.bold, marginBottom: 6 }}>{curUname ? `Your username: ${curUname}` : 'No username set (you appear as Anonymous parent)'}</Text>
        <Text style={{ color: t.sub, marginBottom: 10 }}>Optional. Only this name appears on Community posts, never your real name or email. Pick something that does not identify you or your baby.</Text>
        <Input t={t} placeholder="New username (3-20 letters, numbers, _)" autoCapitalize="none" autoCorrect={false} value={uname} onChangeText={setUname} />
        <Btn t={t} label="Save username" onPress={() => saveUname(false)} />
        {curUname ? <View style={{ marginTop: 10 }}><Btn t={t} soft label="Go back to Anonymous" onPress={() => saveUname(true)} /></View> : null}
      </Card>

    </View>
  );
}
