import type { Cell, PieceType } from './logic';
import { PIECE_TYPES } from './logic';

/** Neon parça renkleri (tahta, efektler ve yan paneller aynı renkleri kullanır) */
export const COLORS: Record<PieceType, string> = {
  I: '#00f0ff',
  O: '#ffe600',
  T: '#c15bff',
  S: '#39ff88',
  Z: '#ff3d71',
  J: '#4d7cff',
  L: '#ff9a1f',
};

/** Tahtadaki hücre değerinin (1..7) rengi; boş hücre için beyaz. */
export function colorOfCell(cell: Cell): string {
  const type = PIECE_TYPES[cell - 1];
  return type ? COLORS[type] : '#ffffff';
}

/** '#rrggbb' rengini verilen saydamlıkla (0..1) 'rgba(r,g,b,a)' yapar. Geçersiz renkte beyaz döner. */
export function rgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(255,255,255,${Math.min(1, Math.max(0, alpha))})`;
  const n = parseInt(m[1], 16);
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Parlama için boxShadow metni: kenarın dışına yayılan renkli ışık. */
export function glow(color: string, radius: number, alpha = 0.6): string {
  return `0 0 ${Math.round(radius)}px ${rgba(color, alpha)}`;
}
