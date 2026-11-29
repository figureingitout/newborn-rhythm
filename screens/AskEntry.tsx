import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Ask from './Ask';
import { Btn, Card, F, tap } from '../lib/ui';

export default function AskEntry({ t, entries, baby, familyId, reload }: any) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable onPress={() => { tap(); setOpen(true); }}>
        <Card t={t} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="chatbubble-ellipses" size={26} color={t.accent} style={{ marginRight: 12 }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.text, fontFamily: F.bold, fontSize: 16 }}>Ask a question</Text>
            <Text style={{ color: t.sub, marginTop: 2 }}>Feeding, sleep, diapers and more</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={t.sub} />
        </Card>
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: t.bg }}>
          <Ask t={t} entries={entries} baby={baby} familyId={familyId} reload={reload} />
          <View style={{ padding: 16 }}><Btn t={t} soft label="Close" onPress={() => setOpen(false)} /></View>
        </View>
      </Modal>
    </View>
  );
}
