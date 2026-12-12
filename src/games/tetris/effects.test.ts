// Çalıştırma: npx tsx src/games/tetris/effects.test.ts
import { planEffects } from './effects';
import type { GameEvent } from './logic';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error('BAŞARISIZ: ' + name);
  passed++;
  console.log('✓ ' + name);
}

const ev = (over: Partial<GameEvent> = {}): GameEvent => ({
  id: 1,
  kind: 'lock',
  lines: 0,
  rows: [],
  rowCells: [],
  combo: 0,
  b2b: false,
  hard: false,
  collected: [],
  overflow: 0,
  popped: [],
  used: null,
  ...over,
});
const texts = (e: GameEvent, level = 1) => planEffects(e, level).callouts.map((c) => c.text);

// Efekt gerektirmeyenler
{
  const none = planEffects(ev({ kind: 'rotate' }), 1);
  check('Döndürmede efekt yok', none.shake === 0 && !none.flash && none.callouts.length === 0 && none.sounds.length === 0);
  const hold = planEffects(ev({ kind: 'hold' }), 1);
  check('Tutmada efekt yok', hold.shake === 0 && hold.sounds.length === 0);
  const lock = planEffects(ev(), 1);
  check('Sade kilitlenmede efekt yok', lock.shake === 0 && !lock.flash && lock.callouts.length === 0 && lock.sounds.length === 0);
}

// Hızlı düşürme
{
  const p = planEffects(ev({ hard: true }), 1);
  check('Hızlı düşürme: hafif sallanma ve düşme sesi', p.shake === 2 && p.sounds.length === 1 && p.sounds[0].name === 'harddrop' && p.sounds[0].delayMs === 0);
  check('Hızlı düşürme satır silmezse parıltı/parçacık yok', !p.flash && p.burstPerRow === 0 && p.confetti === 0);
}

// Satır sayısına göre büyüyen efekt
{
  const p1 = planEffects(ev({ kind: 'clear', lines: 1, combo: 1 }), 1);
  const p2 = planEffects(ev({ kind: 'clear', lines: 2, combo: 1 }), 1);
  const p3 = planEffects(ev({ kind: 'clear', lines: 3, combo: 1 }), 1);
  const p4 = planEffects(ev({ kind: 'tetris', lines: 4, combo: 1 }), 1);
  check('Tek satır: parıltı var, yazı yok', p1.flash && p1.callouts.length === 0 && p1.confetti === 0);
  check('Çift ve üçlü yazıları', texts(ev({ kind: 'clear', lines: 2, combo: 1 }))[0] === 'Çift!' && texts(ev({ kind: 'clear', lines: 3, combo: 1 }))[0] === 'Üçlü!');
  check('Sallanma satır sayısıyla artar', p1.shake < p2.shake && p2.shake < p3.shake && p3.shake < p4.shake);
  check('Parçacık sayısı satır sayısıyla artar', p1.burstPerRow < p2.burstPerRow && p2.burstPerRow < p3.burstPerRow && p3.burstPerRow < p4.burstPerRow);
  check('Konfeti yalnızca 4\'lüde', p1.confetti === 0 && p2.confetti === 0 && p3.confetti === 0 && p4.confetti > 0);
  check('4\'lüde "Tetris!" yazısı', p4.callouts[0].text === 'Tetris!' && p4.callouts[0].tone === 'tetris');
}

// Combo ve arka arkaya Tetris
{
  check('İlk satır silmede kombo yazısı yok', !texts(ev({ kind: 'clear', lines: 1, combo: 1 })).some((t) => t.startsWith('Kombo')));
  check('2. üst üste silmede "Kombo ×2"', texts(ev({ kind: 'clear', lines: 1, combo: 2 })).includes('Kombo ×2'));
  const c2 = planEffects(ev({ kind: 'clear', lines: 1, combo: 2 }), 1);
  const c3 = planEffects(ev({ kind: 'clear', lines: 1, combo: 3 }), 1);
  const c9 = planEffects(ev({ kind: 'clear', lines: 1, combo: 9 }), 1);
  check('Kombo sesi kombo yüksekliğine göre seçilir', c2.sounds.some((s) => s.name === 'combo1') && c3.sounds.some((s) => s.name === 'combo2') && c9.sounds.some((s) => s.name === 'combo3'));
  check('Kombo sesi olay sesinden sonra gelir', c2.sounds.every((s) => s.delayMs > 0));
  check('Kombo sallanmayı artırır ama sınırlıdır', c3.shake > c2.shake && c9.shake - planEffects(ev({ kind: 'clear', lines: 1, combo: 5 }), 1).shake === 0);

  const b = planEffects(ev({ kind: 'tetris', lines: 4, combo: 1, b2b: true }), 1);
  check('Arka arkaya Tetris yazısı ve sesi', b.callouts.some((c) => c.text === 'Arka arkaya Tetris!' && c.tone === 'b2b') && b.sounds.some((s) => s.name === 'b2b'));
  check('Önemli yazı ilk sırada', b.callouts[0].text === 'Tetris!');
  const nb = planEffects(ev({ kind: 'tetris', lines: 4, combo: 1, b2b: false }), 1);
  check('Arka arkaya değilse b2b yazısı/sesi yok', !nb.callouts.some((c) => c.tone === 'b2b') && !nb.sounds.some((s) => s.name === 'b2b'));
}

// Seviye atlama (olay türü levelup olsa da satır efektleri sürer)
{
  const p = planEffects(ev({ kind: 'levelup', lines: 4, combo: 1 }), 5);
  check('Seviye atlama: yazı seviyeyi söyler', p.callouts.some((c) => c.text === 'Seviye 5!' && c.tone === 'level'));
  check('Seviye atlarken satır efektleri de çalışır', p.flash && p.confetti > 0 && p.callouts[0].text === 'Tetris!');
}

// Güçlendirmeler
{
  const popped = [{ r: 19, c: 3, cell: 1 }, { r: 19, c: 4, cell: 2 }];
  const armed = planEffects(ev({ kind: 'power', used: 'bomb' }), 1);
  check('Bomba hazırlanınca yazı ve ses var, patlama/sallanma yok', armed.callouts[0].text === 'Bomba hazır!' && armed.sounds.some((x) => x.name === 'powerup') && armed.shake === 0 && armed.cellBurst === 0);
  const boom = planEffects(ev({ kind: 'lock', used: 'bomb', popped, hard: true }), 1);
  check('Bomba patlayınca güçlü sallanma, kıvılcım ve patlama sesi', boom.shake >= 10 && boom.cellBurst === 3 && boom.sounds.some((x) => x.name === 'bomb') && boom.callouts.some((c) => c.text === 'Bomba!' && c.tone === 'power'));
  const laser = planEffects(ev({ kind: 'power', used: 'laser', rows: [19], rowCells: [[1, 2, 3]], popped }), 1);
  check('Lazer: satır parlar, kıvılcım, ses ve yazı', laser.flash && laser.cellBurst === 2 && laser.shake > 0 && laser.sounds.some((x) => x.name === 'laser') && laser.callouts[0].text === 'Lazer!');
  const slow = planEffects(ev({ kind: 'power', used: 'slow' }), 1);
  check('Yavaşlatma: yazı ve ses, sallanma yok', slow.callouts[0].text === 'Yavaşlat!' && slow.sounds[0].name === 'slow' && slow.shake === 0);
  const joker = planEffects(ev({ kind: 'power', used: 'joker' }), 1);
  check('Joker: yazı ve ses', joker.callouts[0].text === 'Joker!' && joker.sounds[0].name === 'joker');

  const one = planEffects(ev({ kind: 'clear', lines: 1, combo: 1, collected: ['laser'] }), 1);
  check('Güç kazanınca yazı ve gecikmeli ses', one.callouts.some((c) => c.text === 'Lazer kazandın!') && one.sounds.some((x) => x.name === 'powerup' && x.delayMs > 0));
  const many = planEffects(ev({ kind: 'clear', lines: 2, combo: 1, collected: ['bomb', 'slow'] }), 1);
  check('Birden çok güç tek yazıda toplanır', many.callouts.some((c) => c.text === '2 güç kazandın!'));
  const full = planEffects(ev({ kind: 'clear', lines: 1, combo: 1, overflow: 1 }), 1);
  check('Çanta doluysa bildirilir', full.callouts.some((c) => c.text === 'Çanta dolu'));
  check('Güç olayı olmayan olayda güç efekti yok', planEffects(ev({ kind: 'clear', lines: 1, combo: 1 }), 1).cellBurst === 0);
}

console.log(`\n${passed} test geçti.`);
