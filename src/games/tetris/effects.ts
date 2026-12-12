// Tetris efektlerinin planı: bir oyun olayından (satır silme, hızlı düşürme...) ne kadar sallanma, hangi yazılar,
// kaç parçacık ve hangi ek sesler gerektiğini hesaplar. Arayüzden bağımsız, saf TypeScript (testlenebilir).
import type { GameEvent } from './logic';
import { POWER_INFO } from './powers';

/** feedback.ts içindeki SoundName'in bu dosyanın ürettiği alt kümesi */
export type ExtraSoundName = 'harddrop' | 'combo1' | 'combo2' | 'combo3' | 'b2b' | 'powerup' | 'bomb' | 'laser' | 'slow' | 'joker';

export type CalloutTone = 'line' | 'tetris' | 'combo' | 'b2b' | 'level' | 'power';
export type Callout = { text: string; tone: CalloutTone };

export type EffectPlan = {
  /** Tahtanın sallanma şiddeti (piksel). 0 = sallanmaz */
  shake: number;
  /** Silinen her satırdan saçılan parçacık sayısı */
  burstPerRow: number;
  /** Tahtaya yukarıdan dökülen konfeti sayısı (yalnızca 4'lü) */
  confetti: number;
  /** Silinen satırlar parlayıp erir */
  flash: boolean;
  /** Bir güçle (bomba/lazer) yok edilen her hücreden saçılan kıvılcım sayısı */
  cellBurst: number;
  /** Tahtanın üstünde kısa süre görünen yazılar (en önemlisi ilk sırada) */
  callouts: Callout[];
  /** Olayın kendi sesine ek olarak çalınacak sesler; delayMs: olay anından sonra kaç ms beklenir */
  sounds: { name: ExtraSoundName; delayMs: number }[];
};

const LINE_TEXT: Record<number, string> = { 2: 'Çift!', 3: 'Üçlü!' };

export function planEffects(event: GameEvent, level: number): EffectPlan {
  const plan: EffectPlan = { shake: 0, burstPerRow: 0, confetti: 0, flash: false, cellBurst: 0, callouts: [], sounds: [] };
  if (event.kind === 'rotate' || event.kind === 'hold') return plan;

  if (event.hard) {
    plan.shake = 2;
    plan.sounds.push({ name: 'harddrop', delayMs: 0 });
  }

  const lines = event.lines;
  if (lines > 0) {
    plan.flash = true;
    plan.burstPerRow = lines === 4 ? 10 : lines === 3 ? 8 : lines === 2 ? 6 : 4;
    plan.shake = Math.max(plan.shake, lines === 4 ? 11 : lines === 3 ? 7 : lines === 2 ? 5 : 3);
    if (lines === 4) {
      plan.confetti = 40;
      plan.callouts.push({ text: 'Tetris!', tone: 'tetris' });
      if (event.b2b) {
        plan.callouts.push({ text: 'Arka arkaya Tetris!', tone: 'b2b' });
        plan.sounds.push({ name: 'b2b', delayMs: 260 });
      }
    } else if (LINE_TEXT[lines]) {
      plan.callouts.push({ text: LINE_TEXT[lines], tone: 'line' });
    }
  }

  // Güç kullanımı (bomba hazırlama/patlama, yavaşlatma, lazer, joker)
  if (event.used) {
    const name = POWER_INFO[event.used].name;
    if (event.used === 'bomb') {
      if (event.popped.length > 0) {
        plan.shake = Math.max(plan.shake, 10);
        plan.cellBurst = 3;
        plan.callouts.push({ text: 'Bomba!', tone: 'power' });
        plan.sounds.push({ name: 'bomb', delayMs: 0 });
      } else {
        plan.callouts.push({ text: 'Bomba hazır!', tone: 'power' });
        plan.sounds.push({ name: 'powerup', delayMs: 0 });
      }
    } else if (event.used === 'laser') {
      plan.flash = true;
      plan.shake = Math.max(plan.shake, 6);
      plan.cellBurst = 2;
      plan.callouts.push({ text: 'Lazer!', tone: 'power' });
      plan.sounds.push({ name: 'laser', delayMs: 0 });
    } else if (event.used === 'slow') {
      plan.callouts.push({ text: `${name}!`, tone: 'power' });
      plan.sounds.push({ name: 'slow', delayMs: 0 });
    } else {
      plan.callouts.push({ text: `${name}!`, tone: 'power' });
      plan.sounds.push({ name: 'joker', delayMs: 0 });
    }
  }

  // Kazanılan güçler
  if (event.collected.length > 0) {
    const text = event.collected.length === 1 ? `${POWER_INFO[event.collected[0]].name} kazandın!` : `${event.collected.length} güç kazandın!`;
    plan.callouts.push({ text, tone: 'power' });
    plan.sounds.push({ name: 'powerup', delayMs: 180 });
  }
  if (event.overflow > 0) {
    plan.callouts.push({ text: 'Çanta dolu', tone: 'line' });
  }

  if (event.combo >= 2) {
    plan.callouts.push({ text: `Kombo ×${event.combo}`, tone: 'combo' });
    plan.shake += Math.min(event.combo - 1, 4);
    plan.sounds.push({ name: event.combo === 2 ? 'combo1' : event.combo === 3 ? 'combo2' : 'combo3', delayMs: 140 });
  }

  if (event.kind === 'levelup') {
    plan.callouts.push({ text: `Seviye ${level}!`, tone: 'level' });
  }

  return plan;
}
