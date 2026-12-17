import React, { memo, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

// Keeps a screen alive while another tab is open, so coming back is instant and keeps its place.
// A screen is first built when it is opened, and does no drawing work while hidden.
export const Keep = memo(function Keep({ active, children }: { active: boolean; children: React.ReactNode }) {
  const opened = useRef(false);
  if (active) opened.current = true;
  if (!opened.current) return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, active ? st.on : st.off]}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      {children}
    </View>
  );
}, (a, b) => !a.active && !b.active);

const st = StyleSheet.create({ on: { zIndex: 1 }, off: { opacity: 0, zIndex: 0 } });

// Redraws every few seconds so "5m ago" stays right, only while the screen is showing.
export function useTick(active: boolean, ms = 20000) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!active) return;
    const go = () => bump((x) => x + 1);
    const i = setInterval(go, ms);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') go(); });
    return () => { clearInterval(i); sub.remove(); };
  }, [active, ms]);
}
