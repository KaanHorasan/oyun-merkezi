import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { loadJSON, saveJSON } from './storage';

export type Settings = {
  sound: boolean;
  music: boolean;
  /** 0..1 */
  sfxVolume: number;
  /** 0..1 */
  musicVolume: number;
  vibration: boolean;
  ghost: boolean;
  /** Tetris: satır silince parlama, parçacık, konfeti, ekran sallanması ve yazılar */
  effects: boolean;
  /** Tetris: hardcore mod (2 satırda bir seviye, her seviyede %15 hızlanma). Değişince oyun yeniden başlar. */
  tetrisHardcore: boolean;
  /** Tetris: güçlendirmeler (özel bloklar, çanta). Değişince oyun yeniden başlar. */
  tetrisPowerups: boolean;
  showButtons: boolean;
  /** Satranç: seçili taşın yasal karelerini noktalarla göster */
  chessHints: boolean;
  /** Satranç: her hamleden sonra tahtayı sırası gelen oyuncuya doğru çevir */
  chessAutoFlip: boolean;
  /** Satranç: seçili süre ayarının kimliği (games/chess/clock.ts içindeki TIME_PRESETS) */
  chessTime: string;
  /** Satranç: sürenin son 5 saniyesinde her saniye tık sesi/titreşim */
  chessClockWarn: boolean;
  /** Satranç: taşlar yerine kayarak gider (kapalıysa anında yer değiştirir) */
  chessAnimation: boolean;
};

const DEFAULTS: Settings = {
  sound: true,
  music: true,
  sfxVolume: 0.8,
  musicVolume: 0.35,
  vibration: true,
  ghost: true,
  effects: true,
  tetrisHardcore: false,
  tetrisPowerups: true,
  showButtons: true,
  chessHints: true,
  chessAutoFlip: false,
  chessTime: 'none',
  chessClockWarn: true,
  chessAnimation: true,
};
const KEY = 'settings:v1';

let current: Settings = DEFAULTS;
let loaded = false;
/** Kayıtlı ayarlar depodan gerçekten okundu mu (loaded, okuma başlar başlamaz true olur) */
let ready = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

async function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  const saved = await loadJSON<Partial<Settings>>(KEY, {});
  current = { ...DEFAULTS, ...saved };
  ready = true;
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Tüm oyunların paylaştığı ayarlar. */
export function useSettings(): [Settings, (patch: Partial<Settings>) => void] {
  const settings = useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULTS,
  );

  useEffect(() => {
    ensureLoaded();
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    current = { ...current, ...patch };
    emit();
    // Ses çubuğu sürüklenirken saniyede onlarca değişiklik olur; kaydı bekletip tek seferde yaz.
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveJSON(KEY, current), 300);
  }, []);

  return [settings, update];
}

/** Kayıtlı ayarlar depodan okundu mu? Okunmadan ayara bağlı bir şeye (ör. müziği başlatmaya) karar verilmesin. */
export function useSettingsReady(): boolean {
  const isReady = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
  useEffect(() => {
    ensureLoaded();
  }, []);
  return isReady;
}
