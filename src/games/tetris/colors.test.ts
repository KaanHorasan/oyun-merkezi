// Çalıştırma: npx tsx src/games/tetris/colors.test.ts
import { COLORS, colorOfCell, glow, rgba } from './colors';
import { PIECE_TYPES } from './logic';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error('BAŞARISIZ: ' + name);
  passed++;
  console.log('✓ ' + name);
}

check('rgba: #00f0ff -> rgba(0,240,255,0.5)', rgba('#00f0ff', 0.5) === 'rgba(0,240,255,0.5)');
check('rgba: büyük harf ve boşluk kabul edilir', rgba(' #FF3D71 ', 1) === 'rgba(255,61,113,1)');
check('rgba: saydamlık 0..1 aralığına kırpılır', rgba('#000000', 5) === 'rgba(0,0,0,1)' && rgba('#000000', -1) === 'rgba(0,0,0,0)');
check('rgba: geçersiz renk beyaza döner', rgba('kırmızı', 0.3) === 'rgba(255,255,255,0.3)' && rgba('#fff', 0.3) === 'rgba(255,255,255,0.3)');
check('glow: boxShadow metni', glow('#00f0ff', 10.4, 0.4) === '0 0 10px rgba(0,240,255,0.4)');
check('Her parçanın geçerli, birbirinden farklı bir rengi var', new Set(PIECE_TYPES.map((t) => COLORS[t])).size === 7 && PIECE_TYPES.every((t) => /^#[0-9a-f]{6}$/i.test(COLORS[t])));
check('colorOfCell: 1..7 parça rengi, 0 beyaz', colorOfCell(1) === COLORS.I && colorOfCell(7) === COLORS.L && colorOfCell(0) === '#ffffff');

console.log(`\n${passed} test geçti.`);
