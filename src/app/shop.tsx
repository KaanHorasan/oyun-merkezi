import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GemCell } from '@/games/tetris/GemCell';
import { buyOrEquip, isOwned, ITEMS, THEMES, useShop } from '@/lib/shop';
import type { Item, Kind } from '@/lib/shop';

const SECTIONS: [Kind, string][] = [['skin', 'BLOK GÖRÜNÜMLERİ (Tetris + Blok Patlatma)'], ['theme', 'TEMALAR (Blok Patlatma)'], ['anim', 'SİLME ANİMASYONLARI (Blok Patlatma)']];
const ANIM_ICON: Record<string, string> = { fade: '🌫️', burst: '💥', spin: '🌪️' };

export default function Shop() {
  const shop = useShop();
  const [confirm, setConfirm] = useState<string | null>(null);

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
            <Text style={styles.section}>{label}</Text>
            {ITEMS.filter((i) => i.kind === kind).map((item) => {
              const owned = isOwned(shop, item);
              const on = shop[kind] === item.id;
              const poor = !owned && shop.gems < item.price;
              return (
                <View key={item.id} style={[styles.card, styles.row]}>
                  {kind === 'skin' ? <GemCell color="#c2439a" size={32} kind="locked" withGlow={false} skin={item.id} /> : null}
                  {kind === 'theme' ? <View style={{ width: 32, height: 32, borderRadius: 8, borderWidth: 3, backgroundColor: THEMES[item.id]?.board ?? '#1d1236', borderColor: THEMES[item.id]?.accent ?? '#d9a441' }} /> : null}
                  {kind === 'anim' ? <Text style={{ fontSize: 26 }}>{ANIM_ICON[item.id]}</Text> : null}
                  <Text style={styles.name}>{item.name}</Text>
                  <Pressable disabled={on || poor} onPress={() => press(item)} style={[styles.button, (on || poor) && { opacity: 0.45 }]}>
                    <Text style={styles.buttonText}>{on ? 'Seçili' : owned ? 'Kullan' : confirm === item.id ? 'Onayla' : `💎 ${item.price}`}</Text>
                  </Pressable>
                </View>
              );
            })}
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
  card: { backgroundColor: '#1a2030', borderRadius: 14, padding: 12 },
  name: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700' },
  button: { backgroundColor: '#3b82f6', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  buttonText: { color: '#fff', fontWeight: '800' },
});
