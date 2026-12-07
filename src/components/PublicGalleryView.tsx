import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Share2,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '@/src/lib/firebase';
import { GalleryRecord, PhotoRecord } from '@/src/types/frame';
import { formatDateBR, generateId, getPublicGalleryUrl } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';

interface PublicGalleryViewProps {
  slug: string;
  onExitToAdmin?: () => void;
  isAdminUser?: boolean;
}

export function PublicGalleryView({
  slug,
  onExitToAdmin,
  isAdminUser,
}: PublicGalleryViewProps) {
  const [gallery, setGallery] = useState<GalleryRecord | null>(null);
  const [photos, setPhotos] = useState<PhotoRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [unlockToken, setUnlockToken] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [visibleLimit, setVisibleLimit] = useState(24);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Real-time gallery metadata listener
  useEffect(() => {
    setLoading(true);
    setNotFound(false);

    const q = query(
      collection(db, 'galleries'),
      where('slug', '==', slug),
      where('isPublic', '==', true),
      where('isPublished', '==', true),
      where('isArchived', '==', false),
      limit(1)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setGallery(null);
          setNotFound(true);
          setLoading(false);
          return;
        }
        const gal = snap.docs[0].data() as GalleryRecord;
        setGallery(gal);
        setNotFound(false);
        setLoading(false);

        // Log view analytic once per mount
        const analyticId = generateId('ana');
        void setDoc(doc(db, 'gallery_analytics', analyticId), {
          id: analyticId,
          photographerId: gal.photographerId,
          galleryId: gal.id,
          eventType: 'view',
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      },
      () => {
        setNotFound(true);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [slug]);

  // Real-time photo stream when public and not password-locked
  useEffect(() => {
    if (!gallery) return;
    if (gallery.hasPassword) {
      if (!unlockToken) {
        setPhotos([]);
        return;
      }
      void fetch(`/api/galleries/${gallery.id}/protected-photos`, {
        headers: { 'x-gallery-token': unlockToken },
      })
        .then((r) => (r.ok ? r.json() : { photos: [] }))
        .then((data: { photos: PhotoRecord[] }) => {
          setPhotos(data.photos || []);
        })
        .catch(() => setPhotos([]));
      return;
    }

    const q = query(
      collection(db, 'photos'),
      where('galleryId', '==', gallery.id),
      where('isGalleryPublic', '==', true),
      where('uploadStatus', '==', 'completed')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PhotoRecord);
        list.sort((a, b) => (b.capturedAt || '').localeCompare(a.capturedAt || ''));
        setPhotos(list);
      },
      () => {
        setPhotos([]);
      }
    );

    return () => unsub();
  }, [gallery, unlockToken]);

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : Math.min(photos.length - 1, i + 1)));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, photos.length]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gallery) return;
    setUnlocking(true);
    try {
      const res = await fetch(`/api/galleries/${gallery.id}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as {
        unlocked?: boolean;
        unlockToken?: string;
        error?: string;
      };
      if (!res.ok || !data.unlockToken) {
        throw new Error(data.error || 'Senha inválida.');
      }
      setUnlockToken(data.unlockToken);
      toast.success('Galeria desbloqueada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Senha incorreta.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleDownloadPhoto = async (photo: PhotoRecord) => {
    if (!gallery || !gallery.downloadsEnabled) {
      toast.error('Downloads desativados pelo fotógrafo.');
      return;
    }

    setDownloadingId(photo.id);
    try {
      const url = photo.isDemo
        ? photo.storagePath
        : unlockToken
        ? `${photo.storagePath}?unlock=${encodeURIComponent(unlockToken)}`
        : photo.storagePath;

      const response = await fetch(url);
      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || 'Falha ao baixar a fotografia.');
      }

      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `FRAME_${gallery.slug}_${photo.originalFilename}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);

      // Record download analytic
      const analyticId = generateId('ana');
      void setDoc(doc(db, 'gallery_analytics', analyticId), {
        id: analyticId,
        photographerId: gallery.photographerId,
        galleryId: gallery.id,
        eventType: 'download',
        photoId: photo.id,
        createdAt: serverTimestamp(),
      }).catch(() => undefined);

      toast.success('Download concluído.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro no download.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleShareLink = async () => {
    if (!gallery) return;
    const url = getPublicGalleryUrl(gallery.slug);
    if (navigator.share) {
      try {
        await navigator.share({
          title: gallery.title,
          text: `Confira a galeria de fotografias: ${gallery.title}`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    toast.success('Link da galeria copiado.');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-8">
        <p className="font-editorial text-2xl text-[#111111]">
          Carregando galeria...
        </p>
      </div>
    );
  }

  if (notFound || !gallery) {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#111111]/10 p-8 text-center space-y-4">
          <p className="font-editorial text-sm tracking-[0.22em] uppercase text-[#8C8C8C]">
            FRAME
          </p>
          <h1 className="font-editorial text-3xl text-[#111111]">
            Galeria indisponível
          </h1>
          <p className="text-sm text-[#8C8C8C]">
            Esta galeria pode estar privada, arquivada ou ainda não foi
            publicada pelo fotógrafo.
          </p>
          {onExitToAdmin && (
            <Button variant="outline" onClick={onExitToAdmin}>
              Voltar ao início
            </Button>
          )}
        </div>
      </div>
    );
  }

  const visiblePhotos = photos.slice(0, visibleLimit);
  const activeLightboxPhoto =
    lightboxIndex !== null ? photos[lightboxIndex] || null : null;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111111] flex flex-col">
      {/* Guest Top Header */}
      <header className="border-b border-[#111111]/10 bg-white/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            {onExitToAdmin && (
              <button
                type="button"
                onClick={onExitToAdmin}
                className="inline-flex items-center gap-1.5 text-xs text-[#8C8C8C] hover:text-[#111111] transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isAdminUser ? 'Painel' : 'Início'}</span>
              </button>
            )}
            <span className="font-editorial text-xl tracking-[0.16em] text-[#111111] whitespace-nowrap shrink-0">
              FRAME
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Button variant="outline" size="sm" onClick={handleShareLink}>
              <Share2 className="w-3.5 h-3.5" />
              <span>Compartilhar</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Editorial Gallery Cover Hero */}
      <section className="relative bg-[#111111] text-white overflow-hidden">
        {gallery.coverImage && (
          <img
            src={gallery.coverImage}
            alt={gallery.title}
            referrerPolicy="no-referrer"
            className="w-full h-[340px] sm:h-[440px] object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#111111] via-[#111111]/45 to-transparent flex items-end">
          <div className="max-w-7xl w-full mx-auto px-5 sm:px-8 pb-10 sm:pb-12 space-y-2">
            <p className="text-xs tracking-[0.18em] uppercase text-[#B99A65]">
              {gallery.isDemo ? 'Demonstração · ' : ''}
              {formatDateBR(gallery.eventDate)} ·{' '}
              <span className="tabular-nums">{photos.length}</span> fotografia(s)
            </p>
            <h1
              className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-normal tracking-tight text-white"
              style={{ textWrap: 'balance' }}
            >
              {gallery.title}
            </h1>
            {gallery.description && (
              <p className="text-sm sm:text-base text-white/80 max-w-2xl">
                {gallery.description}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-10 sm:py-14">
        {gallery.hasPassword && !unlockToken ? (
          <div className="max-w-md mx-auto bg-[#F7F5F0] border border-[#111111]/12 p-8 space-y-5 text-center">
            <Lock className="w-6 h-6 text-[#B99A65] mx-auto" />
            <div className="space-y-1">
              <h2 className="font-editorial text-2xl text-[#111111]">
                Galeria protegida por senha
              </h2>
              <p className="text-xs text-[#8C8C8C]">
                Digite a senha fornecida pelo fotógrafo ou organizadores do
                evento.
              </p>
            </div>
            <form onSubmit={handleUnlock} className="space-y-3">
              <Input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Senha de acesso"
                required
              />
              <Button type="submit" className="w-full" disabled={unlocking}>
                {unlocking ? 'Verificando...' : 'Acessar fotografias'}
              </Button>
            </form>
          </div>
        ) : photos.length === 0 ? (
          <div className="py-20 text-center space-y-2">
            <p className="font-editorial text-3xl text-[#111111]">
              As fotografias aparecerão aqui ao vivo
            </p>
            <p className="text-sm text-[#8C8C8C]">
              Não é necessário atualizar a página — cada nova imagem é exibida
              automaticamente.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
              {visiblePhotos.map((photo, idx) => (
                <figure
                  key={photo.id}
                  className="break-inside-avoid group relative bg-[#F7F5F0] overflow-hidden border border-[#111111]/10"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <img
                      src={photo.thumbnailPath}
                      alt={photo.originalFilename}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-auto object-cover transition-transform duration-300 group-hover:scale-[1.015]"
                    />
                  </button>

                  {gallery.downloadsEnabled && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDownloadPhoto(photo);
                      }}
                      disabled={downloadingId === photo.id}
                      aria-label={`Baixar ${photo.originalFilename}`}
                      className="absolute bottom-3 right-3 h-10 px-3.5 bg-[#111111]/90 text-white text-xs font-medium inline-flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-[#111111] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>
                        {downloadingId === photo.id ? 'Baixando...' : 'Baixar'}
                      </span>
                    </button>
                  )}
                </figure>
              ))}
            </div>

            {visibleLimit < photos.length && (
              <div className="text-center pt-4">
                <Button
                  variant="outline"
                  onClick={() => setVisibleLimit((l) => l + 24)}
                >
                  Carregar mais fotografias ({photos.length - visibleLimit} restantes)
                </Button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Lightbox Modal */}
      {activeLightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#111111]/95 text-white flex flex-col"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between px-5 sm:px-8 h-16 border-b border-white/10">
            <span className="text-xs font-mono text-white/75 truncate max-w-[60vw]">
              {activeLightboxPhoto.originalFilename} ·{' '}
              <span className="tabular-nums">
                {(lightboxIndex ?? 0) + 1} / {photos.length}
              </span>
            </span>
            <div className="flex items-center gap-3">
              {gallery.downloadsEnabled && (
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => void handleDownloadPhoto(activeLightboxPhoto)}
                  disabled={downloadingId === activeLightboxPhoto.id}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {downloadingId === activeLightboxPhoto.id
                      ? 'Baixando...'
                      : 'Baixar original'}
                  </span>
                </Button>
              )}
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                className="h-10 w-10 inline-flex items-center justify-center text-white/80 hover:text-white cursor-pointer"
                aria-label="Fechar visualização"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 relative flex items-center justify-center p-4 sm:p-10 min-h-0">
            <button
              type="button"
              onClick={() =>
                setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)))
              }
              disabled={lightboxIndex === 0}
              className="absolute left-3 sm:left-6 h-11 w-11 inline-flex items-center justify-center bg-[#111111]/70 text-white disabled:opacity-25 hover:bg-[#202020] cursor-pointer"
              aria-label="Fotografia anterior"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <img
              src={activeLightboxPhoto.thumbnailPath}
              alt={activeLightboxPhoto.originalFilename}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain"
            />

            <button
              type="button"
              onClick={() =>
                setLightboxIndex((i) =>
                  i === null ? null : Math.min(photos.length - 1, i + 1)
                )
              }
              disabled={lightboxIndex === photos.length - 1}
              className="absolute right-3 sm:right-6 h-11 w-11 inline-flex items-center justify-center bg-[#111111]/70 text-white disabled:opacity-25 hover:bg-[#202020] cursor-pointer"
              aria-label="Próxima fotografia"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <footer className="border-t border-[#111111]/10 bg-[#F7F5F0] py-6">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#8C8C8C]">
          <span>FRAME · Galeria de Evento</span>
          <span>Atualização automática ativa</span>
        </div>
      </footer>
    </div>
  );
}
