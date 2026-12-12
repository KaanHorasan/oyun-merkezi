// Çalıştırma: npx tsx src/games/tetris/logic.test.ts
import {
  COLS, ROWS, PIECE_TYPES, collides, drawFromBag, getShape, hardDrop, holdPiece,
  moveHorizontal, newGame, rotate, spawnPiece, tick, cellValue, getGhost, getDropInterval,
  LOCK_DELAY_MS, MAX_LOCK_RESETS, LINES_PER_LEVEL, MIN_DROP_MS, MIN_LOCK_DELAY_MS, getLockDelay, levelForLines, MODE_CONFIG, linesPerLevel, activatePower, markCell, emptyMarks,
  type GameState, type PieceType,
} from './logic';
import { MAX_POWERS, SLOW_FACTOR, SLOW_MAX_MS, SLOW_MS, pickKind, rotateMark, shouldMark } from './powers';
import type { PowerKind } from './powers';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error('BAŞARISIZ: ' + name);
  passed++;
  console.log('✓ ' + name);
}

// 1) 7-bag: her 7 parçada her tür tam bir kez
{
  let bag: PieceType[] = [];
  const drawn: PieceType[] = [];
  for (let i = 0; i < 28; i++) {
    const d = drawFromBag(bag, Math.random);
    drawn.push(d.type);
    bag = d.bag;
  }
  let ok = true;
  for (let i = 0; i < 28; i += 7) {
    ok = ok && new Set(drawn.slice(i, i + 7)).size === 7;
  }
  check('7-bag: her 7 parçada 7 farklı tür', ok);
}

// 2) 4 kez döndürünce başa dönülür, her parçada 4 hücre var
{
  let ok = true;
  for (const t of PIECE_TYPES) {
    ok = ok && JSON.stringify(getShape(t, 0)) === JSON.stringify(getShape(t, 4));
    for (let r = 0; r < 4; r++) ok = ok && getShape(t, r).flat().filter(Boolean).length === 4;
  }
  check('Döndürme: 4 dönüş = başlangıç, parça başına 4 hücre', ok);
}

// 3) Duvar çarpışması
{
  let s = newGame();
  for (let i = 0; i < 20; i++) s = moveHorizontal(s, -1);
  const leftX = s.current.x;
  s = moveHorizontal(s, -1);
  check('Sol duvardan öteye geçilmez', s.current.x === leftX);
  for (let i = 0; i < 20; i++) s = moveHorizontal(s, 1);
  const rightX = s.current.x;
  s = moveHorizontal(s, 1);
  check('Sağ duvardan öteye geçilmez', s.current.x === rightX);
  check('Duvara dayalı konum çarpışma sayılmaz', !collides(s.board, s.current));
}

// 4) Tek satır silme
{
  let s: GameState = newGame();
  s.board[ROWS - 1] = Array(COLS).fill(1).map((v, c) => (c < 4 ? 0 : v));
  s = { ...s, current: { ...spawnPiece('I'), x: 0 }, next: 'O' };
  s = hardDrop(s);
  check('1 satır silinir', s.lines === 1);
  check('Satır silme puanı en az 100', s.score >= 100);
  check('Silinince tahta boş kalır', s.board.every((row) => row.every((c) => c === 0)));
}

// 5) 4 satır birden (Tetris)
{
  let s: GameState = newGame();
  for (let r = ROWS - 4; r < ROWS; r++) s.board[r] = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  let piece = spawnPiece('I');
  piece = { ...piece, rot: 1, x: -2 }; // dikey I, en sol sütunda
  s = hardDrop({ ...s, current: piece, next: 'O' });
  check('Dikey I ile 4 satır silinir', s.lines === 4);
  check('4 satır puanı en az 800', s.score >= 800);
}

// 6) Seviye atlama
{
  let s: GameState = newGame();
  s = { ...s, lines: LINES_PER_LEVEL - 1 };
  s.board[ROWS - 1] = Array(COLS).fill(1).map((v, c) => (c < 4 ? 0 : v));
  s = hardDrop({ ...s, current: { ...spawnPiece('I'), x: 0 }, next: 'O' });
  check(LINES_PER_LEVEL + '. satırda seviye 2 olur', s.level === 2 && s.event?.kind === 'levelup');
}

// 6b) Seviye sistemi: seviye atlamak kolay, her seviye biraz daha zor
{
  check('Her seviye için 5 satır yeter', LINES_PER_LEVEL === 5);
  check('Satırdan seviye: 0-4 -> 1, 5-9 -> 2, 10 -> 3', levelForLines(0) === 1 && levelForLines(4) === 1 && levelForLines(5) === 2 && levelForLines(9) === 2 && levelForLines(10) === 3);
  check('1. seviyede düşme aralığı 800 ms, kilit gecikmesi LOCK_DELAY_MS', getDropInterval(1) === 800 && getLockDelay(1) === LOCK_DELAY_MS);

  let strictlyFaster = true;
  let neverSlowerLock = true;
  for (let l = 2; l <= 30; l++) {
    if (getDropInterval(l) > getDropInterval(l - 1)) strictlyFaster = false;
    if (getDropInterval(l - 1) > MIN_DROP_MS && getDropInterval(l) >= getDropInterval(l - 1)) strictlyFaster = false;
    if (getLockDelay(l) > getLockDelay(l - 1)) neverSlowerLock = false;
  }
  check('Her seviyede düşme aralığı kısalır (sınıra kadar)', strictlyFaster);
  check('Kilit gecikmesi hiçbir seviyede uzamaz', neverSlowerLock);
  check('Her seviye bir öncekinden yalnızca biraz hızlı (en fazla %12)', [2, 3, 5, 8, 12].every((l) => getDropInterval(l) >= getDropInterval(l - 1) * 0.88));
  check('Çok yüksek seviyede alt sınırlara iner, altına düşmez', getDropInterval(200) === MIN_DROP_MS && getLockDelay(200) === MIN_LOCK_DELAY_MS);
  check('Seviye 10 hâlâ oynanabilir (200 ms\'den yavaş)', getDropInterval(10) > 200);

  // Seviye arttıkça kilit gecikmesi gerçekten kısalır: 11. seviyede 1. seviyedeki süre kilitlemez/yeter
  let hi: GameState = { ...newGame(), level: 11 };
  hi = { ...hi, current: getGhost(hi) };
  hi = tick(hi, getLockDelay(11) - 20);
  check('Yüksek seviyede kilit gecikmesi dolmadan kilitlenmez', hi.board.every((r) => r.every((c) => c === 0)));
  hi = tick(hi, 40);
  check('Yüksek seviyede kısalan gecikme dolunca kilitlenir (LOCK_DELAY_MS beklemeden)', getLockDelay(11) < LOCK_DELAY_MS && hi.board.some((r) => r.some((c) => c !== 0)));

  // Bir hamlede iki seviye birden atlanabilir (4 satır, 3 -> 7 satır: 2. seviye); olay yine levelup
  let two: GameState = { ...newGame(), lines: 3 };
  for (let r = ROWS - 4; r < ROWS; r++) two.board[r] = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  two = hardDrop({ ...two, current: { ...spawnPiece('I'), rot: 1, x: -2 }, next: 'O' });
  check('4 satırla seviye atlanınca seviye doğru hesaplanır', two.lines === 7 && two.level === 2 && two.event?.kind === 'levelup' && two.event.lines === 4);
}

// 6c) Hardcore mod: 2 satırda bir seviye, her seviyede %15 hızlanma
{
  check('Hardcore ayarları: 2 satır, %15 hızlanma', MODE_CONFIG.hardcore.linesPerLevel === 2 && MODE_CONFIG.hardcore.dropFactor === 0.85);
  check('Normal mod ayarları değişmedi: 5 satır, %8', MODE_CONFIG.normal.linesPerLevel === 5 && MODE_CONFIG.normal.dropFactor === 0.92 && linesPerLevel() === 5);
  check('Hardcore: satırdan seviye 0-1 -> 1, 2-3 -> 2, 4 -> 3', levelForLines(0, 'hardcore') === 1 && levelForLines(1, 'hardcore') === 1 && levelForLines(2, 'hardcore') === 2 && levelForLines(3, 'hardcore') === 2 && levelForLines(4, 'hardcore') === 3);
  check('Hardcore: 1. seviye normalle aynı hızda (800 ms)', getDropInterval(1, 'hardcore') === 800 && getDropInterval(1) === 800);
  check('Hardcore: 2. seviyede 680 ms (%15 daha hızlı)', getDropInterval(2, 'hardcore') === 680);

  let exact15 = true;
  for (let l = 2; l <= 12; l++) {
    const ratio = getDropInterval(l, 'hardcore') / getDropInterval(l - 1, 'hardcore');
    if (getDropInterval(l - 1, 'hardcore') > MIN_DROP_MS * 1.5 && (ratio < 0.845 || ratio > 0.855)) exact15 = false;
  }
  check('Hardcore: her seviye öncekinden %15 hızlı (sınıra kadar)', exact15);
  check('Hardcore her seviyede normalden hızlı (2. seviyeden itibaren)', [2, 3, 5, 8, 12].every((l) => getDropInterval(l, 'hardcore') < getDropInterval(l, 'normal')));
  check('Hardcore da alt sınırın altına inmez', getDropInterval(100, 'hardcore') === MIN_DROP_MS);

  check('newGame varsayılan olarak normal', newGame().mode === 'normal');
  const hc = newGame(Math.random, 'hardcore');
  check('newGame hardcore modu başlatır, seviye 1', hc.mode === 'hardcore' && hc.level === 1 && hc.lines === 0);

  // 2. satırda seviye atlar
  let a: GameState = { ...hc, lines: 1 };
  a.board[ROWS - 1] = Array(COLS).fill(1).map((v, c) => (c < 4 ? 0 : v));
  a = hardDrop({ ...a, current: { ...spawnPiece('I'), x: 0 }, next: 'O' });
  check('Hardcore: 2. satırda seviye 2 olur ve levelup olayı gelir', a.level === 2 && a.event?.kind === 'levelup');
  check('Mod oyun boyunca korunur', a.mode === 'hardcore' && hardDrop(a).mode === 'hardcore' && tick(a, 50).mode === 'hardcore' && moveHorizontal(a, 1).mode === 'hardcore');

  // 4 satır: 0 -> 4 satır = seviye 3 (iki seviye birden)
  let b: GameState = { ...hc };
  for (let r = ROWS - 4; r < ROWS; r++) b.board[r] = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  b = hardDrop({ ...b, current: { ...spawnPiece('I'), rot: 1, x: -2 }, next: 'O' });
  check('Hardcore: 4 satırla iki seviye birden atlanır (seviye 3)', b.lines === 4 && b.level === 3);

  // Yerçekimi gerçekten moda göre: 2. seviyede 690 ms hardcore'da 1 satır indirir, normalde indirmez
  const lv2h: GameState = { ...newGame(Math.random, 'hardcore'), level: 2 };
  const lv2n: GameState = { ...newGame(Math.random, 'normal'), level: 2 };
  check('Hardcore 2. seviyede 690 ms\'de parça iner', tick(lv2h, 690).current.y === lv2h.current.y + 1);
  check('Normal 2. seviyede aynı sürede parça inmez', tick(lv2n, 690).current.y === lv2n.current.y);
}

// 6d) Güçlendirmeler
{
  const fullRowExcept = (cols: number[]) => Array(COLS).fill(1).map((v, c) => (cols.includes(c) ? 0 : v));
  let rngCalls = 0;
  const counting = () => { rngCalls++; return Math.random(); };

  // Klasik oyun: güçlendirme yok, rastgelelik aynı
  {
    let g: GameState = newGame(counting);
    rngCalls = 0;
    for (let i = 0; i < 6; i++) { g = hardDrop({ ...g, board: Array.from({ length: ROWS }, () => Array(COLS).fill(0)) }, counting); }
    check('Klasik oyunda özel blok, güç ve çanta yok', g.pmark === null && g.powers.length === 0 && g.marks.every((r) => r.every((m) => m === null)) && g.powerups === false);
    check('Klasik oyunda rastgelelik yalnızca torba için kullanılır (parça başına en çok 1 çağrı)', rngCalls <= 6 * 7);
  }

  // Özel blok konumu parçayla birlikte döner
  {
    let allValid = true;
    for (const type of PIECE_TYPES) {
      const base = getShape(type, 0);
      const n = base.length;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!base[r][c]) continue;
        const seen = new Set<string>();
        for (let rot = 0; rot < 4; rot++) {
          const [rr, cc] = rotateMark(r, c, n, rot);
          if (!getShape(type, rot)[rr][cc]) allValid = false;
          seen.add(rr + ',' + cc);
        }
      }
      // her döndürmede tüm dolu hücrelerin kümesi, döndürülmüş işaretlerin kümesiyle aynı
      for (let rot = 0; rot < 4; rot++) {
        const rotated = new Set<string>();
        base.forEach((row, r) => row.forEach((v, c) => { if (v) rotated.add(rotateMark(r, c, n, rot).join(',')); }));
        const actual = new Set<string>();
        getShape(type, rot).forEach((row, r) => row.forEach((v, c) => { if (v) actual.add(r + ',' + c); }));
        if (rotated.size !== actual.size || [...rotated].some((k) => !actual.has(k))) allValid = false;
      }
    }
    check('Özel blok her parçada, her döndürmede dolu bir hücrede kalır', allValid);
    const t = { type: 'T' as PieceType, rot: 0, x: 3, y: 5 };
    const m = { kind: 'bomb' as PowerKind, r: 0, c: 1 };
    const [r0, c0] = markCell(t, m);
    check('markCell: parçanın konumuna göre tahta koordinatı', r0 === 5 && c0 === 4);
    const [r1, c1] = markCell({ ...t, rot: 1 }, m);
    check('markCell: döndürünce aynı blok izlenir (T: üst orta -> sağ orta)', r1 === 6 && c1 === 5);
  }

  // Sıklık ve tür seçimi
  {
    check('Özel blok: ilk 5 parçada asla çıkmaz', [0, 1, 2, 3, 4].every((n) => !shouldMark(n, () => 0)));
    check('Özel blok: 14. parçada kesin çıkar', shouldMark(14, () => 0.99) && shouldMark(30, () => 0.99));
    check('Özel blok: arada %12 şansla çıkar', shouldMark(6, () => 0.05) && !shouldMark(6, () => 0.5));
    const dist: Record<string, number> = {};
    for (let i = 0; i < 1000; i++) { const k = pickKind(() => i / 1000); dist[k] = (dist[k] ?? 0) + 1; }
    check('Güç türü ağırlıkları: bomba %30, yavaşlat %30, lazer %20, joker %20', dist.bomb === 300 && dist.slow === 300 && dist.laser === 200 && dist.joker === 200);
  }

  // Doğuşta özel blok
  {
    const a = hardDrop({ ...newGame(Math.random, 'normal', true), sinceMark: 14 }, () => 0.5);
    check('Güçlendirmeli oyunda sıra gelince yeni parça özel blok taşır', a.pmark !== null && a.sinceMark === 0);
    const b = hardDrop({ ...newGame(Math.random, 'normal', true), sinceMark: 0 }, () => 0.5);
    check('Çok erken özel blok çıkmaz, sayaç artar', b.pmark === null && b.sinceMark === 1);
    check('Özel blok parçanın dolu bir hücresindedir', (() => {
      const mk = a.pmark!;
      return !!getShape(a.current.type, 0)[mk.r][mk.c];
    })());
  }

  // Özel blok tahtaya yazılır; satır silinince kazanılır
  {
    let g: GameState = { ...newGame(Math.random, 'normal', true), sinceMark: 0 };
    g.board[ROWS - 1] = fullRowExcept([0, 1, 2, 3]);
    g.marks[ROWS - 1][8] = 'laser';
    g = hardDrop({ ...g, current: { ...spawnPiece('I'), x: 0 }, next: 'O' }, () => 0.5);
    check('Özel bloklu satır silinince güç çantaya girer', g.lines === 1 && g.powers.length === 1 && g.powers[0] === 'laser' && g.event?.collected[0] === 'laser');
    check('Silinen satırın özel bloğu tahtada kalmaz', g.marks.every((r) => r.every((m) => m === null)));

    // Parçadaki özel blok yerleşince tahtada görünür ve satırla birlikte aşağı kayar
    let h: GameState = { ...newGame(Math.random, 'normal', true), sinceMark: 0 };
    h = { ...h, current: { type: 'O', rot: 0, x: 0, y: 0 }, pmark: { kind: 'slow', r: 1, c: 1 }, next: 'T' };
    h = hardDrop(h, () => 0.5);
    check('Parçadaki özel blok yerleşince tahtaya işlenir', h.marks[ROWS - 1][1] === 'slow' && h.marks[ROWS - 1][0] === null && h.pmark === null);

    // Çanta doluyken fazla güç kaybolur ve bildirilir
    let f: GameState = { ...newGame(Math.random, 'normal', true), powers: ['bomb', 'slow', 'joker'] };
    f.board[ROWS - 1] = fullRowExcept([0, 1, 2, 3]);
    f.marks[ROWS - 1][9] = 'laser';
    f = hardDrop({ ...f, current: { ...spawnPiece('I'), x: 0 }, next: 'O' }, () => 0.5);
    check('Çanta dolunca yeni güç kazanılmaz, taşan sayılır', f.powers.length === MAX_POWERS && f.event?.overflow === 1 && f.event.collected.length === 0);

    // Üst üste iki özel blok: ikisi de kazanılır (yer varsa)
    let two: GameState = { ...newGame(Math.random, 'normal', true), powers: [] };
    two.board[ROWS - 1] = fullRowExcept([0, 1, 2, 3]);
    two.marks[ROWS - 1][7] = 'bomb';
    two.marks[ROWS - 1][9] = 'joker';
    two = hardDrop({ ...two, current: { ...spawnPiece('I'), x: 0 }, next: 'O' }, () => 0.5);
    check('Bir satırdaki iki özel bloğun ikisi de kazanılır', two.powers.length === 2 && two.powers.includes('bomb') && two.powers.includes('joker'));
  }

  // Bomba
  {
    let g: GameState = { ...newGame(Math.random, 'normal', true), powers: ['bomb'], sinceMark: 0 };
    g.board[ROWS - 1] = fullRowExcept([9]);
    g.marks[ROWS - 1][4] = 'slow';
    const armed = activatePower(g, 0);
    check('Bomba kullanılınca hazır olur, çantadan çıkar', armed.armedBomb && armed.powers.length === 0 && armed.event?.kind === 'power' && armed.event.used === 'bomb' && armed.event.popped.length === 0);
    const armedWithSpare: GameState = { ...armed, powers: ['bomb'] };
    check('Bomba zaten hazırken ikinci bomba harcanmaz', activatePower(armedWithSpare, 0) === armedWithSpare);

    const boom = hardDrop({ ...armed, current: { type: 'O', rot: 0, x: 3, y: 0 }, next: 'T' }, () => 0.5);
    check('Bomba: parçanın kendisi ve çevresindeki bloklar yok olur', boom.event?.popped.length === 8);
    check('Bomba: alt satırda yalnızca patlama alanının dışı kalır', boom.board[ROWS - 1].map((v) => (v ? 1 : 0)).join('') === '1100001110');
    check('Bomba: parça tahtada kalmaz', boom.board.slice(0, ROWS - 1).every((r) => r.every((v) => v === 0)));
    check('Bomba: yok edilen özel blok kazanılır', boom.powers.includes('slow') && boom.event?.collected.includes('slow') === true);
    check('Bomba: yok edilen blok başına 10 puan (+ hızlı düşürme puanı)', boom.score === 8 * 10 + 2 * 17);
    check('Bomba kullanıldıktan sonra söner, olay kullanılan gücü bildirir', boom.armedBomb === false && boom.event?.used === 'bomb');
  }

  // Yavaşlat
  {
    const g: GameState = { ...newGame(Math.random, 'normal', true), powers: ['slow', 'slow', 'slow'] };
    const a = activatePower(g, 0);
    check('Yavaşlat: süre eklenir, çantadan çıkar', a.slowMs === SLOW_MS && a.powers.length === 2 && a.event?.used === 'slow');
    const b = activatePower(activatePower(a, 0), 0);
    check('Yavaşlat: süre üst sınırı aşmaz', b.slowMs === SLOW_MAX_MS && b.slowMs <= SLOW_MAX_MS);
    const slowTick = tick(a, 1000);
    const normalTick = tick({ ...g, powers: [] }, 1000);
    check('Yavaşlatma açıkken 1. seviyede 1000 ms parçayı indirmez (800 x 2.5 ms)', slowTick.current.y === a.current.y && normalTick.current.y === g.current.y + 1);
    check('Yavaşlatma süresi oyun zamanıyla azalır ve biter', tick(a, 5000).slowMs === SLOW_MS - 5000 && tick(a, SLOW_MS + 1).slowMs === 0);
    check('Yavaşlatma bitince normal hıza döner', tick({ ...a, slowMs: 0 }, 850).current.y === a.current.y + 1 && SLOW_FACTOR === 2.5);
  }

  // Lazer
  {
    let g: GameState = { ...newGame(Math.random, 'normal', true), powers: ['laser'] };
    check('Lazer: boş tahtada çalışmaz ve harcanmaz', activatePower(g, 0) === g);
    g.board[ROWS - 1] = fullRowExcept([0]);
    g.board[ROWS - 2] = fullRowExcept([0, 1, 2]);
    g.marks[ROWS - 1][5] = 'joker';
    g.marks[ROWS - 2][4] = 'bomb';
    const z = activatePower(g, 0);
    check('Lazer: en alttaki dolu satırı siler, üsttekiler iner', z.board[ROWS - 1].filter((v) => v !== 0).length === 7 && z.board[ROWS - 2].every((v) => v === 0));
    check('Lazer: satırdaki özel blok kazanılır, üsttekinin özel bloğu da iner', z.powers.length === 1 && z.powers[0] === 'joker' && z.marks[ROWS - 1][4] === 'bomb');
    check('Lazer: puan verir, satır/combo saymaz', z.score === 100 && z.lines === 0 && z.combo === 0 && z.event?.kind === 'power' && z.event.used === 'laser');
    check('Lazer: olay silinen satırı bildirir', z.event?.rows[0] === ROWS - 1 && z.event.popped.length === 9);
    const lowest = { ...g, board: g.board.map((r, i) => (i === ROWS - 1 ? Array(COLS).fill(0) : r.slice())) };
    check('Lazer: alt satır boşsa en alttaki dolu satırı bulur', activatePower(lowest, 0).event?.rows[0] === ROWS - 2);
  }

  // Joker
  {
    const g: GameState = { ...newGame(Math.random, 'normal', true), powers: ['joker', 'bomb'], pmark: { kind: 'slow', r: 0, c: 0 } };
    check('Joker: parça seçilmezse harcanmaz', activatePower(g, 0) === g);
    const j = activatePower({ ...g, current: { ...g.current, x: 0, y: 7, rot: 2 } }, 0, 'I');
    check('Joker: düşen parça seçilen parçayla değişir ve başa döner', j.current.type === 'I' && j.current.rot === 0 && j.current.y === -1 && j.pmark === null);
    check('Joker: çantadan çıkar, olay bildirilir', j.powers.length === 1 && j.powers[0] === 'bomb' && j.event?.used === 'joker' && j.event.kind === 'power');
  }

  // Genel güvenlik
  {
    const g: GameState = { ...newGame(Math.random, 'normal', true), powers: ['bomb'] };
    check('Boş yuva ya da geçersiz yuva hiçbir şey yapmaz', activatePower(g, 1) === g && activatePower(g, -1) === g);
    check('Güçlendirme kapalıyken güç kullanılamaz', activatePower({ ...newGame(), powers: ['bomb'] }, 0).armedBomb === false);
    check('Oyun bitince güç kullanılamaz', activatePower({ ...g, gameOver: true }, 0).armedBomb === false);
    check('Tutulan parçanın özel bloğu geri gelir', (() => {
      const mk = { kind: 'laser' as PowerKind, r: 0, c: 0 };
      const mk2 = { kind: 'slow' as PowerKind, r: 0, c: 1 };
      const h = holdPiece({ ...g, hold: 'T', holdMark: mk, pmark: mk2 }, () => 0.5);
      return h.pmark === mk && h.holdMark === mk2 && h.hold === g.current.type && h.current.type === 'T';
    })());
    check('Tahtadaki özel blok haritası tahtayla aynı boyutta', emptyMarks().length === ROWS && emptyMarks()[0].length === COLS);
  }
}

// 7) Hold: bir parçada yalnızca bir kez
{
  let s = newGame();
  const first = s.current.type;
  const second = s.next;
  s = holdPiece(s);
  check('Hold: mevcut parça saklanır', s.hold === first);
  check('Hold: sıradaki parça gelir', s.current.type === second);
  const afterFirstHold = s;
  s = holdPiece(s);
  check('Hold: aynı parçada ikinci kez çalışmaz', s === afterFirstHold);
  s = hardDrop(s);
  s = holdPiece(s);
  check('Hold: kilitlenince tekrar kullanılabilir ve takas yapar', s.current.type === first);
}

// 8) Oyun sonu
{
  let s: GameState = newGame();
  for (let r = 0; r < 6; r++) s.board[r] = [1, 1, 1, 1, 1, 1, 1, 1, 1, 0];
  s = hardDrop(s);
  check('Tahta tepeye dolunca oyun biter', s.gameOver);
  check('Oyun sonu olayı bırakılır', s.event?.kind === 'gameover');
  const frozen = s;
  check('Oyun bitince hamleler işlemez', moveHorizontal(frozen, 1) === frozen && rotate(frozen) === frozen);
}

// 9) Rastgele oyun simülasyonu: çökmemeli, geçersiz durum üretmemeli
{
  let s = newGame();
  let steps = 0;
  while (!s.gameOver && steps < 5000) {
    const a = Math.floor(Math.random() * 6);
    if (a === 0) s = moveHorizontal(s, -1);
    else if (a === 1) s = moveHorizontal(s, 1);
    else if (a === 2) s = rotate(s);
    else if (a === 3) s = tick(s, 120);
    else if (a === 4) s = hardDrop(s);
    else s = holdPiece(s);
    steps++;
    if (!s.gameOver && collides(s.board, s.current)) throw new Error('Parça dolu hücrenin içinde!');
  }
  check('Rastgele simülasyon (' + steps + ' adım) tutarlı', true);
  check('cellValue 1..7 aralığında', PIECE_TYPES.every((t) => cellValue(t) >= 1 && cellValue(t) <= 7));
}

// 10) Yerçekimi: bir düşme aralığı kadar sürede 1 satır iner
{
  let s = newGame();
  const y0 = s.current.y;
  s = tick(s, getDropInterval(1) - 10);
  check('Aralıktan kısa sürede parça inmez', s.current.y === y0);
  s = tick(s, 20);
  check('Aralık dolunca parça 1 satır iner', s.current.y === y0 + 1);
}

// 11) Kilit gecikmesi
{
  let s: GameState = newGame();
  s = { ...s, current: getGhost(s) }; // parçayı zemine oturt
  const y = s.current.y;
  s = tick(s, 100);
  check('Yere değince hemen kilitlenmez', s.current.y === y && s.board.every((r) => r.every((c) => c === 0)));
  s = tick(s, LOCK_DELAY_MS);
  check('Kilit süresi dolunca kilitlenir', s.board.some((r) => r.some((c) => c !== 0)) && s.event?.kind === 'lock');
}

// 12) Yerdeyken hareket kilit sayacını sıfırlar, ama sonsuza kadar değil
{
  let s: GameState = newGame();
  s = { ...s, current: getGhost(s) };
  s = tick(s, LOCK_DELAY_MS - 100);
  s = moveHorizontal(s, 1);
  s = tick(s, LOCK_DELAY_MS - 100);
  check('Yerde kaydırınca kilit ertelenir', s.board.every((r) => r.every((c) => c === 0)));

  let locked = false;
  for (let i = 0; i < MAX_LOCK_RESETS + 10 && !locked; i++) {
    s = moveHorizontal(s, i % 2 === 0 ? -1 : 1);
    s = tick(s, LOCK_DELAY_MS - 100);
    locked = s.board.some((r) => r.some((c) => c !== 0));
  }
  check('Sonsuz erteleme yok: en fazla ' + MAX_LOCK_RESETS + ' sıfırlamadan sonra kilitlenir', locked);
}

// 13) Olaylar
{
  let s: GameState = newGame();
  s = rotate(s);
  check('Döndürme olayı bırakır', s.event?.kind === 'rotate');
  const id1 = s.event!.id;
  s = holdPiece(s);
  check('Olay id artar', s.event!.id === id1 + 1 && s.event!.kind === 'hold');

  s = newGame();
  s.board[ROWS - 1] = Array(COLS).fill(1).map((v, c) => (c < 4 ? 0 : v));
  s = hardDrop({ ...s, current: { ...spawnPiece('I'), x: 0 }, next: 'O' });
  check('Satır silince clear olayı', s.event?.kind === 'clear' && s.event.lines === 1);

  s = newGame();
  for (let r = ROWS - 4; r < ROWS; r++) s.board[r] = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  s = hardDrop({ ...s, current: { ...spawnPiece('I'), rot: 1, x: -2 }, next: 'O' });
  check('4 satır silince tetris olayı', s.event?.kind === 'tetris');
}

// 14) Hold ile doğacak yer doluysa oyun biter (parça blokların içine girmez)
{
  let s: GameState = newGame();
  s = { ...s, hold: 'O', current: { ...spawnPiece('T'), y: 10 } };
  for (let r = 0; r < 2; r++) for (let c = 3; c < 7; c++) s.board[r][c] = 1; // doğma bölgesini doldur
  const after = holdPiece(s);
  check('Hold: doğacak yer doluysa oyun biter', after.gameOver && after.event?.kind === 'gameover');
}

// 15) Kesin sayaçlar: kilitlenen parça ve 4'lü temizleme (görev/başarım takibi bunlara dayanır)
{
  let s: GameState = newGame();
  check('Başlangıçta sayaçlar sıfır', s.pieces === 0 && s.tetrises === 0);
  s = hardDrop(s);
  check('Parça kilitlenince sayaç artar', s.pieces === 1 && s.tetrises === 0);
  s = hardDrop(s);
  check('Her kilitlenmede bir artar', s.pieces === 2);

  // 4 satır birden: tetrises artar, 1-3 satırda artmaz
  let t: GameState = newGame();
  for (let r = ROWS - 4; r < ROWS; r++) t.board[r] = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  t = hardDrop({ ...t, current: { ...spawnPiece('I'), rot: 1, x: -2 }, next: 'O' });
  check('4 satır birden temizlenince tetrises 1 olur', t.tetrises === 1 && t.lines === 4 && t.pieces === 1);

  let u: GameState = newGame();
  u.board[ROWS - 1] = Array(COLS).fill(1).map((v, c) => (c < 4 ? 0 : v));
  u = hardDrop({ ...u, current: { ...spawnPiece('I'), x: 0 }, next: 'O' });
  check('Tek satır temizlemek tetrises sayısını artırmaz', u.lines === 1 && u.tetrises === 0);

  // zamanla kilitlenme de sayılır
  let v: GameState = newGame();
  v = { ...v, current: getGhost(v) };
  v = tick(v, LOCK_DELAY_MS + 50);
  check('Zamanla kilitlenen parça da sayılır', v.pieces === 1);
}

// 16) Efektler için olay bilgisi: silinen satırlar, combo, arka arkaya Tetris, hızlı düşürme
{
  const fourRows = (s: GameState) => {
    for (let r = ROWS - 4; r < ROWS; r++) s.board[r] = [0, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    return { ...s, current: { ...spawnPiece('I'), rot: 1, x: -2 }, next: 'O' as PieceType };
  };

  let a: GameState = newGame();
  a = hardDrop(fourRows(a));
  check('Olay: silinen satırların konumu yukarıdan aşağıya', JSON.stringify(a.event?.rows) === JSON.stringify([ROWS - 4, ROWS - 3, ROWS - 2, ROWS - 1]));
  check('Olay: silinen satırların hücreleri (renk için) gelir', a.event?.rowCells.length === 4 && a.event.rowCells[0].every((c) => c !== 0));
  check('Olay: hızlı düşürme işaretlenir', a.event?.hard === true);
  check('Olay: ilk satır silen hamle combo 1, arka arkaya değil', a.event?.combo === 1 && a.event.b2b === false);
  check('Durum: combo ve b2b güncellenir', a.combo === 1 && a.b2b === true);

  // Hemen ardından ikinci bir 4'lü: combo 2 ve arka arkaya Tetris
  let b = hardDrop(fourRows({ ...a, board: a.board.map((r) => r.slice()) }));
  check('Üst üste ikinci satır silme combo 2 olur', b.event?.combo === 2 && b.combo === 2);
  check('Arka arkaya Tetris işaretlenir', b.event?.b2b === true);

  // Satır silmeyen hamle combo\'yu sıfırlar ama b2b\'yi korur
  let c: GameState = { ...b, current: { ...spawnPiece('O'), x: 0 } };
  c = hardDrop(c);
  check('Satır silmeyen hamle combo\'yu sıfırlar', c.combo === 0 && c.event?.combo === 0 && c.event.rows.length === 0);
  check('Satır silmeyen hamle b2b\'yi bozmaz', c.b2b === true);

  // Tek satır silmek b2b zincirini koparır
  let d: GameState = { ...newGame(), b2b: true, combo: 3 }; // önceki hamle 4'lüydü, combo sürüyor
  d.board[ROWS - 1] = Array(COLS).fill(1).map((v, i) => (i < 4 ? 0 : v));
  d = hardDrop({ ...d, current: { ...spawnPiece('I'), x: 0 }, next: 'O' });
  check('Tek satır silme combo\'yu artırır, b2b\'yi kapatır', d.lines === 1 && d.combo === 4 && d.b2b === false && d.event?.b2b === false);

  // Zamanla (hızlı düşürmeden) kilitlenen parça hard değildir
  let e: GameState = newGame();
  e = tick({ ...e, current: getGhost(e) }, LOCK_DELAY_MS + 50);
  check('Zamanla kilitlenme hard sayılmaz', e.event?.kind === 'lock' && e.event.hard === false);
  check('Olaysız hamlede (döndürme) satır bilgisi boş', rotate(newGame(), 1).event?.rows.length === 0);
}

console.log('\n' + passed + ' kontrol geçti.');
