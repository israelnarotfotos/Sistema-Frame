import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { generateId } from '@/src/lib/utils';

export const DEMO_PHOTO_ASSETS = {
  wedding1: '/src/assets/images/wedding_marina_rafael_1796402283749.jpg',
  wedding2: '/src/assets/images/wedding_toast_celebration_1796402284041.jpg',
  corp1: '/src/assets/images/corporate_gala_2026_1796402283867.jpg',
  corp2: '/src/assets/images/corporate_keynote_moment_1796402284085.jpg',
  bday1: '/src/assets/images/festa_15_anos_portrait_1796402284951.jpg',
  bday2: '/src/assets/images/festa_15_anos_dance_1796402285351.jpg',
};

interface DemoSpec {
  eventTitle: string;
  description: string;
  eventDate: string;
  location: string;
  slugPrefix: string;
  coverImage: string;
  photos: Array<{
    filename: string;
    path: string;
    fileSize: number;
    capturedAt: string;
  }>;
}

const DEMO_SPECS: DemoSpec[] = [
  {
    eventTitle: 'Casamento — Marina e Rafael',
    description:
      'Cerimônia ao pôr do sol e recepção no pátio histórico. Seleção editorial entregue em tempo real aos convidados.',
    eventDate: '2026-11-14',
    location: 'Fazenda Vila Rica · Itatiba, SP',
    slugPrefix: 'casamento-marina-e-rafael',
    coverImage: DEMO_PHOTO_ASSETS.wedding1,
    photos: [
      {
        filename: 'EOSR8_0412_Marina_Rafael_Arcos.jpg',
        path: DEMO_PHOTO_ASSETS.wedding1,
        fileSize: 4820400,
        capturedAt: '2026-11-14T17:42:10Z',
      },
      {
        filename: 'EOSR8_0589_Brinde_Pavilhao.jpg',
        path: DEMO_PHOTO_ASSETS.wedding2,
        fileSize: 4310200,
        capturedAt: '2026-11-14T21:15:32Z',
      },
    ],
  },
  {
    eventTitle: 'Evento corporativo — Confraternização 2026',
    description:
      'Encontro anual de liderança e jantar de premiação no átrio central. Cobertura documental para imprensa interna e convidados.',
    eventDate: '2026-12-03',
    location: 'Átrio Paulista · São Paulo, SP',
    slugPrefix: 'confraternizacao-2026',
    coverImage: DEMO_PHOTO_ASSETS.corp1,
    photos: [
      {
        filename: 'EOSR8_0118_Atrio_Recepcao.jpg',
        path: DEMO_PHOTO_ASSETS.corp1,
        fileSize: 5190800,
        capturedAt: '2026-12-03T19:30:05Z',
      },
      {
        filename: 'EOSR8_0244_Palestra_Abertura.jpg',
        path: DEMO_PHOTO_ASSETS.corp2,
        fileSize: 3980500,
        capturedAt: '2026-12-03T20:18:40Z',
      },
    ],
  },
  {
    eventTitle: 'Aniversário — Festa de 15 anos',
    description:
      'Celebração clássica com valsa e pista iluminada. Galeria instantânea via QR Code nas mesas dos convidados.',
    eventDate: '2026-10-25',
    location: 'Palacete Jardins · Rio de Janeiro, RJ',
    slugPrefix: 'festa-de-15-anos',
    coverImage: DEMO_PHOTO_ASSETS.bday1,
    photos: [
      {
        filename: 'EOSR8_0801_Retrato_Salao.jpg',
        path: DEMO_PHOTO_ASSETS.bday1,
        fileSize: 4650000,
        capturedAt: '2026-10-25T21:05:19Z',
      },
      {
        filename: 'EOSR8_0934_Pista_Luzes.jpg',
        path: DEMO_PHOTO_ASSETS.bday2,
        fileSize: 4410900,
        capturedAt: '2026-10-25T23:20:44Z',
      },
    ],
  },
];

export async function seedDemoEventsIfEmpty(
  photographerId: string,
  photographerName: string,
  idToken?: string
): Promise<boolean> {
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'events'), where('photographerId', '==', photographerId))
    );
    if (!existingSnap.empty) {
      return false;
    }

    const uidSuffix = photographerId.slice(0, 5).toLowerCase().replace(/[^a-z0-9]/g, 'x');
    const eventsBatch = writeBatch(db);
    const galleriesBatch = writeBatch(db);
    const photosBatch = writeBatch(db);
    const galleryIdsToConfig: string[] = [];

    for (const spec of DEMO_SPECS) {
      const eventId = generateId('evt');
      const galleryId = generateId('gal');
      const slug = `${spec.slugPrefix}-${uidSuffix}`;
      galleryIdsToConfig.push(galleryId);

      eventsBatch.set(doc(db, 'events', eventId), {
        id: eventId,
        photographerId,
        name: spec.eventTitle,
        description: spec.description,
        eventDate: spec.eventDate,
        location: spec.location,
        photographerName,
        coverImage: spec.coverImage,
        status: 'active',
        slug,
        isPublic: true,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      galleriesBatch.set(doc(db, 'galleries', galleryId), {
        id: galleryId,
        photographerId,
        eventId,
        title: spec.eventTitle,
        slug,
        description: spec.description,
        eventDate: spec.eventDate,
        coverImage: spec.coverImage,
        isPublic: true,
        isPublished: true,
        hasPassword: false,
        downloadsEnabled: true,
        isArchived: false,
        photoCount: spec.photos.length,
        accentTone: '#B99A65',
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const p of spec.photos) {
        const photoId = generateId('pho');
        photosBatch.set(doc(db, 'photos', photoId), {
          id: photoId,
          photographerId,
          eventId,
          galleryId,
          originalFilename: p.filename,
          internalFilename: p.filename,
          storagePath: p.path,
          thumbnailPath: p.path,
          fileSize: p.fileSize,
          mimeType: 'image/jpeg',
          uploadStatus: 'completed',
          isGalleryPublic: true,
          isDemo: true,
          capturedAt: p.capturedAt,
          createdAt: serverTimestamp(),
        });
      }
    }

    await eventsBatch.commit();
    await galleriesBatch.commit();
    await photosBatch.commit();

    if (idToken) {
      for (const galleryId of galleryIdsToConfig) {
        void fetch(`/api/galleries/${galleryId}/config`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            isPublic: true,
            isPublished: true,
            downloadsEnabled: true,
          }),
        }).catch(() => undefined);
      }
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'events/seed');
  }
}

export async function clearDemoData(photographerId: string): Promise<number> {
  try {
    const [eventsSnap, galleriesSnap, photosSnap] = await Promise.all([
      getDocs(query(collection(db, 'events'), where('photographerId', '==', photographerId))),
      getDocs(query(collection(db, 'galleries'), where('photographerId', '==', photographerId))),
      getDocs(query(collection(db, 'photos'), where('photographerId', '==', photographerId))),
    ]);

    const batch = writeBatch(db);
    let count = 0;

    for (const d of photosSnap.docs) {
      if (d.data().isDemo === true) {
        batch.delete(d.ref);
        count++;
      }
    }
    for (const d of galleriesSnap.docs) {
      if (d.data().isDemo === true) {
        batch.delete(d.ref);
        count++;
      }
    }
    for (const d of eventsSnap.docs) {
      if (d.data().isDemo === true) {
        batch.delete(d.ref);
        count++;
      }
    }

    if (count > 0) {
      await batch.commit();
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'demo/clear');
  }
}
