import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import {
  nudgeCustomMusic,
  setCustomSource,
  setCustomVolume,
  setCustomWanted,
} from '@/lib/backgroundMusic';
import { getTrackUri } from '@/lib/musicFiles';
import { useMusicLibrary } from '@/lib/musicLibrary';
import { useSettings, useSettingsReady } from '@/lib/settings';

/**
 * Kullanıcının seçtiği arka plan müziğini ana ekranda ve tüm oyunlarda çaldırır. Ekranda görünen bir şey çizmez.
 * Kök düzende (_layout) bir kez bulunur; ekranlar arası geçişte müzik kesilmez.
 */
export default function BackgroundMusicHost() {
  const [settings] = useSettings();
  const settingsReady = useSettingsReady();
  const { tracks, activeId, loaded } = useMusicLibrary();

  const activeFile = tracks.find((t) => t.id === activeId)?.file ?? null;

  // Seçili müziğin dosya adresini bul ve oynatıcıya ver
  useEffect(() => {
    if (!loaded) return;
    if (!activeFile) {
      setCustomSource(null);
      return;
    }
    let cancelled = false;
    getTrackUri(activeFile)
      .then((uri) => {
        if (!cancelled) setCustomSource(uri);
      })
      .catch(() => {
        if (!cancelled) setCustomSource(null);
      });
    return () => {
      cancelled = true;
    };
  }, [loaded, activeFile]);

  // Çalsın mı: ayarlar okunmuş, Müzik anahtarı açık ve bir müzik seçili
  const wanted = settingsReady && loaded && settings.music && activeFile !== null;
  useEffect(() => {
    setCustomWanted(wanted);
  }, [wanted, activeFile]);

  const { musicVolume } = settings;
  useEffect(() => {
    setCustomVolume(musicVolume);
  }, [musicVolume]);

  // Tarayıcılar sesi ilk dokunuştan önce engelleyebilir: dokunuş/tuşta tekrar dene.
  // Telefonda uygulama arka plandan dönünce müzik duraklamış olabilir: öne gelince tekrar dene.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') nudgeCustomMusic();
    });
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      return () => sub.remove();
    }
    const nudge = () => nudgeCustomMusic();
    document.addEventListener('pointerdown', nudge, true);
    document.addEventListener('keydown', nudge, true);
    return () => {
      sub.remove();
      document.removeEventListener('pointerdown', nudge, true);
      document.removeEventListener('keydown', nudge, true);
    };
  }, []);

  return null;
}
