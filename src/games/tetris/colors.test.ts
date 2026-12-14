// Çalıştırma: npx tsx src/games/tetris/colors.test.ts
import { COLORS, colorOfCell, darken, gemGradients, glow, lighten, mix, rgba } from './colors';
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

check('mix: uçlar ve orta nokta', mix('#000000', '#ffffff', 0) === '#000000' && mix('#000000', '#ffffff', 1) === '#ffffff' && mix('#000000', '#ffffff', 0.5) === '#808080');
check('mix: t aralık dışında kırpılır, geçersiz renkte ilk renk döner', mix('#102030', '#ffffff', 9) === '#ffffff' && mix('kırmızı', '#ffffff', 0.5) === 'kırmızı');
check('lighten/darken: beyaza ve siyaha doğru', lighten('#3ecf8e', 1) === '#ffffff' && darken('#3ecf8e', 1) === '#000000' && lighten('#3ecf8e', 0) === '#3ecf8e');
check('lighten gerçekten daha açık, darken daha koyu', (() => {
  const sum = (h: string) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
  return sum(lighten('#4a6fe3', 0.4)) > sum('#4a6fe3') && sum(darken('#4a6fe3', 0.4)) < sum('#4a6fe3');
})());
check('gemGradients: iki gradyan, renk adımlarını içerir', (() => {
  const g = gemGradients('#e0485e');
  return g.body.startsWith('linear-gradient(135deg') && g.table.startsWith('linear-gradient(315deg') && g.body.includes('#e0485e') && g.table.includes('#e0485e');
})());

console.log(`\n${passed} test geçti.`);
