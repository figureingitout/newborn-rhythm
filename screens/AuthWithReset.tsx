import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { F, tap } from '../lib/ui';

export default function AuthWithReset({ t, children }: any) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const reset = () => { setStep('email'); setCode(''); setPw(''); setPw2(''); setMsg(null); setBusy(false); };
  const close = () => { setOpen(false); reset(); };

  const sendCode = async () => {
    const e = email.trim().toLowerCase();
    if (!e.includes('@')) { setMsg('Enter the email you signed up with.'); return; }
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.resetPasswordForEmail(e);
    setBusy(false);
    if (error) {
      // Supabase's built-in mail only reaches the project's own team; everyone else needs custom SMTP switched on.
      setMsg(/not authorized/i.test(error.message) ? 'We could not send an email to that address. Email builtbycommonsense@gmail.com for help.' : error.message);
      return;
    }
    setEmail(e);
    setStep('code');
    setMsg('If that email has an account, a code is on its way. Check your spam folder too.');
  };

  const finish = async () => {
    if (code.trim().length < 6) { setMsg('Enter the code from the email.'); return; }
    if (pw.length < 8) { setMsg('Use at least 8 characters for the new password.'); return; }
    if (pw !== pw2) { setMsg('The two passwords do not match.'); return; }
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.auth.verifyOtp({ email, token: code.trim(), type: 'recovery' });
    if (error) { setBusy(false); setMsg('That code did not work. It may have expired. Go back and request a new one.'); return; }
    const { error: e2 } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    // The code already signed them in, so this screen is gone by now. Only an alert is still visible.
    if (e2) { Alert.alert('Password not changed', `${e2.message} You are signed in, but your old password still applies. To try again, sign out and tap Forgot password.`); return; }
    setOpen(false);
    reset();
    Alert.alert('Password changed', 'You are signed in with your new password.');
  };

  const field = { backgroundColor: t.card, color: t.text, borderRadius: 12, padding: 14, marginTop: 10, borderWidth: 1, borderColor: t.line } as const;
  const btn = { backgroundColor: t.accent, padding: 14, borderRadius: 14, alignItems: 'center', marginTop: 14, opacity: busy ? 0.6 : 1 } as const;

  return (
    <View style={{ flex: 1 }}>
      {children((typed: string) => { setEmail(typed.trim()); setOpen(true); })}
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: t.bg }}>
          <ScrollView contentContainerStyle={{ padding: 22, paddingTop: 70 }} keyboardShouldPersistTaps="handled">
            <Text style={{ color: t.text, fontFamily: F.heavy, fontSize: 26 }}>Reset your password</Text>
            <Text style={{ color: t.sub, marginTop: 6, lineHeight: 20 }}>{step === 'email' ? 'Enter your email and we will send you a code.' : 'Enter the code from the email and choose a new password.'}</Text>
            {step === 'email' ? (
              <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={t.sub} autoCapitalize="none" keyboardType="email-address" autoCorrect={false} style={field} />
            ) : (
              <View>
                <TextInput value={code} onChangeText={setCode} placeholder="Code from email" placeholderTextColor={t.sub} autoCapitalize="none" keyboardType="number-pad" autoCorrect={false} style={field} />
                <TextInput value={pw} onChangeText={setPw} placeholder="New password" placeholderTextColor={t.sub} secureTextEntry autoCapitalize="none" autoCorrect={false} style={field} />
                <TextInput value={pw2} onChangeText={setPw2} placeholder="Confirm new password" placeholderTextColor={t.sub} secureTextEntry autoCapitalize="none" autoCorrect={false} style={field} />
              </View>
            )}
            {msg ? <Text style={{ color: step === 'code' && msg.startsWith('If that') ? t.sub : '#C0392B', marginTop: 12, lineHeight: 20 }}>{msg}</Text> : null}
            <Pressable disabled={busy} onPress={() => { tap(); if (step === 'email') sendCode(); else finish(); }} style={btn}>
              <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 16 }}>{busy ? 'Please wait...' : step === 'email' ? 'Send code' : 'Change password and sign in'}</Text>
            </Pressable>
            {step === 'code' ? (
              <Pressable onPress={() => { tap(); setStep('email'); setMsg(null); }} style={{ alignItems: 'center', marginTop: 16 }}>
                <Text style={{ color: t.accent, fontFamily: F.bold }}>Send a new code</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => { tap(); close(); }} style={{ alignItems: 'center', marginTop: 16 }}>
              <Text style={{ color: t.sub, fontFamily: F.bold }}>Back to sign in</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
