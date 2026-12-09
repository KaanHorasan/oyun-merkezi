// Web'de müzik dosyaları: seçilen dosya tarayıcının IndexedDB'sine kaydedilir (sayfa yenilense de kalır).
// Dosya yalnızca bu cihazdaki bu tarayıcıda durur; hiçbir yere yüklenmez.
// Telefon için aynı arayüzü sunan musicFiles.ts kullanılır (Metro platforma göre dosyayı kendisi seçer).
import * as DocumentPicker from 'expo-document-picker';
import { MAX_FILE_BYTES, fileExtension, isAudioFile, newFileId, titleFromFileName } from './musicLibraryCore';
import type { PickOutcome } from './musicLibraryCore';

const DB_NAME = 'oyun-merkezi-music';
const STORE = 'files';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Tek bir işlemi yapar; sonuç, işlem diske yazıldıktan sonra döner. */
async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = op(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// Aynı dosya için tek bir geçici adres üretilir (her seferinde yenisi bellek şişirirdi).
const urlCache = new Map<string, string>();

/**
 * Tarayıcının dosya seçicisini açar, seçilen sesi IndexedDB'ye kaydeder.
 * Not: tarayıcılar "vazgeç"i bildirmez; kullanıcı pencereyi kapatırsa bu söz hiç bitmeyebilir.
 * onPicked: kullanıcı bir dosya seçtiği an çağrılır (meşgul göstergesi yalnızca o andan sonra açılır).
 */
export async function pickAndStoreTrack(onPicked: () => void): Promise<PickOutcome> {
  try {
    const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', base64: false, multiple: false });
    if (result.canceled || !result.assets?.length) return { ok: false, reason: 'cancelled' };
    onPicked();

    const asset = result.assets[0];
    if (!isAudioFile(asset.name, asset.mimeType)) return { ok: false, reason: 'not-audio' };

    // Web'de asset.file gerçek bir File nesnesidir; yoksa blob adresinden okunur.
    const blob: Blob = (asset.file as unknown as Blob | undefined) ?? (await (await fetch(asset.uri)).blob());
    if (blob.size > MAX_FILE_BYTES) return { ok: false, reason: 'too-large' };
    if (blob.size === 0) return { ok: false, reason: 'failed' };

    const file = newFileId() + fileExtension(asset.name);
    await run('readwrite', (s) => s.put(blob, file));
    return { ok: true, name: titleFromFileName(asset.name), file };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** Çalar için tarayıcı içi geçici adres; dosya yoksa null. */
export async function getTrackUri(file: string): Promise<string | null> {
  try {
    const cached = urlCache.get(file);
    if (cached) return cached;
    const blob = await run<Blob | undefined>('readonly', (s) => s.get(file));
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    urlCache.set(file, url);
    return url;
  } catch {
    return null;
  }
}

export async function deleteTrackFile(file: string): Promise<void> {
  try {
    await run('readwrite', (s) => s.delete(file));
  } catch {
    // silinemezse liste yine de güncellenir
  }
  const url = urlCache.get(file);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(file);
  }
}
