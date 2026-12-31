import { StyleSheet, Text, View } from 'react-native';
import { useProgress } from '@/lib/progress/progress';
import { UI } from '../tetris/theme';

/** Oyun sonu özeti: rekora uzaklık, kazanılan elmas ve görev ilerlemesi. */
export default function GameOverStats({ game, score, best, gems }: { game: 'blocks' | 'tetris'; score: number; best: number; gems: number }) {
  const { view } = useProgress();
  const quests = view.quests.filter((q) => q.game === game);
  const ach = view.achievements.find((a) => a.game === game && a.tiers.some((t) => t.target > a.value));
  const next = ach?.tiers.find((t) => t.target > ach.value);
  const rows = quests.length
    ? quests.map((q) => ({ label: q.text, value: q.progress, max: q.target }))
    : ach && next
      ? [{ label: `${ach.title}: ${ach.desc.toLocaleLowerCase('tr')}`, value: ach.value, max: next.target }]
      : [];
  return (
    <View style={styles.box}>
      <Text style={styles.head}>{score >= best && score > 0 ? '🏆 Yeni rekor!' : `Rekora ${best - score} puan kaldı`}</Text>
      <Text style={styles.gems}>+{gems} 💎 bu oyunda</Text>
      {rows.map((r) => (
        <View key={r.label} style={{ gap: 4 }}>
          <Text style={styles.label}>
            {r.label} · {Math.min(r.value, r.max)}/{r.max}
          </Text>
          <View style={styles.track}>
            <View style={{ height: 6, backgroundColor: UI.gold, width: `${Math.min(100, (r.value / r.max) * 100)}%` }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '90%', maxWidth: 260, gap: 10 },
  head: { color: UI.goldLight, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  gems: { color: '#67e8f9', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  label: { color: UI.cream, fontSize: 13 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: UI.goldFaint },
});
