// Arayüzün bir oyun durumundan ekranda gösterdiği şeyler değişti mi? (saf TypeScript)
//
// Oyun döngüsü saniyede 25 kez çalışır ama çoğu turda yalnızca içerideki sayaçlar (düşme/kilit süresi) ilerler,
// ekranda hiçbir şey değişmez. Bu işlev, ekranı etkileyen alanlar aynıysa true döner; böyle turlarda yeniden çizim yapılmaz.
import type { GameState } from './logic';

export function sameVisual(a: GameState, b: GameState): boolean {
  if (a === b) return true;
  return (
    a.board === b.board &&
    a.marks === b.marks &&
    a.current.type === b.current.type &&
    a.current.rot === b.current.rot &&
    a.current.x === b.current.x &&
    a.current.y === b.current.y &&
    a.pmark === b.pmark &&
    a.next === b.next &&
    a.hold === b.hold &&
    a.score === b.score &&
    a.lines === b.lines &&
    a.level === b.level &&
    a.gameOver === b.gameOver &&
    a.powers === b.powers &&
    a.armedBomb === b.armedBomb &&
    a.event === b.event &&
    a.mode === b.mode &&
    a.powerups === b.powerups &&
    // yavaşlatma süresi arayüzde saniye olarak görünür
    Math.ceil(a.slowMs / 1000) === Math.ceil(b.slowMs / 1000)
  );
}
