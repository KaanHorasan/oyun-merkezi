// Telefonda (Android/iOS) müzik dosyaları: seçilen dosya uygulamanın kendi belge klasörüne kopyalanır,
// böylece özgün dosya silinse ya da önbellek temizlense bile müzik kaybolmaz.
// Web için aynı arayüzü sunan musicFiles.web.ts kullanılır (Metro platforma göre dosyayı kendisi seçer).
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { MAX_FILE_BYTES, fileExtension, isAudioFile, newFileId, titleFromFileName } from './musicLibraryCore';
import type { PickOutcome } from './musicLibraryCore';

// iOS'ta belge klasörünün tam yolu güncellemelerde değişebilir; bu yüzden yalnızca dosya adı saklanır,
// tam adres her seferinde buradan kurulur.
const musicDir = () => new Directory(Paths.document, 'music');

/**
 * Sistem dosya seçicisini açar, seçilen sesi uygulama klasörüne kopyalar.
 * onPicked: kullanıcı bir dosya seçtiği an (kopyalama başlamadan) çağrılır.
 */
export async function pickAndStoreTrack(onPicked: () => void): Promise<PickOutcome> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: 'audio/*',
      copyToCacheDirectory: true, // expo-file-system'ın dosyayı hemen okuyabilmesi için gerekli
      multiple: false,
    });
    if (result.canceled || !result.assets?.length) return { ok: false, reason: 'cancelled' };
    onPicked();

    const asset = result.assets[0];
    const source = new File(asset.uri);
    try {
      if (!isAudioFile(asset.name, asset.mimeType)) return { ok: false, reason: 'not-audio' };
      if (source.size > MAX_FILE_BYTES) return { ok: false, reason: 'too-large' };

      const dir = musicDir();
      dir.create({ idempotent: true, intermediates: true });
      const fileName = newFileId() + fileExtension(asset.name);
      const dest = new File(dir, fileName);
      await source.copy(dest);
      if (!dest.exists || dest.size === 0) {
        try {
          dest.delete();
        } catch {
          // önemli değil
        }
        return { ok: false, reason: 'failed' };
      }
      return { ok: true, name: titleFromFileName(asset.name), file: fileName };
    } finally {
      try {
        source.delete(); // önbellekteki geçici kopya artık gereksiz
      } catch {
        // önemli değil
      }
    }
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/** Çalar için dosya adresi; dosya yoksa null. */
export async function getTrackUri(file: string): Promise<string | null> {
  try {
    const f = new File(musicDir(), file);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

export async function deleteTrackFile(file: string): Promise<void> {
  try {
    const f = new File(musicDir(), file);
    if (f.exists) f.delete();
  } catch {
    // silinemezse liste yine de güncellenir
  }
}
