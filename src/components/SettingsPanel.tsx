import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import MusicPicker from '@/components/MusicPicker';
import VolumeSlider from '@/components/VolumeSlider';
import { playSound } from '@/lib/feedback';
import { useSettings } from '@/lib/settings';

type Props = {
  onClose: () => void;
  /** Oyuna özel seçenekler */
  ghost?: boolean;
  effects?: boolean;
  hardcore?: boolean;
  powerups?: boolean;
  buttons?: boolean;
  chess?: boolean;
};

function Row({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

export default function SettingsPanel({
  onClose,
  ghost = false,
  effects = false,
  hardcore = false,
  powerups = false,
  buttons = false,
  chess = false,
}: Props) {
  const [settings, update] = useSettings();

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>Ayarlar</Text>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Row label="Ses efektleri" value={settings.sound} onChange={(v) => update({ sound: v })} />
        <VolumeSlider
          value={settings.sfxVolume}
          disabled={!settings.sound}
          onChange={(v) => update({ sfxVolume: v })}
          onChangeEnd={(v) => playSound('clear', v)} // bırakınca örnek ses çalar
        />
        <Row label="Müzik" value={settings.music} onChange={(v) => update({ music: v })} />
        <VolumeSlider
          value={settings.musicVolume}
          disabled={!settings.music}
          onChange={(v) => update({ musicVolume: v })}
        />
        <MusicPicker />
        <Row
          label="Titreşim"
          hint={Platform.OS === 'web' ? 'Web’de yalnızca Android Chrome’da çalışır' : undefined}
          value={settings.vibration}
          onChange={(v) => update({ vibration: v })}
        />
        {ghost && (
          <Row
            label="Hayalet parça"
            hint="Parçanın nereye düşeceğini gösterir"
            value={settings.ghost}
            onChange={(v) => update({ ghost: v })}
          />
        )}
        {effects && (
          <Row
            label="Görsel efektler"
            hint="Satır silince parlama, parçacık, ekran sallanması ve yazılar"
            value={settings.effects}
            onChange={(v) => update({ effects: v })}
          />
        )}
        {powerups && (
          <Row
            label="Güçlendirmeler"
            hint="Bazı parçalarda parlayan özel bloklar çıkar; satırını silince Bomba, Yavaşlat, Lazer ya da Joker kazanırsın. Rekor ayrı tutulur. Değiştirip kapatınca oyun yeniden başlar"
            value={settings.tetrisPowerups}
            onChange={(v) => update({ tetrisPowerups: v })}
          />
        )}
        {hardcore && (
          <Row
            label="Hardcore mod"
            hint="Her 2 satırda seviye atlar, her seviyede oyun %15 hızlanır. Rekor ayrı tutulur. Değiştirip kapatınca oyun yeniden başlar"
            value={settings.tetrisHardcore}
            onChange={(v) => update({ tetrisHardcore: v })}
          />
        )}
        {buttons && (
          <Row
            label="Ekran butonları"
            hint="Kapalıyken yalnızca dokunmatik hareketler kullanılır, tahta büyür"
            value={settings.showButtons}
            onChange={(v) => update({ showButtons: v })}
          />
        )}
        {chess && (
          <>
            <Row
              label="Yasal hamle noktaları"
              hint="Taşa dokununca gidebileceği kareleri gösterir"
              value={settings.chessHints}
              onChange={(v) => update({ chessHints: v })}
            />
            <Row
              label="Tahtayı otomatik çevir"
              hint="Her hamleden sonra tahta sırası gelen oyuncuya döner (karşılıklı oynarken)"
              value={settings.chessAutoFlip}
              onChange={(v) => update({ chessAutoFlip: v })}
            />
            <Row
              label="Taş animasyonu"
              hint="Hamlede taşlar yerine kayarak gider"
              value={settings.chessAnimation}
              onChange={(v) => update({ chessAnimation: v })}
            />
            <Row
              label="Son saniye uyarısı"
              hint="Süreli oyunda son 5 saniyede her saniye tık sesi ve titreşim"
              value={settings.chessClockWarn}
              onChange={(v) => update({ chessClockWarn: v })}
            />
          </>
        )}
        </ScrollView>
        <Pressable style={styles.close} onPress={onClose}>
          <Text style={styles.closeText}>Kapat</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 10,
  },
  card: { width: '100%', maxWidth: 380, maxHeight: '100%', backgroundColor: '#1e1e1e', borderRadius: 16, padding: 20, gap: 14 },
  scroll: { flexShrink: 1 },
  scrollContent: { gap: 14 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { color: '#fff', fontSize: 16 },
  hint: { color: '#888', fontSize: 12, marginTop: 2 },
  close: { backgroundColor: '#2563eb', borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  closeText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
