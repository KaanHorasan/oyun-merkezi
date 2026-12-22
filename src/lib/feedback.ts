import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { clamp01 } from './volume';

// ---------- Ses ----------

const SOURCES = {
  rotate: require('../../assets/sounds/rotate.wav'),
  hold: require('../../assets/sounds/hold.wav'),
  lock: require('../../assets/sounds/lock.wav'),
  clear: require('../../assets/sounds/clear.wav'),
  tetris: require('../../assets/sounds/tetris.wav'),
  levelup: require('../../assets/sounds/levelup.wav'),
  gameover: require('../../assets/sounds/gameover.wav'),
  harddrop: require('../../assets/sounds/harddrop.wav'),
  combo1: require('../../assets/sounds/combo1.wav'),
  combo2: require('../../assets/sounds/combo2.wav'),
  combo3: require('../../assets/sounds/combo3.wav'),
  b2b: require('../../assets/sounds/b2b.wav'),
  powerup: require('../../assets/sounds/powerup.wav'),
  bomb: require('../../assets/sounds/bomb.wav'),
  laser: require('../../assets/sounds/laser.wav'),
  slow: require('../../assets/sounds/slow.wav'),
  joker: require('../../assets/sounds/joker.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

// Oynatıcılar ilk kullanımda (tarayıcıda/telefonda, sunucuda değil) oluşturulur.
const players: Partial<Record<SoundName, AudioPlayer>> = {};

/** volume: 0..1 (ayarlardaki efekt sesi) */
/**
 * Sesleri çalmadan önce hazırlar (oynatıcıları oluşturup dosyaları yükletir).
 * Yoksa her ses ilk çalındığı anda yüklenir ve oyun o an (ör. ilk satır silmede) takılırdı.
 */
export function preloadSounds(names: readonly SoundName[]) {
  for (const name of names) {
    try {
      if (!players[name]) players[name] = createAudioPlayer(SOURCES[name]);
    } catch {
      // ses hazırlanamazsa oyun etkilenmesin
    }
  }
}

export function playSound(name: SoundName, volume = 1) {
  try {
    let player = players[name];
    if (!player) {
      player = createAudioPlayer(SOURCES[name]);
      players[name] = player;
    }
    player.volume = clamp01(volume);
    player.seekTo(0);
    player.play();
  } catch {
    // ses çalmazsa oyun etkilenmesin
  }
}

// ---------- Müzik (döngüde çalan arka plan) ----------

const MUSIC_SOURCES = {
  tetris: require('../../assets/sounds/music-tetris.wav'),
} as const;

export type MusicName = keyof typeof MUSIC_SOURCES;

const DEFAULT_MUSIC_VOLUME = 0.35;
const musicPlayers: Partial<Record<MusicName, AudioPlayer>> = {};
const musicVolumes: Partial<Record<MusicName, number>> = {};

function getMusic(name: MusicName): AudioPlayer {
  let player = musicPlayers[name];
  if (!player) {
    player = createAudioPlayer(MUSIC_SOURCES[name]);
    player.loop = true;
    player.volume = musicVolumes[name] ?? DEFAULT_MUSIC_VOLUME;
    musicPlayers[name] = player;
  }
  return player;
}

/** Müziği başlatır veya duraklatır. Tarayıcı izin vermezse (kullanıcı henüz dokunmadıysa) sessizce geçer; sonraki dokunuşta tekrar denenir. */
export function setMusic(name: MusicName, on: boolean) {
  try {
    if (!on) {
      musicPlayers[name]?.pause();
      return;
    }
    getMusic(name).play();
  } catch {
    // müzik çalmazsa oyun etkilenmesin
  }
}

/** Müzik ses düzeyi (0..1). Çalıyorsa hemen uygulanır, çalmıyorsa bir sonraki başlatmada kullanılır. */
export function setMusicVolume(name: MusicName, volume: number) {
  try {
    const v = clamp01(volume);
    musicVolumes[name] = v;
    const player = musicPlayers[name];
    if (player) player.volume = v;
  } catch {
    // önemli değil
  }
}

/** Müziği başa sarar (yeni oyun başlarken). */
export function rewindMusic(name: MusicName) {
  try {
    musicPlayers[name]?.seekTo(0);
  } catch {
    // önemli değil
  }
}

// ---------- Titreşim ----------

export type HapticKind = 'select' | 'light' | 'medium' | 'success' | 'error';

const WEB_VIBRATE_MS: Record<HapticKind, number> = { select: 8, light: 12, medium: 25, success: 60, error: 120 };

export function haptic(kind: HapticKind) {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(WEB_VIBRATE_MS[kind]);
      }
      return;
    }
    switch (kind) {
      case 'select':
        Haptics.selectionAsync();
        break;
      case 'light':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'success':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'error':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
    }
  } catch {
    // titreşim yoksa sessizce geç
  }
}
