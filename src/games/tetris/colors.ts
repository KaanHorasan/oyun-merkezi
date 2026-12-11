import type { Cell, PieceType } from './logic';
import { PIECE_TYPES } from './logic';

/** Parça renkleri (tahta, efektler ve yan paneller aynı renkleri kullanır) */
export const COLORS: Record<PieceType, string> = {
  I: '#22d3ee',
  O: '#facc15',
  T: '#a855f7',
  S: '#4ade80',
  Z: '#f87171',
  J: '#60a5fa',
  L: '#fb923c',
};

/** Tahtadaki hücre değerinin (1..7) rengi; boş hücre için beyaz. */
export function colorOfCell(cell: Cell): string {
  const type = PIECE_TYPES[cell - 1];
  return type ? COLORS[type] : '#ffffff';
}
