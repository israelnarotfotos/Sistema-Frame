import React, { useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { AuthProvider, useAuth } from '@/src/contexts/AuthContext';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { AuthScreen } from '@/src/components/AuthScreen';
import { AdminLayout } from '@/src/components/AdminLayout';
import { OverviewView } from '@/src/components/OverviewView';
import { EventsView } from '@/src/components/EventsView';
import { GalleriesView } from '@/src/components/GalleriesView';
import { CaptureCenterView } from '@/src/components/CaptureCenterView';
import { TransfersView } from '@/src/components/TransfersView';
import { SettingsView } from '@/src/components/SettingsView';
import { QRCodeModal } from '@/src/components/QRCodeModal';
import { PublicGalleryView } from '@/src/components/PublicGalleryView';
import { useStudioData } from '@/src/hooks/useStudioData';
import { useTransferEngine } from '@/src/hooks/useTransferEngine';
import { AdminSection, GalleryRecord } from '@/src/types/frame';
import { clearDemoData } from '@/src/lib/demoSeed';
import { db } from '@/src/lib/firebase';

function FrameRouter() {
  const { user, authReady } = useAuth();
  const [publicSlug, setPublicSlug] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('gallery');
  });
  const [sampleSlug, setSampleSlug] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<AdminSection>('overview');
  const [triggerNewEvent, setTriggerNewEvent] = useState(false);
  const [qrGallery, setQrGallery] = useState<GalleryRecord | null>(null);

  const studio = useStudioData();
  const transferEngine = useTransferEngine();

  // Discover an available published public gallery for guest preview from landing page
  useEffect(() => {
    if (user || publicSlug) return;
    const q = query(
      collection(db, 'galleries'),
      where('isPublic', '==', true),
      where('isPublished', '==', true),
      where('isArchived', '==', false),
      limit(1)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          const gal = snap.docs[0].data() as GalleryRecord;
          setSampleSlug(gal.slug);
        } else {
          setSampleSlug(null);
        }
      },
      () => setSampleSlug(null)
    );
    return () => unsub();
  }, [user, publicSlug]);

  const navigateToPublicGallery = (slug: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('gallery', slug);
    window.history.pushState({}, '', url.toString());
    setPublicSlug(slug);
  };

  const exitPublicGallery = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('gallery');
    window.history.pushState({}, '', url.toString());
    setPublicSlug(null);
  };

  useEffect(() => {
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      setPublicSlug(params.get('gallery'));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  if (publicSlug) {
    return (
      <PublicGalleryView
        slug={publicSlug}
        isAdminUser={Boolean(user)}
        onExitToAdmin={exitPublicGallery}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-editorial text-3xl tracking-[0.18em] text-[#111111]">
            FRAME
          </p>
          <p className="text-xs text-[#8C8C8C]">Carregando ambiente do estúdio...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onOpenSampleGallery={
          sampleSlug ? () => navigateToPublicGallery(sampleSlug) : undefined
        }
      />
    );
  }

  const pendingCount = studio.uploadQueue.filter(
    (q) => q.status === 'pending' || q.status === 'uploading' || q.status === 'failed'
  ).length;

  return (
    <AdminLayout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      pendingCount={pendingCount}
    >
      {studio.loading ? (
        <div className="py-20 text-center space-y-2">
          <p className="font-editorial text-2xl text-[#111111]">
            Sincronizando eventos e galerias...
          </p>
        </div>
      ) : (
        <>
          {activeSection === 'overview' && (
            <OverviewView
              events={studio.events}
              galleries={studio.galleries}
              photos={studio.photos}
              captureSessions={studio.captureSessions}
              uploadQueue={studio.uploadQueue}
              onNavigate={setActiveSection}
              onOpenNewEvent={() => {
                setActiveSection('events');
                setTriggerNewEvent(true);
              }}
              onOpenPublicGallery={navigateToPublicGallery}
              onClearDemo={async () => {
                const count = await clearDemoData(user.uid);
                toast.success(`${count} registro(s) de demonstração removido(s).`);
              }}
            />
          )}

          {activeSection === 'events' && (
            <EventsView
              events={studio.events}
              galleries={studio.galleries}
              onCreateEvent={studio.createEvent}
              onUpdateEvent={studio.updateEvent}
              onArchiveEvent={studio.archiveEvent}
              onDeleteEvent={studio.deleteEvent}
              onOpenGalleries={() => setActiveSection('galleries')}
              onOpenPublicGallery={navigateToPublicGallery}
              externalCreateOpen={triggerNewEvent}
              onExternalCreateClose={() => setTriggerNewEvent(false)}
            />
          )}

          {activeSection === 'galleries' && (
            <GalleriesView
              galleries={studio.galleries}
              photos={studio.photos}
              onUpdateGallery={studio.updateGalleryConfig}
              onDeletePhoto={studio.deletePhoto}
              onUploadToGallery={async (files, gallery) => {
                const res = await transferEngine.enqueueFiles(files, gallery);
                if (res.uploaded > 0) {
                  toast.success(`${res.uploaded} fotografia(s) enviada(s).`);
                }
                if (res.failed > 0) {
                  toast.error(`${res.failed} envio(s) falharam.`);
                }
              }}
              onOpenQRCode={(gal) => setQrGallery(gal)}
              onOpenPublicGallery={navigateToPublicGallery}
            />
          )}

          {activeSection === 'capture' && (
            <CaptureCenterView
              galleries={studio.galleries}
              photos={studio.photos}
              captureSessions={studio.captureSessions}
              uploadQueue={studio.uploadQueue}
              isUploading={transferEngine.isProcessing}
              onEnqueueFiles={transferEngine.enqueueFiles}
              onRetryQueueItem={transferEngine.retryQueueItem}
              canRetryLocally={transferEngine.canRetryLocally}
              onNavigateSettings={() => setActiveSection('settings')}
            />
          )}

          {activeSection === 'transfers' && (
            <TransfersView
              uploadQueue={studio.uploadQueue}
              galleries={studio.galleries}
              onRetryQueueItem={transferEngine.retryQueueItem}
              canRetryLocally={transferEngine.canRetryLocally}
            />
          )}

          {activeSection === 'settings' && <SettingsView />}
        </>
      )}

      <QRCodeModal
        gallery={qrGallery}
        onClose={() => setQrGallery(null)}
        onOpenPublicGallery={navigateToPublicGallery}
      />
    </AdminLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <FrameRouter />
        <Toaster position="bottom-right" richColors />
      </AuthProvider>
    </ErrorBoundary>
  );
}
