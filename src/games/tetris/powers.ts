// Tetris güçlendirmeleri: türler, denge ayarları ve özel blok yardımcıları. Arayüzden bağımsız, saf TypeScript.
//
// Nasıl çalışır: Doğan bazı parçaların bir bloğu "özel blok" olur (parlayan harf taşır). Parça yerleşince o blok tahtada
// kalır; bulunduğu satır silindiğinde (ya da bomba/lazerle yok edildiğinde) o güç çantaya girer. Çantada en çok
// MAX_POWERS güç durur; güçler istenildiğinde kullanılır.

export type PowerKind = 'bomb' | 'slow' | 'laser' | 'joker';
export const POWER_KINDS: PowerKind[] = ['bomb', 'slow', 'laser', 'joker'];

/** Güçlerin arayüzdeki adı, simgesi (tek harf) ve açıklaması */
export const POWER_INFO: Record<PowerKind, { name: string; letter: string; hint: string }> = {
  bomb: { name: 'Bomba', letter: 'B', hint: 'Düşen parça yerleşince çevresindeki blokları patlatır' },
  slow: { name: 'Yavaşlat', letter: 'Y', hint: 'Bir süre parçalar çok yavaş düşer' },
  laser: { name: 'Lazer', letter: 'L', hint: 'En alttaki dolu satırı siler' },
  joker: { name: 'Joker', letter: 'J', hint: 'Düşen parçayı istediğin parçayla değiştirir' },
};

/** Çantada aynı anda en çok kaç güç durur */
export const MAX_POWERS = 3;

/** Yavaşlatma: her kullanımda eklenen süre, toplam üst sınır (ms) ve düşme süresinin kaç katına çıktığı */
export const SLOW_MS = 12000;
export const SLOW_MAX_MS = 24000;
export const SLOW_FACTOR = 2.5;

/** Bomba: yerleşen parçanın her bloğunun çevresinde bu kadar hücre yarıçapı patlar (1 = çevresindeki 8 komşu) */
export const BOMB_RADIUS = 1;
/** Bombayla yok edilen her blok için puan */
export const BOMB_POINTS_PER_CELL = 10;
/** Lazerle silinen satır için puan */
export const LASER_POINTS = 100;

/** Özel blok sıklığı: en az bu kadar parça sonra, %12 ihtimalle; bu kadar parça çıkmadıysa kesin gelir */
export const MARK_MIN_GAP = 5;
export const MARK_PITY = 14;
export const MARK_CHANCE = 0.12;

/** Hangi güç ne kadar sık çıkar (ağırlık): bomba ve yavaşlatma daha sık, lazer ve joker daha nadir */
const WEIGHTS: Record<PowerKind, number> = { bomb: 3, slow: 3, laser: 2, joker: 2 };

/** Düşen/tutulan parçadaki özel blok: konumu, parçanın 0. döndürme matrisindeki (satır, sütun) olarak tutulur. */
export type PieceMark = { kind: PowerKind; r: number; c: number };

/** Yeni doğan parça özel blok taşısın mı? (rng çağırır) */
export function shouldMark(sinceMark: number, rng: () => number): boolean {
  if (sinceMark < MARK_MIN_GAP) return false;
  if (sinceMark >= MARK_PITY) return true;
  return rng() < MARK_CHANCE;
}

/** Ağırlıklara göre rastgele güç türü seçer. */
export function pickKind(rng: () => number): PowerKind {
  const total = POWER_KINDS.reduce((sum, k) => sum + WEIGHTS[k], 0);
  let x = rng() * total;
  for (const k of POWER_KINDS) {
    x -= WEIGHTS[k];
    if (x < 0) return k;
  }
  return POWER_KINDS[POWER_KINDS.length - 1];
}

/**
 * 0. döndürme matrisindeki (r, c) hücresinin, `rot` kez saat yönünde döndürüldükten sonraki konumu (n×n matriste).
 * Parça matrisi her adımda saat yönünde döndüğü için özel blok parçayla birlikte aynı blokta kalır.
 */
export function rotateMark(r: number, c: number, n: number, rot: number): [number, number] {
  let rr = r;
  let cc = c;
  const turns = ((rot % 4) + 4) % 4;
  for (let i = 0; i < turns; i++) {
    const nr = cc;
    const nc = n - 1 - rr;
    rr = nr;
    cc = nc;
  }
  return [rr, cc];
}
