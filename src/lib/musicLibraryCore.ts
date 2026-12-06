// Kullanıcının eklediği arka plan müziklerinin çekirdeği (React, dosya sistemi ve depodan bağımsız, testlenebilir).
// Dosyanın kendisi cihazda (telefonda uygulama klasörü, web'de IndexedDB) tutulur; burada yalnızca liste ve seçim vardır.

export type Track = {
  id: string;
  /** Listede görünen ad (dosya adından, uzantısız) */
  name: string;
  /** Cihazdaki dosyanın adı (telefonda music/ klasörü içinde, web'de IndexedDB anahtarı) */
  file: string;
};

export type MusicLibrary = {
  tracks: Track[];
  /** null = eklenen müzik seçili değil; oyunların kendi müziği (Tetris melodisi) geçerli */
  activeId: string | null;
};

export const EMPTY_LIBRARY: MusicLibrary = { tracks: [], activeId: null };

/** Bir müzik ekleyebilmek için üst sınırlar (telefonun belleğini ve tarayıcı kotasını korur). */
export const MAX_TRACKS = 12;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export type PickFailure = 'cancelled' | 'not-audio' | 'too-large' | 'failed';
export type PickOutcome = { ok: true; name: string; file: string } | { ok: false; reason: PickFailure };

const AUDIO_EXTENSIONS = new Set(['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac', 'weba', 'webm', 'mp4']);

export function newFileId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** '.mp3' gibi küçük harfli uzantı; yoksa ya da tuhafsa '.mp3'. */
export function fileExtension(fileName: string): string {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(fileName.trim());
  return m ? '.' + m[1].toLowerCase() : '.mp3';
}

/** Liste adı: uzantı atılır, boşluklar toplanır, uzunsa kısaltılır. */
export function titleFromFileName(fileName: string): string {
  const base = fileName.trim().replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/\s+/g, ' ').trim();
  if (!base) return 'Müzik';
  return base.length > 60 ? base.slice(0, 59).trimEnd() + '…' : base;
}

/** Seçilen dosya ses dosyası mı? Önce MIME türüne, olmazsa uzantıya bakılır (bazı telefonlar türü boş bırakır). */
export function isAudioFile(fileName: string, mimeType?: string | null): boolean {
  if (mimeType && mimeType.toLowerCase().startsWith('audio/')) return true;
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(fileName.trim());
  return !!m && AUDIO_EXTENSIONS.has(m[1].toLowerCase());
}

export function canAddTrack(lib: MusicLibrary): boolean {
  return lib.tracks.length < MAX_TRACKS;
}

/** Depodan okunan veriyi güvene alır: bozuk kayıtlar atılır, seçili müzik listede yoksa sıfırlanır. */
export function sanitizeLibrary(raw: unknown): MusicLibrary {
  if (!raw || typeof raw !== 'object') return EMPTY_LIBRARY;
  const r = raw as { tracks?: unknown; activeId?: unknown };
  const seen = new Set<string>();
  const tracks: Track[] = [];
  if (Array.isArray(r.tracks)) {
    for (const t of r.tracks) {
      if (!t || typeof t !== 'object') continue;
      const { id, name, file } = t as Record<string, unknown>;
      if (typeof id !== 'string' || typeof name !== 'string' || typeof file !== 'string') continue;
      if (!id || !file || seen.has(id)) continue;
      seen.add(id);
      tracks.push({ id, name: name || 'Müzik', file });
      if (tracks.length >= MAX_TRACKS) break;
    }
  }
  const activeId = typeof r.activeId === 'string' && seen.has(r.activeId) ? r.activeId : null;
  return { tracks, activeId };
}

/** Müziği listeye ekler ve seçer (eklenen müziğin hemen çalması beklenir). Liste doluysa değişmez. */
export function addTrack(lib: MusicLibrary, track: Track): MusicLibrary {
  if (!canAddTrack(lib) || lib.tracks.some((t) => t.id === track.id)) return lib;
  return { tracks: [...lib.tracks, track], activeId: track.id };
}

/** Müziği listeden çıkarır. Seçili olan çıkarılırsa oyunların kendi müziğine dönülür. */
export function removeTrack(lib: MusicLibrary, id: string): MusicLibrary {
  if (!lib.tracks.some((t) => t.id === id)) return lib;
  return {
    tracks: lib.tracks.filter((t) => t.id !== id),
    activeId: lib.activeId === id ? null : lib.activeId,
  };
}

/** Müziği seçer; null = oyunların kendi müziği. Listede olmayan kimlik yok sayılır. */
export function selectTrack(lib: MusicLibrary, id: string | null): MusicLibrary {
  if (id !== null && !lib.tracks.some((t) => t.id === id)) return lib;
  return lib.activeId === id ? lib : { ...lib, activeId: id };
}
