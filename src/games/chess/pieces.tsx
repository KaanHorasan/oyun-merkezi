import { useShop } from '@/lib/shop';
import type { ReactElement } from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { WHITE, pieceColor, pieceType } from './engine/types';
import { LINE_WIDTH, OUTLINE_WIDTH, PIECE_THEMES, SHAPES } from './pieceShapes';
import type { PieceKind } from './pieceShapes';

const KINDS: PieceKind[] = ['p', 'n', 'b', 'r', 'q', 'k'];

/** Taş kodundan (types.ts) çizim türü ve tarafı */
export const kindOf = (piece: number): PieceKind => KINDS[pieceType(piece) - 1];
export const sideOf = (piece: number): 'w' | 'b' => (pieceColor(piece) === WHITE ? 'w' : 'b');

const SKINS: Record<string, typeof PIECE_THEMES> = {
  glass: { w: { body: '#d9f4ffcc', outline: '#2b6f8f', detail: '#2b6f8f' }, b: { body: '#1f4d66cc', outline: '#bfeaff', detail: '#bfeaff' } },
  pixel: { w: { body: '#f4f1d0', outline: '#000000', detail: '#000000' }, b: { body: '#3d6b35', outline: '#000000', detail: '#d8f0a8' } },
  gold: { w: { body: '#ffe08a', outline: '#7a5200', detail: '#7a5200' }, b: { body: '#3a2a10', outline: '#ffd76a', detail: '#ffd76a' } },
  candy: { w: { body: '#ffe3f1', outline: '#a32a68', detail: '#a32a68' }, b: { body: '#7b3fb5', outline: '#2c0f4a', detail: '#f1dcff' } },
  neon: { w: { body: '#0f333d', outline: '#4ff3ff', detail: '#4ff3ff' }, b: { body: '#3a1036', outline: '#ff4fd8', detail: '#ff4fd8' } },
};

function shapesOf(kind: PieceKind, side: 'w' | 'b', skin: string): ReactElement[] {
  const th = (SKINS[skin] ?? PIECE_THEMES)[side];
  return SHAPES[kind].map((s, i) => {
    const style =
      s.paint === 'body'
        ? { fill: th.body, stroke: th.outline, strokeWidth: OUTLINE_WIDTH, strokeLinejoin: 'round' as const }
        : s.paint === 'line'
          ? { fill: 'none', stroke: th.detail, strokeWidth: LINE_WIDTH, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
          : { fill: th.detail };
    return s.t === 'path' ? <Path key={i} d={s.d} {...style} /> : <Circle key={i} cx={s.cx} cy={s.cy} r={s.r} {...style} />;
  });
}

/** Başka bir Svg'nin içine yerleştirilen taş (tahta çiziminde kullanılır) */
export function PieceInSvg({ piece, x, y, size }: { piece: number; x: number; y: number; size: number }) {
  const { skin } = useShop();
  return <G transform={`translate(${x} ${y}) scale(${size / 45})`}>{shapesOf(kindOf(piece), sideOf(piece), skin)}</G>;
}

/** Tek başına küçük taş simgesi (alınan taşlar, terfi seçicisi) */
export function PieceIcon({ piece, size }: { piece: number; size: number }) {
  const { skin } = useShop();
  return (
    <Svg width={size} height={size} viewBox="0 0 45 45">
      {shapesOf(kindOf(piece), sideOf(piece), skin)}
    </Svg>
  );
}
