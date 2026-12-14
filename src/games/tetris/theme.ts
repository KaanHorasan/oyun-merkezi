import { Platform } from 'react-native';
import type { PowerKind } from './powers';

/**
 * Tetris'in "saray mücevheri" teması: gece moru zemin, altın işleme, değerli taş bloklar.
 * (Renkler, yazı tipleri ve ölçüler tek yerde.)
 */
export const UI = {
  bg: '#0d0a1c',
  bgGradient: 'linear-gradient(165deg, #1d1140 0%, #0d0a1c 50%, #06161f 100%)',
  board: '#0a0716',
  frameFill: '#160d2c',
  panel: 'rgba(34,21,62,0.82)',
  gold: '#e3b24d',
  goldLight: '#ffe29a',
  goldDim: 'rgba(227,178,77,0.38)',
  goldFaint: 'rgba(227,178,77,0.16)',
  cream: '#f6ecd6',
  dim: '#a99bc4',
  faint: '#5b4f78',
  ruby: '#ff4d5e',
  amethyst: '#c77dff',
  aqua: '#7fe3ff',
  emerald: '#3ecf8e',
  coral: '#ff6b7a',
};

/** Başlıklar için klasik serif yazı tipi (cihazda hazır gelir, ek dosya yok). */
export const SERIF: string =
  Platform.select({
    ios: 'Georgia',
    android: 'serif',
    default: 'Georgia, "Times New Roman", serif',
  }) ?? 'serif';

/** Güç harfleri için tek aralıklı yazı tipi. */
export const MONO: string =
  Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  }) ?? 'monospace';

/** Güçlendirme renkleri (özel blok halkası, çanta yuvaları, yazılar) */
export const POWER_COLOR: Record<PowerKind, string> = {
  bomb: '#ff6a3d',
  slow: '#7fe3ff',
  laser: '#ff5fa8',
  joker: '#fff1c1',
};
