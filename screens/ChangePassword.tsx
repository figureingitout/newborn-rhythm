import React, { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { Card, F, tap } from '../lib/ui';

export default function ChangePassword({ t }: any) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const save = async () => {
    if (pw.length < 8) { setMsg('Use at least 8 characters.'); return; }
    if (pw !== pw2) { setMsg('The two passwords do not match.'); return; }
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setPw('');
    setPw2('');
    setOpen(false);
    Alert.alert('Password changed', 'Use your new password the next time you sign in.');
  };

  const field = { backgroundColor: t.bg, color: t.text, borderRadius: 12, padding: 12, marginTop: 8, borderWidth: 1, borderColor: t.line } as const;

  return (
    <Card t={t}>
      <Pressable onPress={() => { tap(); setOpen(!open); setMsg(null); }}>
        <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>Change password</Text>
        <Text style={{ color: t.sub, marginTop: 2 }}>Set a new password for your account</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 6 }}>
          <TextInput value={pw} onChangeText={setPw} placeholder="New password" placeholderTextColor={t.sub} secureTextEntry autoCapitalize="none" autoCorrect={false} style={field} />
          <TextInput value={pw2} onChangeText={setPw2} placeholder="Confirm new password" placeholderTextColor={t.sub} secureTextEntry autoCapitalize="none" autoCorrect={false} style={field} />
          {msg ? <Text style={{ color: '#C0392B', marginTop: 8 }}>{msg}</Text> : null}
          <Pressable disabled={busy} onPress={() => { tap(); save(); }} style={{ backgroundColor: t.accent, padding: 13, borderRadius: 14, alignItems: 'center', marginTop: 12, opacity: busy ? 0.6 : 1 }}>
            <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 16 }}>{busy ? 'Saving...' : 'Save new password'}</Text>
          </Pressable>
        </View>
      ) : null}
    </Card>
  );
}
