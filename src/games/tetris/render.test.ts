// Çalıştırma: npx tsx src/games/tetris/render.test.ts
import { sameVisual } from './render';
import { activatePower, getGhost, hardDrop, moveHorizontal, newGame, rotate, tick } from './logic';
import type { GameState } from './logic';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error('BAŞARISIZ: ' + name);
  passed++;
  console.log('✓ ' + name);
}

const g: GameState = newGame(Math.random, 'normal', true);

check('Aynı nesne aynıdır', sameVisual(g, g));

// Yalnızca sayaçlar ilerleyen tick'ler ekranı değiştirmez (asıl kazanç bu)
{
  let s = g;
  let same = 0;
  for (let i = 0; i < 19; i++) {
    const n = tick(s, 40); // 800 ms'lik düşme aralığının içinde
    if (sameVisual(s, n)) same++;
    s = n;
  }
  check("Düşme aralığı dolmadan gelen tick'ler ekranı değiştirmez (19 turun 19'u)", same === 19);
  check('Sayaçlar yine de ilerler (durum nesnesi güncellenir)', s.dropAcc > 0 && s !== g);
}

check('Parça bir satır inince görünüm değişir', !sameVisual(g, tick(g, 850)));
check('Yana hareket görünümü değiştirir', !sameVisual(g, moveHorizontal(g, 1)));
check('Döndürme görünümü değiştirir', !sameVisual(g, rotate(g, 1)));
check('Hızlı düşürme (kilitlenme) görünümü değiştirir', !sameVisual(g, hardDrop(g)));
check('Hayalet parça tek başına durum alanı değildir (aynı parça aynı görünüm)', sameVisual({ ...g }, { ...g }) && getGhost(g).y >= g.current.y);

// Yavaşlatma süresi saniye olarak gösterilir
{
  const slow: GameState = { ...g, slowMs: 5000 };
  check('Yavaşlatmada aynı saniye içindeki küçük azalış görünümü değiştirmez', sameVisual(slow, { ...slow, slowMs: 4500 }));
  check('Yavaşlatmada saniye değişince görünüm değişir', !sameVisual(slow, { ...slow, slowMs: 3999 }));
  check('Yavaşlatma bitince (0) görünüm değişir', !sameVisual({ ...slow, slowMs: 400 }, { ...slow, slowMs: 0 }));
}

// Güç kullanımı ve çanta
{
  const withPower: GameState = { ...g, powers: ['slow'] };
  check('Güç kullanımı görünümü değiştirir (çanta, olay)', !sameVisual(withPower, activatePower(withPower, 0)));
  check('Çanta değişimi (yeni dizi) görünümü değiştirir', !sameVisual(g, { ...g, powers: ['bomb'] }));
}

check(
  'Skor, satır, seviye ve bitiş görünümü değiştirir',
  !sameVisual(g, { ...g, score: 10 }) && !sameVisual(g, { ...g, lines: 1 }) && !sameVisual(g, { ...g, level: 2 }) && !sameVisual(g, { ...g, gameOver: true }),
);
check(
  'Ekranda görünmeyen alanlar (kilit süresi, canHold) görünümü değiştirmez',
  sameVisual(g, { ...g, lockAcc: 300, lockResets: 3, canHold: false, dropAcc: 500, combo: 4 }),
);

console.log(`\n${passed} test geçti.`);
