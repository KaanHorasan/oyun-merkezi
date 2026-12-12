// Tetris oyun mantığı: arayüzden bağımsız, saf TypeScript.
// Tüm fonksiyonlar state'i değiştirmez, yeni bir state döndürür.

export const COLS = 10;
export const ROWS = 20;

/** Parça yere değdikten sonra kilitlenmeden önce beklenen süre (ms), 1. seviyede. Seviye arttıkça kısalır (getLockDelay). */
export const LOCK_DELAY_MS = 500;
/** Yerdeyken hareket/döndürme ile kilit sayacının en fazla kaç kez sıfırlanabileceği. */
export const MAX_LOCK_RESETS = 15;

export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export const PIECE_TYPES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

/** 0 = boş, 1..7 = PIECE_TYPES indeksi + 1 */
export type Cell = number;
export type Board = Cell[][];

/** x, y: parçanın matrisinin sol üst köşesinin tahtadaki konumu */
export type Piece = { type: PieceType; rot: number; x: number; y: number };

export type Rng = () => number;

/** Arayüzün ses/titreşim çalması için oyunun bıraktığı olay. id her olayda artar. */
export type GameEventKind = 'rotate' | 'hold' | 'lock' | 'clear' | 'tetris' | 'levelup' | 'gameover';
export type GameEvent = {
  id: number;
  kind: GameEventKind;
  /** Bu hamlede silinen satır sayısı */
  lines: number;
  /** Silinen satırların (silinmeden önceki) tahta konumları, yukarıdan aşağıya. Efektler bunları çizer. */
  rows: number[];
  /** `rows` ile aynı sırada, silinen satırların hücre değerleri (renk için) */
  rowCells: Cell[][];
  /** Üst üste kaç hamle satır sildi (bu hamle dahil); satır silinmediyse 0 */
  combo: number;
  /** Bu hamle 4'lü (Tetris) ve bir önceki satır silen hamle de 4'lüydü */
  b2b: boolean;
  /** Parça hızlı düşürmeyle (hard drop) kilitlendi */
  hard: boolean;
};

/** normal: 5 satırda bir seviye, her seviyede ~%8 hızlanma. hardcore: 2 satırda bir seviye, her seviyede %15 hızlanma. */
export type GameMode = 'normal' | 'hardcore';

export type GameState = {
  /** Oyun modu; oyun boyunca değişmez */
  mode: GameMode;
  board: Board;
  current: Piece;
  next: PieceType;
  hold: PieceType | null;
  canHold: boolean;
  bag: PieceType[];
  score: number;
  lines: number;
  level: number;
  gameOver: boolean;
  /** Bu oyunda kilitlenen parça sayısı */
  pieces: number;
  /** Bu oyunda 4 satırı birden temizleme sayısı (görev/başarımlar için kesin sayaç) */
  tetrises: number;
  /** Üst üste satır silen hamle sayısı (satır silmeyen hamle sıfırlar) */
  combo: number;
  /** Son satır silen hamle 4'lü müydü (arka arkaya Tetris için) */
  b2b: boolean;
  /** Yerçekimi için biriken süre (ms) */
  dropAcc: number;
  /** Parça yerdeyken biriken kilit süresi (ms) */
  lockAcc: number;
  /** Kilit sayacı kaç kez sıfırlandı */
  lockResets: number;
  event: GameEvent | null;
};

// ---------- Parça şekilleri ----------

const BASE_SHAPES: Record<PieceType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

function rotateClockwise(m: number[][]): number[][] {
  const n = m.length;
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => m[n - 1 - c][r]));
}

// Her parça için 4 döndürme durumu önceden hesaplanır.
const SHAPES: Record<PieceType, number[][][]> = (() => {
  const result = {} as Record<PieceType, number[][][]>;
  for (const type of PIECE_TYPES) {
    const states = [BASE_SHAPES[type]];
    for (let i = 1; i < 4; i++) states.push(rotateClockwise(states[i - 1]));
    result[type] = states;
  }
  return result;
})();

export function getShape(type: PieceType, rot: number): number[][] {
  return SHAPES[type][((rot % 4) + 4) % 4];
}

export function cellValue(type: PieceType): Cell {
  return PIECE_TYPES.indexOf(type) + 1;
}

/** Parçanın dolu hücreleri: [satır, sütun] */
export function pieceCells(piece: Piece): [number, number][] {
  const shape = getShape(piece.type, piece.rot);
  const cells: [number, number][] = [];
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c]) cells.push([piece.y + r, piece.x + c]);
    }
  }
  return cells;
}

// ---------- Tahta ----------

const emptyRow = (): Cell[] => Array<Cell>(COLS).fill(0);
export const emptyBoard = (): Board => Array.from({ length: ROWS }, emptyRow);

/** Duvara, zemine veya dolu bir hücreye çarpıyor mu? (tahtanın üstü serbest) */
export function collides(board: Board, piece: Piece): boolean {
  for (const [r, c] of pieceCells(piece)) {
    if (c < 0 || c >= COLS || r >= ROWS) return true;
    if (r >= 0 && board[r][c] !== 0) return true;
  }
  return false;
}

// ---------- 7-bag rastgele parça sistemi ----------

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function drawFromBag(bag: PieceType[], rng: Rng): { type: PieceType; bag: PieceType[] } {
  const source = bag.length === 0 ? shuffle(PIECE_TYPES, rng) : bag;
  const [type, ...rest] = source;
  return { type, bag: rest };
}

export function spawnPiece(type: PieceType): Piece {
  const size = BASE_SHAPES[type].length;
  return {
    type,
    rot: 0,
    x: Math.floor((COLS - size) / 2),
    y: type === 'I' ? -1 : 0, // I parçasının dolu satırı matrisin 2. satırı
  };
}

// ---------- Yardımcılar ----------

type EventExtra = Partial<Pick<GameEvent, 'rows' | 'rowCells' | 'combo' | 'b2b' | 'hard'>>;

function withEvent(state: GameState, kind: GameEventKind, lines = 0, extra: EventExtra = {}): GameState {
  return {
    ...state,
    event: {
      id: (state.event?.id ?? 0) + 1,
      kind,
      lines,
      rows: [],
      rowCells: [],
      combo: 0,
      b2b: false,
      hard: false,
      ...extra,
    },
  };
}

/** Parça aşağı inemiyorsa yerde (zeminde veya başka parçanın üstünde) demektir. */
export function isGrounded(state: GameState): boolean {
  return collides(state.board, { ...state.current, y: state.current.y + 1 });
}

/** Hareket/döndürme sonrası parça yerdeyse kilit sayacını sıfırlar (en fazla MAX_LOCK_RESETS kez). */
function afterPlayerMove(state: GameState): GameState {
  if (isGrounded(state) && state.lockResets < MAX_LOCK_RESETS) {
    return { ...state, lockAcc: 0, lockResets: state.lockResets + 1 };
  }
  return state;
}

// ---------- Oyun akışı ----------

export function newGame(rng: Rng = Math.random, mode: GameMode = 'normal'): GameState {
  const first = drawFromBag([], rng);
  const second = drawFromBag(first.bag, rng);
  return {
    mode,
    board: emptyBoard(),
    current: spawnPiece(first.type),
    next: second.type,
    bag: second.bag,
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    gameOver: false,
    pieces: 0,
    tetrises: 0,
    combo: 0,
    b2b: false,
    dropAcc: 0,
    lockAcc: 0,
    lockResets: 0,
    event: null,
  };
}

const LINE_SCORES = [0, 100, 300, 500, 800];

/** Modlara göre seviye ayarları */
export const MODE_CONFIG: Record<GameMode, { linesPerLevel: number; dropFactor: number }> = {
  // Seviye atlamak kolay; her seviyede yerçekimi aralığı 0.92 ile çarpılır (~%8 daha hızlı)
  normal: { linesPerLevel: 5, dropFactor: 0.92 },
  // Her 2 satırda bir seviye; her seviyede yerçekimi aralığı 0.85 ile çarpılır (%15 daha hızlı)
  hardcore: { linesPerLevel: 2, dropFactor: 0.85 },
};

/** Normal moddaki seviye başına satır sayısı (eski kodla uyum için). */
export const LINES_PER_LEVEL = MODE_CONFIG.normal.linesPerLevel;

/** Bir seviye atlamak için gereken satır sayısı (moda göre). */
export function linesPerLevel(mode: GameMode = 'normal'): number {
  return MODE_CONFIG[mode].linesPerLevel;
}

/** Temizlenen toplam satır sayısına göre seviye (1'den başlar). */
export function levelForLines(lines: number, mode: GameMode = 'normal'): number {
  return Math.floor(lines / MODE_CONFIG[mode].linesPerLevel) + 1;
}

/** Hızın en yüksek olduğu (en kısa) yerçekimi aralığı (ms). */
export const MIN_DROP_MS = 50;

/** Seviyeye göre bir satır düşme süresi (ms): 1. seviyede 800, sonra her seviyede moda göre %8 (normal) ya da %15 (hardcore) kısalır, en fazla MIN_DROP_MS'ye iner. */
export function getDropInterval(level: number, mode: GameMode = 'normal'): number {
  return Math.max(MIN_DROP_MS, Math.round(800 * Math.pow(MODE_CONFIG[mode].dropFactor, Math.max(0, level - 1))));
}

/** Kilit gecikmesinin en kısa hâli (ms) */
export const MIN_LOCK_DELAY_MS = 300;

/** Seviyeye göre kilit gecikmesi: 1. seviyede LOCK_DELAY_MS, her seviyede 10 ms kısalır, en az MIN_LOCK_DELAY_MS. */
export function getLockDelay(level: number): number {
  return Math.max(MIN_LOCK_DELAY_MS, LOCK_DELAY_MS - Math.max(0, level - 1) * 10);
}

export function moveHorizontal(state: GameState, dx: number): GameState {
  if (state.gameOver) return state;
  const moved = { ...state.current, x: state.current.x + dx };
  if (collides(state.board, moved)) return state;
  return afterPlayerMove({ ...state, current: moved });
}

// Basitleştirilmiş duvar itmesi (tam SRS değil): dönüş sığmazsa yana/yukarı dener.
const KICKS: [number, number][] = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [-2, 0],
  [2, 0],
  [0, -1],
];

export function rotate(state: GameState, dir: 1 | -1 = 1): GameState {
  if (state.gameOver) return state;
  const rot = (state.current.rot + dir + 4) % 4;
  for (const [dx, dy] of KICKS) {
    const candidate = { ...state.current, rot, x: state.current.x + dx, y: state.current.y + dy };
    if (!collides(state.board, candidate)) {
      return withEvent(afterPlayerMove({ ...state, current: candidate }), 'rotate');
    }
  }
  return state;
}

/** Oyuncunun yumuşak düşürmesi: 1 aşağı iner (+1 puan), asla kilitlemez. */
export function softDrop(state: GameState): GameState {
  if (state.gameOver) return state;
  const moved = { ...state.current, y: state.current.y + 1 };
  if (collides(state.board, moved)) return state;
  return { ...state, current: moved, score: state.score + 1, lockAcc: 0, lockResets: 0 };
}

/**
 * Zamanı ilerletir (dtMs milisaniye). Yerçekimiyle parçayı indirir;
 * parça yerdeyse kilit sayacını işletir ve süre dolunca kilitler.
 */
export function tick(state: GameState, dtMs: number, rng: Rng = Math.random): GameState {
  if (state.gameOver) return state;

  const interval = getDropInterval(state.level, state.mode);
  let current = state.current;
  let dropAcc = state.dropAcc + dtMs;
  let lockAcc = state.lockAcc;
  let lockResets = state.lockResets;

  while (dropAcc >= interval) {
    const moved = { ...current, y: current.y + 1 };
    if (collides(state.board, moved)) {
      dropAcc = interval; // yerde: bir sonraki hamleye hazır bekle
      break;
    }
    current = moved;
    dropAcc -= interval;
    lockAcc = 0;
    lockResets = 0;
  }

  const next: GameState = { ...state, current, dropAcc, lockAcc, lockResets };

  if (isGrounded(next)) {
    const acc = next.lockAcc + dtMs;
    if (acc >= getLockDelay(next.level)) return lockPiece(next, rng);
    return { ...next, lockAcc: acc };
  }
  return { ...next, lockAcc: 0 };
}

/** Parçanın şu an düşeceği en alt konum (hayalet parça). */
export function getGhost(state: GameState): Piece {
  let p = state.current;
  while (!collides(state.board, { ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
  return p;
}

export function hardDrop(state: GameState, rng: Rng = Math.random): GameState {
  if (state.gameOver) return state;
  const ghost = getGhost(state);
  const distance = ghost.y - state.current.y;
  return lockPiece({ ...state, current: ghost, score: state.score + 2 * distance }, rng, true);
}

function resetTimers(state: GameState): GameState {
  return { ...state, dropAcc: 0, lockAcc: 0, lockResets: 0 };
}

export function holdPiece(state: GameState, rng: Rng = Math.random): GameState {
  if (state.gameOver || !state.canHold) return state;

  let swapped: GameState;
  if (state.hold === null) {
    const draw = drawFromBag(state.bag, rng);
    swapped = {
      ...state,
      hold: state.current.type,
      current: spawnPiece(state.next),
      next: draw.type,
      bag: draw.bag,
      canHold: false,
    };
  } else {
    swapped = {
      ...state,
      hold: state.current.type,
      current: spawnPiece(state.hold),
      canHold: false,
    };
  }

  // Doğacak parçanın yeri doluysa (yığın tepeye ulaşmış) oyun biter; parça asla blokların içine girmez.
  if (collides(state.board, swapped.current)) {
    return withEvent(resetTimers({ ...swapped, gameOver: true }), 'gameover');
  }
  return withEvent(resetTimers(swapped), 'hold');
}

/** Parçayı tahtaya yazar, dolu satırları siler, puanı günceller, yeni parça getirir. */
function lockPiece(state: GameState, rng: Rng, hard = false): GameState {
  const board = state.board.map((row) => row.slice());
  let overflow = false;
  for (const [r, c] of pieceCells(state.current)) {
    if (r < 0) overflow = true;
    else board[r][c] = cellValue(state.current.type);
  }
  if (overflow) return withEvent({ ...state, board, gameOver: true }, 'gameover', 0, { hard });

  // Silinecek (dolu) satırlar: efektler bunların yerini ve renklerini kullanır
  const rows: number[] = [];
  const rowCells: Cell[][] = [];
  board.forEach((row, r) => {
    if (row.every((cell) => cell !== 0)) {
      rows.push(r);
      rowCells.push(row.slice());
    }
  });
  const remaining = board.filter((row) => row.some((cell) => cell === 0));
  const cleared = ROWS - remaining.length;
  while (remaining.length < ROWS) remaining.unshift(emptyRow());

  const combo = cleared > 0 ? state.combo + 1 : 0;
  const b2b = cleared === 4 && state.b2b; // bir önceki satır silen hamle de 4'lüydü
  const b2bState = cleared === 4 ? true : cleared > 0 ? false : state.b2b;

  const lines = state.lines + cleared;
  const level = levelForLines(lines, state.mode);
  const score = state.score + LINE_SCORES[cleared] * state.level;

  const piece = spawnPiece(state.next);
  const draw = drawFromBag(state.bag, rng);
  const gameOver = collides(remaining, piece);

  let kind: GameEventKind = 'lock';
  if (cleared === 4) kind = 'tetris';
  else if (cleared > 0) kind = 'clear';
  if (level > state.level) kind = 'levelup';
  if (gameOver) kind = 'gameover';

  return withEvent(
    resetTimers({
      ...state,
      board: remaining,
      current: piece,
      next: draw.type,
      bag: draw.bag,
      canHold: true,
      score,
      lines,
      level,
      gameOver,
      pieces: state.pieces + 1,
      tetrises: state.tetrises + (cleared === 4 ? 1 : 0),
      combo,
      b2b: b2bState,
    }),
    kind,
    cleared,
    { rows, rowCells, combo, b2b, hard },
  );
}
