import { useEffect, useState, useCallback } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  CaptureSessionRecord,
  EventRecord,
  EventStatus,
  GalleryAnalyticRecord,
  GalleryRecord,
  PhotoRecord,
  UploadQueueRecord,
} from '@/src/types/frame';
import { generateId, slugify } from '@/src/lib/utils';
import { DEMO_PHOTO_ASSETS } from '@/src/lib/demoSeed';

export function useStudioData() {
  const { user, authReady, profile, getToken } = useAuth();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [galleries, setGalleries] = useState<GalleryRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [captureSessions, setCaptureSessions] = useState<CaptureSessionRecord[]>([]);
  const [uploadQueue, setUploadQueue] = useState<UploadQueueRecord[]>([]);
  const [analytics, setAnalytics] = useState<GalleryAnalyticRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setEvents([]);
      setGalleries([]);
      setPhotos([]);
      setCaptureSessions([]);
      setUploadQueue([]);
      setAnalytics([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const uid = user.uid;

    const unsubEvents = onSnapshot(
      query(collection(db, 'events'), where('photographerId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as EventRecord);
        list.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
        setEvents(list);
        setLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'events')
    );

    const unsubGalleries = onSnapshot(
      query(collection(db, 'galleries'), where('photographerId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as GalleryRecord);
        list.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
        setGalleries(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'galleries')
    );

    const unsubPhotos = onSnapshot(
      query(collection(db, 'photos'), where('photographerId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PhotoRecord);
        list.sort((a, b) => (b.capturedAt || '').localeCompare(a.capturedAt || ''));
        setPhotos(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'photos')
    );

    const unsubSessions = onSnapshot(
      query(collection(db, 'capture_sessions'), where('photographerId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CaptureSessionRecord);
        setCaptureSessions(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'capture_sessions')
    );

    const unsubQueue = onSnapshot(
      query(collection(db, 'upload_queue'), where('photographerId', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UploadQueueRecord);
        setUploadQueue(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'upload_queue')
    );

    const unsubAnalytics = onSnapshot(
      query(collection(db, 'gallery_analytics'), where('photographerId', '==', uid)),
      (snap) => {
        setAnalytics(snap.docs.map((d) => d.data() as GalleryAnalyticRecord));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'gallery_analytics')
    );

    return () => {
      unsubEvents();
      unsubGalleries();
      unsubPhotos();
      unsubSessions();
      unsubQueue();
      unsubAnalytics();
    };
  }, [authReady, user]);

  const createEvent = useCallback(
    async (input: {
      name: string;
      description: string;
      eventDate: string;
      location: string;
      photographerName: string;
      coverImage: string;
      status: EventStatus;
      slug: string;
      isPublic: boolean;
    }) => {
      if (!user) throw new Error('Usuário não autenticado.');
      const eventId = generateId('evt');
      const galleryId = generateId('gal');
      const uniqueSlug = `${slugify(input.slug || input.name)}-${eventId.slice(-4)}`;
      const cover = input.coverImage.trim() || DEMO_PHOTO_ASSETS.wedding1;

      const batch = writeBatch(db);

      batch.set(doc(db, 'events', eventId), {
        id: eventId,
        photographerId: user.uid,
        name: input.name.trim(),
        description: input.description.trim(),
        eventDate: input.eventDate,
        location: input.location.trim(),
        photographerName:
          input.photographerName.trim() || profile?.fullName || user.displayName || 'Fotógrafo',
        coverImage: cover,
        status: input.status,
        slug: uniqueSlug,
        isPublic: input.isPublic,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const isPublished = input.status === 'active';

      batch.set(doc(db, 'galleries', galleryId), {
        id: galleryId,
        photographerId: user.uid,
        eventId,
        title: input.name.trim(),
        slug: uniqueSlug,
        description: input.description.trim(),
        eventDate: input.eventDate,
        coverImage: cover,
        isPublic: input.isPublic,
        isPublished,
        hasPassword: false,
        downloadsEnabled: true,
        isArchived: input.status === 'archived',
        photoCount: 0,
        accentTone: '#B99A65',
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
        const token = await getToken();
        if (token) {
          await fetch(`/api/galleries/${galleryId}/config`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              isPublic: input.isPublic,
              isPublished,
              downloadsEnabled: true,
            }),
          });
        }
        return { eventId, galleryId, slug: uniqueSlug };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `events/${eventId}`);
      }
    },
    [user, profile, getToken]
  );

  const updateEvent = useCallback(
    async (
      eventId: string,
      updates: {
        name: string;
        description: string;
        eventDate: string;
        location: string;
        photographerName: string;
        coverImage: string;
        status: EventStatus;
        slug: string;
        isPublic: boolean;
      }
    ) => {
      if (!user) return;
      const cleanSlug = slugify(updates.slug || updates.name);
      try {
        await updateDoc(doc(db, 'events', eventId), {
          name: updates.name.trim(),
          description: updates.description.trim(),
          eventDate: updates.eventDate,
          location: updates.location.trim(),
          photographerName: updates.photographerName.trim(),
          coverImage: updates.coverImage.trim(),
          status: updates.status,
          slug: cleanSlug,
          isPublic: updates.isPublic,
          updatedAt: serverTimestamp(),
        });

        const linkedGallery = galleries.find((g) => g.eventId === eventId);
        if (linkedGallery) {
          await updateDoc(doc(db, 'galleries', linkedGallery.id), {
            title: updates.name.trim(),
            description: updates.description.trim(),
            eventDate: updates.eventDate,
            coverImage: updates.coverImage.trim(),
            slug: cleanSlug,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
      }
    },
    [user, galleries]
  );

  const archiveEvent = useCallback(
    async (eventId: string, archive: boolean) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'events', eventId), {
          status: archive ? 'archived' : 'active',
          updatedAt: serverTimestamp(),
        });
        const linkedGallery = galleries.find((g) => g.eventId === eventId);
        if (linkedGallery) {
          await updateDoc(doc(db, 'galleries', linkedGallery.id), {
            isArchived: archive,
            isPublished: archive ? false : linkedGallery.isPublished,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
      }
    },
    [user, galleries]
  );

  const deleteEvent = useCallback(
    async (eventId: string) => {
      if (!user) return;
      const linkedGallery = galleries.find((g) => g.eventId === eventId);
      const eventPhotos = photos.filter((p) => p.eventId === eventId);
      const batch = writeBatch(db);
      for (const p of eventPhotos) {
        batch.delete(doc(db, 'photos', p.id));
      }
      if (linkedGallery) {
        batch.delete(doc(db, 'galleries', linkedGallery.id));
      }
      batch.delete(doc(db, 'events', eventId));

      try {
        await batch.commit();
        const token = await getToken();
        if (token) {
          for (const p of eventPhotos) {
            if (!p.isDemo) {
              void fetch(`/api/photos/${p.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
              }).catch(() => undefined);
            }
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
      }
    },
    [user, galleries, photos, getToken]
  );

  const updateGalleryConfig = useCallback(
    async (
      galleryId: string,
      updates: {
        title?: string;
        description?: string;
        coverImage?: string;
        eventDate?: string;
        slug?: string;
        isPublic?: boolean;
        isPublished?: boolean;
        downloadsEnabled?: boolean;
        isArchived?: boolean;
        hasPassword?: boolean;
        newPassword?: string;
        clearPassword?: boolean;
      }
    ) => {
      if (!user) return;
      const current = galleries.find((g) => g.id === galleryId);
      if (!current) return;

      const nextIsPublic = updates.isPublic ?? current.isPublic;
      const nextIsPublished = updates.isPublished ?? current.isPublished;
      const nextDownloadsEnabled = updates.downloadsEnabled ?? current.downloadsEnabled;
      const nextIsArchived = updates.isArchived ?? current.isArchived;
      const nextHasPassword = updates.clearPassword
        ? false
        : updates.newPassword
        ? true
        : updates.hasPassword ?? current.hasPassword;

      const batch = writeBatch(db);
      const galleryRef = doc(db, 'galleries', galleryId);

      const galleryPayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (updates.title !== undefined) galleryPayload.title = updates.title.trim();
      if (updates.description !== undefined) galleryPayload.description = updates.description.trim();
      if (updates.coverImage !== undefined) galleryPayload.coverImage = updates.coverImage.trim();
      if (updates.eventDate !== undefined) galleryPayload.eventDate = updates.eventDate;
      if (updates.slug !== undefined) galleryPayload.slug = slugify(updates.slug);

      const hasFlagChanges =
        updates.isPublic !== undefined ||
        updates.isPublished !== undefined ||
        updates.downloadsEnabled !== undefined ||
        updates.isArchived !== undefined ||
        updates.hasPassword !== undefined ||
        Boolean(updates.newPassword) ||
        Boolean(updates.clearPassword);

      if (hasFlagChanges) {
        galleryPayload.isPublic = nextIsPublic;
        galleryPayload.isPublished = nextIsPublished;
        galleryPayload.hasPassword = nextHasPassword;
        galleryPayload.downloadsEnabled = nextDownloadsEnabled;
        galleryPayload.isArchived = nextIsArchived;

        // Cascade public visibility to photos (denormalized flag for Pillar-8 compliant list queries)
        const shouldExposeInPublicQuery =
          nextIsPublic && nextIsPublished && !nextIsArchived && !nextHasPassword;
        const galleryPhotos = photos.filter((p) => p.galleryId === galleryId);
        for (const p of galleryPhotos) {
          if (p.isGalleryPublic !== shouldExposeInPublicQuery) {
            batch.update(doc(db, 'photos', p.id), {
              isGalleryPublic: shouldExposeInPublicQuery,
            });
          }
        }
      }

      batch.update(galleryRef, galleryPayload);

      try {
        await batch.commit();
        const token = await getToken();
        if (token) {
          await fetch(`/api/galleries/${galleryId}/config`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              isPublic: nextIsPublic,
              isPublished: nextIsPublished,
              downloadsEnabled: nextDownloadsEnabled,
              password: updates.newPassword,
              clearPassword: updates.clearPassword,
            }),
          });

          if (nextHasPassword) {
            const galleryPhotos = photos
              .filter((p) => p.galleryId === galleryId && p.uploadStatus === 'completed')
              .map((p) => ({
                id: p.id,
                originalFilename: p.originalFilename,
                storagePath: p.storagePath,
                thumbnailPath: p.thumbnailPath,
                fileSize: p.fileSize,
                mimeType: p.mimeType,
                capturedAt: p.capturedAt,
                isDemo: p.isDemo,
              }));
            await fetch(`/api/galleries/${galleryId}/manifest`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ photos: galleryPhotos }),
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `galleries/${galleryId}`);
      }
    },
    [user, galleries, photos, getToken]
  );

  const deletePhoto = useCallback(
    async (photo: PhotoRecord) => {
      if (!user) return;
      const batch = writeBatch(db);
      batch.delete(doc(db, 'photos', photo.id));
      const gal = galleries.find((g) => g.id === photo.galleryId);
      if (gal && gal.photoCount > 0) {
        batch.update(doc(db, 'galleries', gal.id), {
          photoCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
        if (!photo.isDemo) {
          const token = await getToken();
          if (token) {
            await fetch(`/api/photos/${photo.id}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `photos/${photo.id}`);
      }
    },
    [user, galleries, getToken]
  );

  return {
    events,
    galleries,
    photos,
    captureSessions,
    uploadQueue,
    analytics,
    loading,
    createEvent,
    updateEvent,
    archiveEvent,
    deleteEvent,
    updateGalleryConfig,
    deletePhoto,
  };
}
