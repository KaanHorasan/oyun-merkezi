import type { Cell, PieceType } from './logic';
import { PIECE_TYPES } from './logic';

/** Değerli taş renkleri: I akuamarin, O kehribar, T ametist, S zümrüt, Z yakut, J safir, L oltu (turuncu). */
export const COLORS: Record<PieceType, string> = {
  I: '#35d0e0',
  O: '#f6c445',
  T: '#a35bd6',
  S: '#3ecf8e',
  Z: '#e0485e',
  J: '#4a6fe3',
  L: '#f08a3c',
};

/** Tahtadaki hücre değerinin (1..7) rengi; boş hücre için beyaz. */
export function colorOfCell(cell: Cell): string {
  const type = PIECE_TYPES[cell - 1];
  return type ? COLORS[type] : '#ffffff';
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** '#rrggbb' rengini verilen saydamlıkla (0..1) 'rgba(r,g,b,a)' yapar. Geçersiz renkte beyaz döner. */
export function rgba(hex: string, alpha: number): string {
  const a = Math.min(1, Math.max(0, alpha));
  const c = parseHex(hex);
  return c ? `rgba(${c[0]},${c[1]},${c[2]},${a})` : `rgba(255,255,255,${a})`;
}

/** İki rengi karıştırır: t=0 → a, t=1 → b (t 0..1'e kırpılır). Geçersiz girdide a'yı döndürür. */
export function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return a;
  const k = Math.min(1, Math.max(0, t));
  const ch = (i: number) => Math.round(ca[i] + (cb[i] - ca[i]) * k);
  return '#' + [ch(0), ch(1), ch(2)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Rengi beyaza doğru açar (t: 0..1). */
export const lighten = (hex: string, t: number) => mix(hex, '#ffffff', t);
/** Rengi siyaha doğru koyulaştırır (t: 0..1). */
export const darken = (hex: string, t: number) => mix(hex, '#000000', t);

/** Parlama için boxShadow metni: kenarın dışına yayılan renkli ışık. */
export function glow(color: string, radius: number, alpha = 0.6): string {
  return `0 0 ${Math.round(radius)}px ${rgba(color, alpha)}`;
}

/**
 * Kesilmiş taş görünümü için iki gradyan: dış gövde (sol üstten sağ alta açıktan koyuya)
 * ve iç "tablo" yüzeyi (ters yönde), böylece taş ışığı yakalıyor gibi görünür.
 */
export function gemGradients(color: string): { body: string; table: string } {
  return {
    body: `linear-gradient(135deg, ${lighten(color, 0.55)} 0%, ${color} 45%, ${darken(color, 0.48)} 100%)`,
    table: `linear-gradient(315deg, ${lighten(color, 0.42)} 0%, ${color} 55%, ${darken(color, 0.3)} 100%)`,
  };
}
