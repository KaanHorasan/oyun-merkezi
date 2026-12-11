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

console.log(`\n${passed} test geçti.`);
