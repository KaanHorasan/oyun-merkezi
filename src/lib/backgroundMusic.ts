// Kullanıcının eklediği arka plan müziğini çalan tek oynatıcı. Uygulamanın her yerinde (ana ekran + tüm oyunlar) aynı müzik sürer.
// Oyunların kendi müzikleri (feedback.ts içindeki setMusic) ayrıdır; kullanıcı kendi müziğini seçince onlar susturulur.
import { createAudioPlayer } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';
import { clamp01 } from './volume';

let player: AudioPlayer | null = null;
let currentUri: string | null = null;
let wanted = false;
let volume = 0.35;

/** Çalınacak dosyanın adresi; null = oynatıcıyı kapat. */
export function setCustomSource(uri: string | null) {
  try {
    if (uri === currentUri) return;
    currentUri = uri;
    if (!uri) {
      player?.remove();
      player = null;
      return;
    }
    if (!player) {
      player = createAudioPlayer({ uri });
    } else {
      player.replace({ uri });
    }
    player.loop = true;
    player.volume = volume;
    if (wanted) player.play();
  } catch {
    // müzik çalmazsa uygulama etkilenmesin
  }
}

/** Çalsın mı? (Ayarlardaki Müzik anahtarı açık ve bir müzik seçili) */
export function setCustomWanted(on: boolean) {
  wanted = on;
  try {
    if (!player) return;
    if (on) player.play();
    else player.pause();
  } catch {
    // önemli değil
  }
}

/** 0..1 */
export function setCustomVolume(v: number) {
  volume = clamp01(v);
  try {
    if (player) player.volume = volume;
  } catch {
    // önemli değil
  }
}

/** Tarayıcı sesi ilk dokunuştan önce engellemiş olabilir; çalması gerekiyorsa tekrar dener. */
export function nudgeCustomMusic() {
  try {
    if (wanted && player && !player.playing) player.play();
  } catch {
    // önemli değil
  }
}
