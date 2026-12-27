import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ClearFx from '@/games/blocks/ClearFx';
import { GemCell } from '@/games/tetris/GemCell';
import { buyOrEquip, isOwned, ITEMS, THEMES, useShop } from '@/lib/shop';
import type { Item, Kind } from '@/lib/shop';

const SECTIONS: [Kind, string][] = [['skin', 'BLOK GÖRÜNÜMLERİ (tüm oyunlar)'], ['theme', 'TEMALAR (tüm oyunlar)'], ['anim', 'SİLME ANİMASYONLARI (tüm oyunlar)']];
const ANIM_ICON: Record<string, string> = { fade: '🌫️', burst: '💥', spin: '🌪️', rise: '🎈', fall: '🍂', flip: '🤸', shatter: '✨' };

export default function Shop() {
  const shop = useShop();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [demo, setDemo] = useState({ id: '', n: 0 });

  const press = (item: Item) => {
    // Harcamadan önce ikinci dokunuşla onay
    if (!isOwned(shop, item) && confirm !== item.id) return setConfirm(item.id);
    buyOrEquip(item);
    setConfirm(null);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.row}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={10}>
          <Text style={styles.dim}>‹ Geri</Text>
        </Pressable>
        <Text style={styles.title}>Mağaza</Text>
        <Text style={styles.gems}>💎 {shop.gems}</Text>
      </View>
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
        <Text style={styles.dim}>Elmas kazan: görev ve başarım ödüllerini al (her 10 altın = 1 elmas) veya Blok Patlatma’da aynı anda 2+ çizgi sil.</Text>
        {SECTIONS.map(([kind, label]) => (
          <View key={kind} style={{ gap: 8 }}>
            <Text style={styles.section}>
              {label} · {ITEMS.filter((i) => i.kind === kind && isOwned(shop, i)).length}/{ITEMS.filter((i) => i.kind === kind).length}
            </Text>
            <View style={styles.grid}>
              {[...ITEMS.filter((i) => i.kind === kind)].sort((a, b) => a.price - b.price).map((item) => {
                const owned = isOwned(shop, item);
                const on = shop[kind] === item.id;
                const poor = !owned && shop.gems < item.price;
                const t = THEMES[item.id] ?? { board: '#1d1236', accent: '#d9a441', light: '#dfe6f5', dark: '#6b7fb0' };
                return (
                  <View key={item.id} style={[styles.card, on && { borderColor: '#67e8f9' }]}>
                    {kind === 'skin' ? (
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        {['#c2439a', '#2f8fd6', '#35a86b'].map((c) => (
                          <GemCell key={c} color={c} size={28} kind="locked" withGlow={false} skin={item.id} />
                        ))}
                      </View>
                    ) : null}
                    {kind === 'theme' ? (
                      <View style={{ width: 64, height: 40, flexDirection: 'row', flexWrap: 'wrap', borderWidth: 3, borderRadius: 8, overflow: 'hidden', borderColor: t.accent, backgroundColor: t.board }}>
                        {[t.light, t.dark, t.board, t.accent, t.dark, t.light, t.accent, t.board].map((c, i) => (
                          <View key={i} style={{ width: '25%', height: '50%', backgroundColor: c }} />
                        ))}
                      </View>
                    ) : null}
                    {kind === 'anim' ? (
                      <Pressable onPress={() => setDemo({ id: item.id, n: demo.n + 1 })} style={{ alignItems: 'center' }}>
                        <Text style={{ fontSize: 28 }}>{ANIM_ICON[item.id]}</Text>
                        <Text style={styles.dim}>▶ Önizle</Text>
                        {demo.id === item.id ? (
                          <ClearFx key={demo.n} anim={item.id} x={24} y={4} size={30}>
                            <View style={{ flex: 1, borderRadius: 6, backgroundColor: '#67e8f9' }} />
                          </ClearFx>
                        ) : null}
                      </Pressable>
                    ) : null}
                    <Text style={styles.name}>{item.name}</Text>
                    <Pressable disabled={on || poor} onPress={() => press(item)} style={[styles.button, (on || poor) && { opacity: 0.45 }]}>
                      <Text style={styles.buttonText}>{on ? 'Seçili' : owned ? 'Kullan' : confirm === item.id ? 'Onayla' : `💎 ${item.price}`}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f1420', paddingHorizontal: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { color: '#fff', fontSize: 22, fontWeight: '800' },
  gems: { color: '#67e8f9', fontSize: 16, fontWeight: '800' },
  dim: { color: '#9aa4bd', fontSize: 14 },
  section: { color: '#9aa4bd', fontSize: 12, fontWeight: '800', marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '47%', flexGrow: 1, alignItems: 'center', gap: 8, backgroundColor: '#1a2030', borderRadius: 14, padding: 12, borderWidth: 2, borderColor: 'transparent' },
  name: { color: '#fff', fontSize: 16, fontWeight: '700' },
  button: { backgroundColor: '#3b82f6', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  buttonText: { color: '#fff', fontWeight: '800' },
});
