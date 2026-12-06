import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  addTrackFromPicker,
  clearMusicError,
  removeTrackFromLibrary,
  selectActiveTrack,
  useMusicLibrary,
} from '@/lib/musicLibrary';
import type { MusicError } from '@/lib/musicLibrary';
import { MAX_FILE_BYTES, MAX_TRACKS } from '@/lib/musicLibraryCore';
import { useSettings } from '@/lib/settings';

const ERROR_TEXT: Record<MusicError, string> = {
  'not-audio': 'Bu bir ses dosyası değil. mp3, m4a ya da wav gibi bir müzik dosyası seç.',
  'too-large': `Dosya çok büyük (en fazla ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} MB).`,
  failed: 'Müzik eklenemedi. Başka bir dosya dene.',
  limit: `En fazla ${MAX_TRACKS} müzik ekleyebilirsin. Önce birini sil.`,
};

function Option({
  selected,
  title,
  hint,
  onPress,
  onRemove,
  confirming,
}: {
  selected: boolean;
  title: string;
  hint?: string;
  onPress: () => void;
  /** Verilmezse silme düğmesi çıkmaz (oyunların kendi müziği silinemez) */
  onRemove?: () => void;
  confirming?: boolean;
}) {
  return (
    <View style={[styles.option, selected && styles.optionSelected]}>
      <Pressable
        style={styles.optionMain}
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
      >
        <View style={[styles.radio, selected && styles.radioSelected]}>{selected && <View style={styles.radioDot} />}</View>
        <View style={{ flex: 1 }}>
          <Text style={styles.optionTitle} numberOfLines={1}>
            {title}
          </Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      </Pressable>
      {onRemove && (
        <Pressable
          style={[styles.remove, confirming && styles.removeConfirm]}
          onPress={onRemove}
          hitSlop={6}
          accessibilityLabel={confirming ? `${title} müziğini sil, onaylamak için tekrar dokun` : `${title} müziğini sil`}
        >
          <Text style={styles.removeText}>{confirming ? 'Sil?' : '✕'}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Ayarlar içinde: arka plan müziği seçimi + kendi müziğini ekleme. */
export default function MusicPicker() {
  const [settings] = useSettings();
  const { tracks, activeId, busy, error } = useMusicLibrary();
  // Silmek için iki dokunuş: ilkinde "Sil?" çıkar, birkaç saniye içinde ikincisi siler (yanlışlıkla silinmesin).
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmId) return;
    const id = setTimeout(() => setConfirmId(null), 3000);
    return () => clearTimeout(id);
  }, [confirmId]);

  // Panel kapanınca eski hata mesajı bir dahaki açılışta görünmesin
  useEffect(() => () => clearMusicError(), []);

  const onRemove = (id: string) => {
    if (confirmId === id) {
      setConfirmId(null);
      void removeTrackFromLibrary(id);
    } else {
      setConfirmId(id);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Arka plan müziği</Text>
      {!settings.music && <Text style={styles.warn}>Müzik kapalı. Çalması için yukarıdan Müzik’i aç.</Text>}

      <Option
        selected={activeId === null}
        title="Oyunun kendi müziği"
        hint="Tetris’te klasik melodi, diğer yerlerde sessiz"
        onPress={() => void selectActiveTrack(null)}
      />
      {tracks.map((t) => (
        <Option
          key={t.id}
          selected={activeId === t.id}
          title={t.name}
          onPress={() => void selectActiveTrack(t.id)}
          onRemove={() => onRemove(t.id)}
          confirming={confirmId === t.id}
        />
      ))}

      <Pressable
        style={[styles.add, busy && styles.addDisabled]}
        disabled={busy}
        onPress={() => void addTrackFromPicker()}
        accessibilityRole="button"
      >
        <Text style={styles.addText}>{busy ? 'Ekleniyor…' : '＋ Müzik ekle'}</Text>
      </Pressable>

      {error ? <Text style={styles.error}>{ERROR_TEXT[error]}</Text> : null}
      <Text style={styles.hint}>
        Seçtiğin müzik ana ekranda ve tüm oyunlarda çalar. Dosya yalnızca bu cihazda saklanır, hiçbir yere gönderilmez.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  heading: { color: '#fff', fontSize: 16, fontWeight: '600' },
  hint: { color: '#888', fontSize: 12, marginTop: 2 },
  warn: { color: '#facc15', fontSize: 12 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#262626',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionSelected: { borderColor: '#2563eb', backgroundColor: '#1f2a44' },
  optionMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 12 },
  optionTitle: { color: '#fff', fontSize: 15 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#666',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: '#2563eb' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#2563eb' },
  remove: {
    minWidth: 34,
    height: 30,
    marginHorizontal: 8,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#333',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeConfirm: { backgroundColor: '#b91c1c' },
  removeText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  add: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2563eb',
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 2,
  },
  addDisabled: { opacity: 0.5 },
  addText: { color: '#93b4ff', fontSize: 15, fontWeight: '600' },
  error: { color: '#f87171', fontSize: 13 },
});
