// Blok Patlatma kuralları: 8x8 tahta, 3'lü el, dolan satır ve sütunlar silinir. React'ten bağımsız.
export const SIZE = 8;

export type Shape = { cells: [number, number][]; w: number; h: number; color: number };
export type State = { board: number[]; tray: (Shape | null)[]; score: number; combo: number; over: boolean; gems?: number };

const PATTERNS = [
  '#', '##', '#/#', '###', '#/#/#', '####', '#/#/#/#', '#####', '#/#/#/#/#',
  '##/##', '###/###', '##/##/##', '###/###/###',
  '#./##', '.#/##', '##/#.', '##/.#',
  '#../###', '..#/###', '###/#..', '###/..#', '#./#./##', '.#/.#/##', '##/#./#.', '##/.#/.#',
  '###/.#.', '.#./###', '#./##/#.', '.#/##/.#',
  '.##/##.', '##./.##', '#./##/.#', '.#/##/#.',
];

function randomShape(rnd: () => number): Shape {
  const rows = PATTERNS[Math.floor(rnd() * PATTERNS.length)].split('/');
  const cells: [number, number][] = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && cells.push([r, c])));
  return { cells, w: rows[0].length, h: rows.length, color: 1 + Math.floor(rnd() * 7) };
}

export const canPlace = (board: number[], s: Shape, r: number, c: number) =>
  s.cells.every(([dr, dc]) => {
    const y = r + dr;
    const x = c + dc;
    return y >= 0 && y < SIZE && x >= 0 && x < SIZE && board[y * SIZE + x] === 0;
  });

const fitsAnywhere = (board: number[], s: Shape) => board.some((_, i) => canPlace(board, s, Math.floor(i / SIZE), i % SIZE));

/** 3 yeni parça; mümkünse en az biri tahtaya sığar. */
function deal(board: number[], rnd: () => number): Shape[] {
  let tray: Shape[] = [];
  for (let i = 0; i < 30; i++) {
    tray = [randomShape(rnd), randomShape(rnd), randomShape(rnd)];
    if (tray.some((s) => fitsAnywhere(board, s))) break;
  }
  return tray;
}

export function newGame(rnd: () => number = Math.random): State {
  const board = Array<number>(SIZE * SIZE).fill(0);
  return { board, tray: deal(board, rnd), score: 0, combo: 0, over: false };
}

/** Tamamen dolu satır ve sütunlardaki karelerin sıraları ve silinen çizgi sayısı. */
export function fullLines(board: number[]) {
  const cells = new Set<number>();
  let lines = 0;
  for (let a = 0; a < SIZE; a++) {
    const row = Array.from({ length: SIZE }, (_, b) => a * SIZE + b);
    const col = Array.from({ length: SIZE }, (_, b) => b * SIZE + a);
    for (const line of [row, col]) {
      if (line.every((i) => board[i] !== 0)) {
        lines++;
        line.forEach((i) => cells.add(i));
      }
    }
  }
  return { cells, lines };
}

export const withShape = (board: number[], s: Shape, r: number, c: number) => {
  const next = board.slice();
  s.cells.forEach(([dr, dc]) => (next[(r + dr) * SIZE + c + dc] = s.color));
  return next;
};

/** Parçayı koyar; geçersiz hamlede null döner. */
export function place(state: State, slot: number, r: number, c: number, rnd: () => number = Math.random) {
  const s = state.tray[slot];
  if (state.over || !s || !canPlace(state.board, s, r, c)) return null;
  const board = withShape(state.board, s, r, c);
  const { cells, lines } = fullLines(board);
  cells.forEach((i) => (board[i] = 0));
  const combo = lines > 0 ? state.combo + 1 : 0;
  // Puan: her kare 1; aynı anda çok çizgi ve art arda silme katlanır
  const score = state.score + s.cells.length + 10 * lines * lines * Math.max(1, combo);
  let tray = state.tray.map((p, i) => (i === slot ? null : p));
  if (tray.every((p) => !p)) tray = deal(board, rnd);
  const over = !tray.some((p) => p && fitsAnywhere(board, p));
  return { state: { board, tray, score, combo, over }, lines };
}
