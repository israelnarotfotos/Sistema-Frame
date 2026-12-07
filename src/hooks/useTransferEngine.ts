import { useState, useCallback, useRef } from 'react';
import { doc, increment, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/contexts/AuthContext';
import { createThumbnailBlob, generateId } from '@/src/lib/utils';
import { GalleryRecord } from '@/src/types/frame';

interface PendingFileEntry {
  queueId: string;
  photoId: string;
  file: File;
  gallery: GalleryRecord;
  attempts: number;
}

export function useTransferEngine() {
  const { user, getToken } = useAuth();
  const [isProcessing, setIsProcessing] = useState(false);
  const pendingFilesRef = useRef<Map<string, PendingFileEntry>>(new Map());

  const processSingleUpload = useCallback(
    async (entry: PendingFileEntry): Promise<{ ok: boolean; error?: string }> => {
      if (!user) return { ok: false, error: 'Sessão encerrada.' };
      const { queueId, photoId, file, gallery } = entry;
      const queueRef = doc(db, 'upload_queue', queueId);
      const photoRef = doc(db, 'photos', photoId);

      try {
        await updateDoc(queueRef, {
          status: 'uploading',
          attempts: entry.attempts + 1,
          errorMessage: '',
          updatedAt: serverTimestamp(),
        });

        const token = await getToken();
        if (!token) throw new Error('Token de autenticação indisponível.');

        const thumbBlob = await createThumbnailBlob(file);
        const formData = new FormData();
        formData.append('galleryId', gallery.id);
        formData.append('eventId', gallery.eventId);
        formData.append('photoId', photoId);
        formData.append('original', file, file.name);
        formData.append('thumbnail', thumbBlob, `${photoId}_thumb.jpg`);

        const response = await fetch('/api/photos/upload', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });

        const payload = (await response.json()) as {
          error?: string;
          internalFilename?: string;
          storagePath?: string;
          thumbnailPath?: string;
          fileSize?: number;
          mimeType?: string;
        };

        if (!response.ok) {
          throw new Error(payload.error || 'Falha no servidor de mídia.');
        }

        const isGalleryPublic =
          gallery.isPublic && gallery.isPublished && !gallery.isArchived && !gallery.hasPassword;

        const batch = writeBatch(db);
        batch.set(photoRef, {
          id: photoId,
          photographerId: user.uid,
          eventId: gallery.eventId,
          galleryId: gallery.id,
          originalFilename: file.name.slice(0, 240),
          internalFilename: payload.internalFilename || `${photoId}.jpg`,
          storagePath: payload.storagePath || `/api/photos/${photoId}/download`,
          thumbnailPath: payload.thumbnailPath || `/api/photos/${photoId}/download`,
          fileSize: payload.fileSize || file.size,
          mimeType: payload.mimeType || file.type || 'image/jpeg',
          uploadStatus: 'completed',
          isGalleryPublic,
          isDemo: false,
          capturedAt: new Date(file.lastModified || Date.now()).toISOString(),
          createdAt: serverTimestamp(),
        });

        batch.update(doc(db, 'galleries', gallery.id), {
          photoCount: increment(1),
          updatedAt: serverTimestamp(),
        });

        batch.update(queueRef, {
          status: 'completed',
          attempts: entry.attempts + 1,
          errorMessage: '',
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        pendingFilesRef.current.delete(queueId);
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Falha temporária durante transferência.';
        entry.attempts += 1;
        try {
          await updateDoc(queueRef, {
            status: 'failed',
            attempts: entry.attempts,
            errorMessage: message.slice(0, 400),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // ignore secondary update error
        }
        return { ok: false, error: message };
      }
    },
    [user, getToken]
  );

  const enqueueFiles = useCallback(
    async (
      files: File[],
      gallery: GalleryRecord,
      onProgress?: (stats: { uploaded: number; failed: number }) => void
    ) => {
      if (!user || files.length === 0) return { uploaded: 0, failed: 0 };
      setIsProcessing(true);

      let uploaded = 0;
      let failed = 0;

      const entries: PendingFileEntry[] = [];
      for (const file of files) {
        const queueId = generateId('que');
        const photoId = generateId('pho');

        try {
          await setDoc(doc(db, 'upload_queue', queueId), {
            id: queueId,
            photographerId: user.uid,
            galleryId: gallery.id,
            eventId: gallery.eventId,
            photoId,
            filename: file.name.slice(0, 240),
            fileSize: file.size,
            mimeType: file.type || 'image/jpeg',
            status: 'pending',
            attempts: 0,
            errorMessage: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `upload_queue/${queueId}`);
        }

        const entry: PendingFileEntry = {
          queueId,
          photoId,
          file,
          gallery,
          attempts: 0,
        };
        pendingFilesRef.current.set(queueId, entry);
        entries.push(entry);
      }

      for (const entry of entries) {
        let result = await processSingleUpload(entry);
        // Automatic retry once after brief backoff if failed due to transient issue (not duplicate 409)
        if (!result.ok && result.error && !result.error.includes('já foi enviada')) {
          await new Promise((r) => setTimeout(r, 900));
          result = await processSingleUpload(entry);
        }

        if (result.ok) {
          uploaded += 1;
        } else {
          failed += 1;
        }
        onProgress?.({ uploaded, failed });
      }

      setIsProcessing(false);
      return { uploaded, failed };
    },
    [user, processSingleUpload]
  );

  const retryQueueItem = useCallback(
    async (queueId: string): Promise<{ ok: boolean; error?: string }> => {
      const entry = pendingFilesRef.current.get(queueId);
      if (!entry) {
        return {
          ok: false,
          error:
            'O arquivo original não está mais na memória desta aba. Selecione-o novamente para reenviar.',
        };
      }
      setIsProcessing(true);
      const res = await processSingleUpload(entry);
      setIsProcessing(false);
      return res;
    },
    [processSingleUpload]
  );

  const canRetryLocally = useCallback((queueId: string) => {
    return pendingFilesRef.current.has(queueId);
  }, []);

  return {
    isProcessing,
    enqueueFiles,
    retryQueueItem,
    canRetryLocally,
  };
}
