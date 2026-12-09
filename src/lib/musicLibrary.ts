import { useEffect, useSyncExternalStore } from 'react';
import { deleteTrackFile, pickAndStoreTrack } from './musicFiles';
import {
  EMPTY_LIBRARY,
  addTrack,
  canAddTrack,
  newFileId,
  removeTrack,
  sanitizeLibrary,
  selectTrack,
} from './musicLibraryCore';
import type { MusicLibrary, PickFailure, Track } from './musicLibraryCore';
import { loadJSON, saveJSON } from './storage';

/** Ekranda gösterilecek hata nedeni ('cancelled' hata sayılmaz, gösterilmez). */
export type MusicError = Exclude<PickFailure, 'cancelled'> | 'limit';

type State = {
  library: MusicLibrary;
  /** Kayıtlı liste depodan okundu mu? (okunmadan müziğe karar verilmesin) */
  loaded: boolean;
  /** Seçilen dosya kopyalanıyor/kaydediliyor */
  busy: boolean;
  error: MusicError | null;
};

const KEY = 'music:v1';
const INITIAL: State = { library: EMPTY_LIBRARY, loaded: false, busy: false, error: null };

let state: State = INITIAL;
let loadPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

function setState(patch: Partial<State>) {
  const next = { ...state, ...patch };
  if ((Object.keys(patch) as (keyof State)[]).every((k) => next[k] === state[k])) return;
  state = next;
  emit();
}

function setLibrary(library: MusicLibrary) {
  if (library === state.library) return;
  setState({ library });
  void saveJSON(KEY, library); // nadir yapılan bir işlem; bekletmeden yaz
}

function ensureLoaded(): Promise<void> {
  if (!loadPromise) {
    loadPromise = loadJSON<unknown>(KEY, null).then((saved) => {
      setState({ library: sanitizeLibrary(saved), loaded: true });
    });
  }
  return loadPromise;
}

/** Sistem dosya seçicisini açar; seçilen müziği ekler ve hemen seçer. */
export async function addTrackFromPicker(): Promise<void> {
  // Liste zaten okunduysa hiç beklenmez: tarayıcılar dosya seçiciyi yalnızca dokunuşun hemen ardından açmaya izin verir.
  if (!state.loaded) await ensureLoaded();
  if (!canAddTrack(state.library)) {
    setState({ error: 'limit' });
    return;
  }
  setState({ error: null });
  const outcome = await pickAndStoreTrack(() => setState({ busy: true }));
  try {
    if (!outcome.ok) {
      if (outcome.reason !== 'cancelled') setState({ error: outcome.reason });
      return;
    }
    const track: Track = { id: newFileId(), name: outcome.name, file: outcome.file };
    const next = addTrack(state.library, track);
    if (next === state.library) {
      // Seçim sürerken liste dolduysa dosya sahipsiz kalmasın
      await deleteTrackFile(outcome.file);
      setState({ error: 'limit' });
      return;
    }
    setLibrary(next);
  } finally {
    setState({ busy: false });
  }
}

export async function removeTrackFromLibrary(id: string): Promise<void> {
  await ensureLoaded();
  const track = state.library.tracks.find((t) => t.id === id);
  if (!track) return;
  setLibrary(removeTrack(state.library, id));
  await deleteTrackFile(track.file);
}

/** null = oyunların kendi müziği */
export async function selectActiveTrack(id: string | null): Promise<void> {
  await ensureLoaded();
  setLibrary(selectTrack(state.library, id));
}

export function clearMusicError() {
  setState({ error: null });
}

/** Eklenen müziklerin listesi ve seçimi. */
export function useMusicLibrary() {
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
  useEffect(() => {
    void ensureLoaded();
  }, []);
  return { tracks: s.library.tracks, activeId: s.library.activeId, loaded: s.loaded, busy: s.busy, error: s.error };
}

/**
 * Oyunların kendi müziği (ör. Tetris melodisi) çalabilir mi?
 * Kullanıcı kendi müziğini seçtiyse hayır. Liste henüz okunmadıysa da hayır (kısa bir "yanlış müzik" çınlaması olmasın).
 */
export function useBuiltInMusicAllowed(): boolean {
  const allowed = useSyncExternalStore(
    subscribe,
    () => state.loaded && state.library.activeId === null,
    () => false,
  );
  useEffect(() => {
    void ensureLoaded();
  }, []);
  return allowed;
}
