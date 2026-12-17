import React from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, KID_LOOK, usePhoto } from './photo';
import { firstName } from './kids';
import { F, tap } from './ui';

// A tap on a name switches which child the app shows. Hidden with one child.
function KidChip({ t, kid, on, onPress }: any) {
  const uri = usePhoto(kid.photo_path);
  const look = KID_LOOK[kid.sex] ?? null;
  const ring = look?.accent ?? t.accent;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Show ${firstName(kid)}`} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingLeft: 4, paddingRight: 14, borderRadius: 22, backgroundColor: on ? t.card : 'transparent', borderWidth: 1.5, borderColor: on ? ring : t.sub + '44', marginRight: 8 }}>
      <Avatar uri={uri} size={28} t={t} sex={kid.sex} />
      <Text numberOfLines={1} style={{ color: on ? t.text : t.sub, fontFamily: F.bold, fontSize: 15, marginLeft: 7, maxWidth: 120 }}>{firstName(kid)}</Text>
    </Pressable>
  );
}

export function KidBar({ t, kids, kidId, setKid }: any) {
  if (!kids || kids.length < 2) return null;
  return (
    <View style={{ backgroundColor: t.g1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 }}>
        {kids.map((k: any) => <KidChip key={k.id} t={t} kid={k} on={k.id === kidId} onPress={() => { if (k.id !== kidId) { tap(); setKid(k.id); } }} />)}
      </ScrollView>
    </View>
  );
}

// Faint flowers and hearts, or clouds and rockets, behind the header. Drawn on the right so they never sit under text.
const SPOTS = [[0.77, 18, 30, -14], [0.91, 52, 18, 12], [0.65, 42, 15, 8], [0.88, 106, 18, -10], [0.66, 110, 14, 14]];
const SHAPES: Record<string, string[]> = { girl: ['flower', 'heart', 'heart', 'flower', 'heart'], boy: ['cloud', 'rocket', 'rocket', 'cloud', 'rocket'] };
export function Motif({ t, sex }: any) {
  const { width } = useWindowDimensions();
  const look = KID_LOOK[sex];
  if (!look) return null;
  const color = look.accent + (t.dark ? '30' : '2E');
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 160 }}>
      {SPOTS.map(([x, y, size, turn], i) => (
        <Ionicons key={i} name={SHAPES[sex][i] as any} size={size} color={color} style={{ position: 'absolute', left: Math.round(x * width) - size / 2, top: y, transform: [{ rotate: `${turn}deg` }] }} />
      ))}
    </View>
  );
}
