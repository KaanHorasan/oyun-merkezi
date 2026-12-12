import { Platform } from 'react-native';
import type { PowerKind } from './powers';

/** Tetris'in neon / siber teması: renkler ve yazı tipi tek yerde. */
export const NEON = {
  bg: '#06060f',
  bgGradient: 'linear-gradient(180deg, #0c0a26 0%, #06060f 48%, #16061f 100%)',
  board: '#04040b',
  panel: 'rgba(12,14,34,0.88)',
  cyan: '#00f0ff',
  magenta: '#ff2d9a',
  violet: '#c15bff',
  amber: '#ffe600',
  pink: '#ff3d71',
  green: '#39ff88',
  danger: '#ff2d55',
  text: '#e8f4ff',
  dim: '#6b7aa8',
  faint: '#3d4670',
  dot: 'rgba(110,140,255,0.22)',
};

/** Sayılar ve etiketler için "dijital ekran" havası veren tek aralıklı yazı tipi (cihazda hazır gelir). */
export const MONO: string =
  Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  }) ?? 'monospace';

/** Güçlendirme renkleri (özel blok halkası, çanta yuvaları, yazılar) */
export const POWER_COLOR: Record<PowerKind, string> = {
  bomb: '#ff5a1f',
  slow: '#6be3ff',
  laser: '#ff2d9a',
  joker: '#f2f2ff',
};
