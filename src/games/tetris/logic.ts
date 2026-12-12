// Tetris oyun mantığı: arayüzden bağımsız, saf TypeScript.
// Tüm fonksiyonlar state'i değiştirmez, yeni bir state döndürür.

import {
  BOMB_POINTS_PER_CELL,
  BOMB_RADIUS,
  LASER_POINTS,
  MAX_POWERS,
  SLOW_FACTOR,
  SLOW_MAX_MS,
  SLOW_MS,
  pickKind,
  rotateMark,
  shouldMark,
} from './powers';
import type { PieceMark, PowerKind } from './powers';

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
export type GameEventKind = 'rotate' | 'hold' | 'lock' | 'clear' | 'tetris' | 'levelup' | 'gameover' | 'power';

/** Bir güçle yok edilen hücre (efektler için) */
export type Popped = { r: number; c: number; cell: Cell };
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
  /** Bu hamlede çantaya giren güçler (özel blokları içeren satır silinince/patlayınca) */
  collected: PowerKind[];
  /** Çanta dolu olduğu için kazanılamayan güç sayısı */
  overflow: number;
  /** Bir güçle (bomba/lazer) yok edilen hücreler */
  popped: Popped[];
  /** Bu hamlede kullanılan/patlayan güç: 'power' olayında kullanılan, kilitlenmede patlayan bomba */
  used: PowerKind | null;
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
  /** Güçlendirmeler açık mı (oyun boyunca değişmez) */
  powerups: boolean;
  /** Tahtadaki özel bloklar: board ile aynı boyutta; null = özel blok yok */
  marks: (PowerKind | null)[][];
  /** Düşen parçadaki özel blok */
  pmark: PieceMark | null;
  /** Tutulan parçadaki özel blok */
  holdMark: PieceMark | null;
  /** Son özel bloktan beri doğan parça sayısı */
  sinceMark: number;
  /** Çanta: kazanılmış, henüz kullanılmamış güçler (en çok MAX_POWERS) */
  powers: PowerKind[];
  /** Yavaşlatmanın kalan süresi (ms) */
  slowMs: number;
  /** Bomba hazır: düşen parça yerleşince patlar */
  armedBomb: boolean;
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

/** Parçadaki özel bloğun tahtadaki konumu [satır, sütun] (parça döndükçe aynı blokta kalır). */
export function markCell(piece: Piece, mark: PieceMark): [number, number] {
  const n = getShape(piece.type, 0).length;
  const [r, c] = rotateMark(mark.r, mark.c, n, piece.rot);
  return [piece.y + r, piece.x + c];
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
const emptyMarkRow = (): (PowerKind | null)[] => Array<PowerKind | null>(COLS).fill(null);
export const emptyMarks = (): (PowerKind | null)[][] => Array.from({ length: ROWS }, emptyMarkRow);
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

/**
 * Yeni parçayı doğurur; güçlendirmeler açıksa bir bloğu özel blok olabilir (rng çağırır).
 * Kapalıyken rng hiç çağrılmaz, böylece klasik oyun aynı rastgelelikle çalışır.
 */
function spawnNext(
  state: Pick<GameState, 'powerups' | 'sinceMark'>,
  type: PieceType,
  rng: Rng,
): { piece: Piece; mark: PieceMark | null; sinceMark: number } {
  const piece = spawnPiece(type);
  if (!state.powerups) return { piece, mark: null, sinceMark: 0 };
  if (!shouldMark(state.sinceMark, rng)) return { piece, mark: null, sinceMark: state.sinceMark + 1 };
  const filled: [number, number][] = [];
  getShape(type, 0).forEach((row, r) => row.forEach((v, c) => v && filled.push([r, c])));
  const [r, c] = filled[Math.min(filled.length - 1, Math.floor(rng() * filled.length))];
  return { piece, mark: { kind: pickKind(rng), r, c }, sinceMark: 0 };
}

// ---------- Yardımcılar ----------

type EventExtra = Partial<Pick<GameEvent, 'rows' | 'rowCells' | 'combo' | 'b2b' | 'hard' | 'collected' | 'overflow' | 'popped' | 'used'>>;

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
      collected: [],
      overflow: 0,
      popped: [],
      used: null,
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

export function newGame(rng: Rng = Math.random, mode: GameMode = 'normal', powerups = false): GameState {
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
    powerups,
    marks: emptyMarks(),
    pmark: null,
    holdMark: null,
    sinceMark: 0,
    powers: [],
    slowMs: 0,
    armedBomb: false,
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

  // Yavaşlatma açıkken parçalar SLOW_FACTOR kat yavaş düşer; süre oyun zamanıyla (duraklatma sayılmaz) azalır
  const interval = Math.round(getDropInterval(state.level, state.mode) * (state.slowMs > 0 ? SLOW_FACTOR : 1));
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

  const next: GameState = { ...state, current, dropAcc, lockAcc, lockResets, slowMs: Math.max(0, state.slowMs - dtMs) };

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
    const spawn = spawnNext(state, state.next, rng);
    swapped = {
      ...state,
      hold: state.current.type,
      holdMark: state.pmark,
      current: spawn.piece,
      pmark: spawn.mark,
      sinceMark: spawn.sinceMark,
      next: draw.type,
      bag: draw.bag,
      canHold: false,
    };
  } else {
    // Tutulan parça özel bloğuyla birlikte geri gelir
    swapped = {
      ...state,
      hold: state.current.type,
      holdMark: state.pmark,
      current: spawnPiece(state.hold),
      pmark: state.holdMark,
      canHold: false,
    };
  }

  // Doğacak parçanın yeri doluysa (yığın tepeye ulaşmış) oyun biter; parça asla blokların içine girmez.
  if (collides(state.board, swapped.current)) {
    return withEvent(resetTimers({ ...swapped, gameOver: true }), 'gameover');
  }
  return withEvent(resetTimers(swapped), 'hold');
}

/** Parçayı tahtaya yazar, bomba hazırsa patlatır, dolu satırları siler, puanı günceller, yeni parça getirir. */
function lockPiece(state: GameState, rng: Rng, hard = false): GameState {
  const board = state.board.map((row) => row.slice());
  const marks = state.marks.map((row) => row.slice());
  const cells = pieceCells(state.current);
  let overflow = false;
  for (const [r, c] of cells) {
    if (r < 0) overflow = true;
    else board[r][c] = cellValue(state.current.type);
  }
  if (overflow) return withEvent({ ...state, board, gameOver: true }, 'gameover', 0, { hard });

  // Düşen parçanın özel bloğu tahtada kalır
  if (state.pmark) {
    const [mr, mc] = markCell(state.current, state.pmark);
    if (mr >= 0 && mr < ROWS && mc >= 0 && mc < COLS) marks[mr][mc] = state.pmark.kind;
  }

  const collected: PowerKind[] = [];
  const popped: Popped[] = [];
  let bombScore = 0;

  // Bomba: parçanın her bloğunun çevresindeki (BOMB_RADIUS) hücreler, parçanın kendisi dahil yok olur
  if (state.armedBomb) {
    const kill = new Set<number>();
    for (const [pr, pc] of cells) {
      for (let dr = -BOMB_RADIUS; dr <= BOMB_RADIUS; dr++) {
        for (let dc = -BOMB_RADIUS; dc <= BOMB_RADIUS; dc++) {
          const r = pr + dr;
          const c = pc + dc;
          if (r >= 0 && r < ROWS && c >= 0 && c < COLS) kill.add(r * COLS + c);
        }
      }
    }
    for (const key of Array.from(kill).sort((x, y) => x - y)) {
      const r = Math.floor(key / COLS);
      const c = key % COLS;
      if (board[r][c] === 0) continue;
      popped.push({ r, c, cell: board[r][c] });
      bombScore += BOMB_POINTS_PER_CELL;
      const m = marks[r][c];
      if (m) collected.push(m);
      board[r][c] = 0;
      marks[r][c] = null;
    }
  }

  // Silinecek (dolu) satırlar: efektler bunların yerini ve renklerini kullanır; satırdaki özel bloklar kazanılır
  const rows: number[] = [];
  const rowCells: Cell[][] = [];
  const keep: number[] = [];
  board.forEach((row, r) => {
    if (row.every((cell) => cell !== 0)) {
      rows.push(r);
      rowCells.push(row.slice());
      for (const m of marks[r]) if (m) collected.push(m);
    } else {
      keep.push(r);
    }
  });
  const remaining = keep.map((r) => board[r]);
  const remainingMarks = keep.map((r) => marks[r]);
  const cleared = ROWS - remaining.length;
  while (remaining.length < ROWS) {
    remaining.unshift(emptyRow());
    remainingMarks.unshift(emptyMarkRow());
  }

  const combo = cleared > 0 ? state.combo + 1 : 0;
  const b2b = cleared === 4 && state.b2b; // bir önceki satır silen hamle de 4'lüydü
  const b2bState = cleared === 4 ? true : cleared > 0 ? false : state.b2b;

  const lines = state.lines + cleared;
  const level = levelForLines(lines, state.mode);
  const score = state.score + LINE_SCORES[cleared] * state.level + bombScore;

  // Kazanılan güçler çantaya girer; yer yoksa kaybolur
  const room = Math.max(0, MAX_POWERS - state.powers.length);
  const gained = collected.slice(0, room);
  const lost = collected.length - gained.length;

  const spawn = spawnNext(state, state.next, rng);
  const draw = drawFromBag(state.bag, rng);
  const gameOver = collides(remaining, spawn.piece);

  let kind: GameEventKind = 'lock';
  if (cleared === 4) kind = 'tetris';
  else if (cleared > 0) kind = 'clear';
  if (level > state.level) kind = 'levelup';
  if (gameOver) kind = 'gameover';

  return withEvent(
    resetTimers({
      ...state,
      board: remaining,
      marks: remainingMarks,
      current: spawn.piece,
      pmark: spawn.mark,
      sinceMark: spawn.sinceMark,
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
      powers: [...state.powers, ...gained],
      armedBomb: false,
    }),
    kind,
    cleared,
    { rows, rowCells, combo, b2b, hard, collected: gained, overflow: lost, popped, used: state.armedBomb ? 'bomb' : null },
  );
}

/**
 * Çantadaki `slot` numaralı gücü kullanır.
 * bomba: düşen parçayı bombalar (yerleşince patlar) · yavaşlat: bir süre yavaş düşer · lazer: en alttaki dolu satırı siler ·
 * joker: düşen parçayı `choice` parçasıyla değiştirir (choice gerekir).
 * Güç kullanılamıyorsa (boş yuva, hazır bomba, boş tahtada lazer, joker seçimi yok) state aynen döner ve güç harcanmaz.
 */
export function activatePower(state: GameState, slot: number, choice?: PieceType): GameState {
  if (state.gameOver || !state.powerups) return state;
  const kind = state.powers[slot];
  if (!kind) return state;
  const rest = state.powers.filter((_, i) => i !== slot);

  if (kind === 'bomb') {
    if (state.armedBomb) return state;
    return withEvent({ ...state, powers: rest, armedBomb: true }, 'power', 0, { used: 'bomb' });
  }

  if (kind === 'slow') {
    return withEvent({ ...state, powers: rest, slowMs: Math.min(SLOW_MAX_MS, state.slowMs + SLOW_MS) }, 'power', 0, { used: 'slow' });
  }

  if (kind === 'joker') {
    if (!choice || !PIECE_TYPES.includes(choice)) return state;
    const piece = spawnPiece(choice);
    const swapped: GameState = resetTimers({ ...state, powers: rest, current: piece, pmark: null });
    if (collides(state.board, piece)) return withEvent({ ...swapped, gameOver: true }, 'gameover');
    return withEvent(swapped, 'power', 0, { used: 'joker' });
  }

  // lazer: en alttaki dolu satırı siler (üstündekiler düşer); satırdaki özel bloklar kazanılır
  let target = -1;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (state.board[r].some((v) => v !== 0)) {
      target = r;
      break;
    }
  }
  if (target < 0) return state;

  const board = state.board.map((row) => row.slice());
  const marks = state.marks.map((row) => row.slice());
  const rowCells = board[target].slice();
  const popped: Popped[] = [];
  const collected: PowerKind[] = [];
  rowCells.forEach((cell, c) => {
    if (cell !== 0) popped.push({ r: target, c, cell });
    const m = marks[target][c];
    if (m) collected.push(m);
  });
  board.splice(target, 1);
  marks.splice(target, 1);
  board.unshift(emptyRow());
  marks.unshift(emptyMarkRow());

  // Üstteki satırlar bir aşağı kaydığı için düşen parça blokların içine girmişse yukarı itilir; sığmazsa oyun biter
  let current = state.current;
  for (let i = 0; i < 4 && collides(board, current); i++) current = { ...current, y: current.y - 1 };

  const room = Math.max(0, MAX_POWERS - rest.length);
  const gained = collected.slice(0, room);
  const next: GameState = resetTimers({
    ...state,
    board,
    marks,
    current,
    powers: [...rest, ...gained],
    score: state.score + LASER_POINTS,
  });
  if (collides(board, current)) return withEvent({ ...next, gameOver: true }, 'gameover');
  return withEvent(next, 'power', 0, {
    used: 'laser',
    rows: [target],
    rowCells: [rowCells],
    popped,
    collected: gained,
    overflow: collected.length - gained.length,
  });
}
