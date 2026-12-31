import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onGemGain } from '@/lib/shop';

/** Elmas kazanınca sağ üstte kısa süre görünen bildirim; art arda kazançlar toplanır. */
export default function GemToast() {
  const insets = useSafeAreaInsets();
  const [gain, setGain] = useState({ n: 0, id: 0 });

  useEffect(() => onGemGain((n) => setGain((g) => ({ n: g.n + n, id: g.id + 1 }))), []);
  useEffect(() => {
    if (!gain.n) return;
    const timer = setTimeout(() => setGain((g) => ({ ...g, n: 0 })), 1800);
    return () => clearTimeout(timer);
  }, [gain]);

  if (!gain.n) return null;
  return (
    <View style={[styles.pill, { top: insets.top + 56 }]} accessibilityLiveRegion="polite">
      <Text style={styles.text}>+{gain.n} 💎</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', right: 12, zIndex: 101, pointerEvents: 'none', backgroundColor: '#0b3347', borderColor: '#67e8f9', borderWidth: 1.5, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  text: { color: '#67e8f9', fontSize: 18, fontWeight: '800' },
});
