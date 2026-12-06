// Çalıştırma: npx tsx src/lib/musicLibraryCore.test.ts
import {
  EMPTY_LIBRARY,
  MAX_TRACKS,
  addTrack,
  canAddTrack,
  fileExtension,
  isAudioFile,
  removeTrack,
  sanitizeLibrary,
  selectTrack,
  titleFromFileName,
} from './musicLibraryCore';
import type { MusicLibrary, Track } from './musicLibraryCore';

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error('BAŞARISIZ: ' + name);
  passed++;
  console.log('✓ ' + name);
}

const t = (n: number): Track => ({ id: 'id' + n, name: 'Şarkı ' + n, file: 'id' + n + '.mp3' });

// ---- dosya adı yardımcıları ----
check('uzantı: küçük harfe çevrilir', fileExtension('Şarkı.MP3') === '.mp3');
check('uzantı: yoksa .mp3', fileExtension('uzantisiz') === '.mp3');
check('uzantı: çok uzun/tuhaf uzantı yok sayılır', fileExtension('a.verylongext') === '.mp3');
check('ad: uzantı atılır', titleFromFileName('Benim Şarkım.m4a') === 'Benim Şarkım');
check('ad: boşluklar toplanır', titleFromFileName('  a   b .wav ') === 'a b');
check('ad: boşsa varsayılan', titleFromFileName('.mp3') === 'Müzik');
check('ad: uzunsa kısaltılır', titleFromFileName('x'.repeat(100) + '.mp3').length === 60);
check('ses: MIME audio/* kabul', isAudioFile('dosya', 'audio/mpeg'));
check('ses: MIME boşsa uzantıya bakılır', isAudioFile('sarki.FLAC', null) && isAudioFile('a.wav', ''));
check('ses: resim reddedilir', !isAudioFile('foto.jpg', 'image/jpeg') && !isAudioFile('foto.jpg'));
check('ses: genel MIME + ses uzantısı kabul', isAudioFile('a.mp3', 'application/octet-stream'));

// ---- ekleme / seçme / silme ----
let lib: MusicLibrary = EMPTY_LIBRARY;
lib = addTrack(lib, t(1));
check('ekle: listeye girer ve seçilir', lib.tracks.length === 1 && lib.activeId === 'id1');
lib = addTrack(lib, t(2));
check('ekle: yeni müzik seçilir, eskisi listede kalır', lib.tracks.length === 2 && lib.activeId === 'id2');
check('ekle: aynı kimlik iki kez girmez', addTrack(lib, t(2)) === lib);

lib = selectTrack(lib, 'id1');
check('seç: listedeki müzik seçilir', lib.activeId === 'id1');
check('seç: listede olmayan yok sayılır', selectTrack(lib, 'yok') === lib);
check('seç: null oyunların kendi müziğine döner', selectTrack(lib, null).activeId === null);
check('seç: zaten seçiliyse aynı nesne döner', selectTrack(lib, 'id1') === lib);

check('sil: seçili olmayan silinince seçim korunur', removeTrack(lib, 'id2').activeId === 'id1');
const afterActiveRemoved = removeTrack(lib, 'id1');
check('sil: seçili silinince kendi müziğe dönülür', afterActiveRemoved.activeId === null && afterActiveRemoved.tracks.length === 1);
check('sil: olmayan kimlik değişiklik yapmaz', removeTrack(lib, 'yok') === lib);

// ---- üst sınır ----
let full: MusicLibrary = EMPTY_LIBRARY;
for (let i = 0; i < MAX_TRACKS; i++) full = addTrack(full, t(i));
check('sınır: en fazla MAX_TRACKS müzik', full.tracks.length === MAX_TRACKS && !canAddTrack(full));
check('sınır: doluyken ekleme değişiklik yapmaz', addTrack(full, t(999)) === full);
check('sınır: biri silinince tekrar eklenebilir', canAddTrack(removeTrack(full, 'id0')));

// ---- depodan okuma güvenliği ----
check('okuma: null/saçma veri boş kütüphane verir', sanitizeLibrary(null) === EMPTY_LIBRARY && sanitizeLibrary('x') === EMPTY_LIBRARY);
const dirty = sanitizeLibrary({
  tracks: [t(1), { id: 5 }, null, t(1), { id: 'b', name: '', file: 'b.mp3' }, { id: '', name: 'x', file: 'x' }],
  activeId: 'id1',
});
check('okuma: bozuk ve yinelenen kayıtlar atılır', dirty.tracks.length === 2 && dirty.tracks[1].name === 'Müzik');
check('okuma: geçerli seçim korunur', dirty.activeId === 'id1');
check('okuma: listede olmayan seçim sıfırlanır', sanitizeLibrary({ tracks: [t(1)], activeId: 'yok' }).activeId === null);
check('okuma: tracks dizi değilse boş liste', sanitizeLibrary({ tracks: 'x', activeId: 'id1' }).tracks.length === 0);

console.log(`\n${passed} test geçti.`);
