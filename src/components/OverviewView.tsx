import React from 'react';
import { ArrowUpRight, Camera, FolderKanban, HardDrive, Image as ImageIcon, Plus } from 'lucide-react';
import {
  AdminSection,
  CaptureSessionRecord,
  EventRecord,
  GalleryRecord,
  PhotoRecord,
  UploadQueueRecord,
} from '@/src/types/frame';
import { formatBytes, formatDateBR, formatTimeBR } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';

interface OverviewViewProps {
  events: EventRecord[];
  galleries: GalleryRecord[];
  photos: PhotoRecord[];
  captureSessions: CaptureSessionRecord[];
  uploadQueue: UploadQueueRecord[];
  onNavigate: (section: AdminSection) => void;
  onOpenNewEvent: () => void;
  onOpenPublicGallery: (slug: string) => void;
  onClearDemo: () => Promise<void>;
}

export function OverviewView({
  events,
  galleries,
  photos,
  captureSessions,
  uploadQueue,
  onNavigate,
  onOpenNewEvent,
  onOpenPublicGallery,
  onClearDemo,
}: OverviewViewProps) {
  const [clearingDemo, setClearingDemo] = React.useState(false);

  const activeGalleries = galleries.filter((g) => g.isPublished && !g.isArchived).length;
  const totalBytes = photos.reduce((acc, p) => acc + (p.fileSize || 0), 0);

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const sentToday = photos.filter((p) => (p.capturedAt || '').startsWith(todayPrefix) && !p.isDemo).length;

  const activeSession = captureSessions.find(
    (s) => s.status !== 'ended' && s.status !== 'disconnected'
  );
  const pendingUploads = uploadQueue.filter(
    (q) => q.status === 'pending' || q.status === 'uploading'
  ).length;
  const failedUploads = uploadQueue.filter((q) => q.status === 'failed').length;

  const syncLabel = activeSession
    ? activeSession.status === 'paused'
      ? 'Sessão em pausa'
      : activeSession.status === 'uploading' || pendingUploads > 0
      ? `Enviando (${pendingUploads})`
      : 'Sessão vinculada ativa'
    : failedUploads > 0
    ? `${failedUploads} falha(s) na fila`
    : 'Aguardando sessão';

  const hasDemoItems = events.some((e) => e.isDemo) || galleries.some((g) => g.isDemo);

  const recentEvents = events.slice(0, 4);
  const recentPhotos = photos.slice(0, 8);

  const handleClearDemo = async () => {
    setClearingDemo(true);
    try {
      await onClearDemo();
    } finally {
      setClearingDemo(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#111111]/10">
        <div className="space-y-1">
          <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
            Painel do estúdio
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#111111]">
            Visão geral
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => onNavigate('capture')}>
            <Camera className="w-4 h-4" />
            <span>Central de captura</span>
          </Button>
          <Button onClick={onOpenNewEvent}>
            <Plus className="w-4 h-4" />
            <span>Novo evento</span>
          </Button>
        </div>
      </div>

      {/* Demo notice when sample records are present */}
      {hasDemoItems && (
        <div className="bg-white border border-[#111111]/12 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-[#111111]">
              Acervo demonstrativo ativo
            </p>
            <p className="text-xs text-[#8C8C8C]">
              Os eventos identificados como Demonstração ilustram o fluxo completo
              da plataforma e não representam capturas reais de câmera.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleClearDemo}
            disabled={clearingDemo}
          >
            {clearingDemo ? 'Removendo...' : 'Remover demonstração'}
          </Button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <section aria-label="Indicadores principais">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-[#111111]/10 border border-[#111111]/10">
          <div className="bg-white p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
              <span>Total de eventos</span>
              <FolderKanban className="w-4 h-4 text-[#B99A65]" />
            </div>
            <p className="font-editorial text-4xl font-normal text-[#111111] tabular-nums">
              {events.length}
            </p>
            <p className="text-xs text-[#8C8C8C]">
              {events.filter((e) => e.status === 'active').length} ativo(s) no momento
            </p>
          </div>

          <div className="bg-white p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
              <span>Galerias ativas</span>
              <ArrowUpRight className="w-4 h-4 text-[#B99A65]" />
            </div>
            <p className="font-editorial text-4xl font-normal text-[#111111] tabular-nums">
              {activeGalleries}
            </p>
            <p className="text-xs text-[#8C8C8C]">
              De {galleries.length} galeria(s) cadastrada(s)
            </p>
          </div>

          <div className="bg-white p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
              <span>Fotografias armazenadas</span>
              <ImageIcon className="w-4 h-4 text-[#B99A65]" />
            </div>
            <p className="font-editorial text-4xl font-normal text-[#111111] tabular-nums">
              {photos.length}
            </p>
            <p className="text-xs text-[#8C8C8C]">
              {photos.filter((p) => !p.isDemo).length} captura(s) própria(s) ·{' '}
              <span className="tabular-nums">{sentToday}</span> enviada(s) hoje
            </p>
          </div>

          <div className="bg-white p-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
              <span>Espaço utilizado</span>
              <HardDrive className="w-4 h-4 text-[#B99A65]" />
            </div>
            <p className="font-editorial text-4xl font-normal text-[#111111] tabular-nums">
              {formatBytes(totalBytes)}
            </p>
            <p className="text-xs text-[#8C8C8C]">
              Originais e miniaturas otimizadas
            </p>
          </div>

          <div className="bg-white p-6 space-y-2 sm:col-span-2">
            <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
              <span>Status da sincronização</span>
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#111111]">
                {activeSession ? activeSession.cameraModel : 'Sem hardware conectado'}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div>
                <p className="font-editorial text-3xl font-normal text-[#111111]">
                  {syncLabel}
                </p>
                <p className="text-xs text-[#8C8C8C] mt-1">
                  {activeSession
                    ? `Sessão vinculada em ${activeSession.deviceName}`
                    : 'Nenhuma conexão ativa com câmera ou aplicativo auxiliar iOS'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('capture')}
              >
                Abrir Central de Captura
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Events */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-normal text-[#111111]">
            Últimos eventos criados
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('events')}
            className="text-xs font-medium text-[#111111] hover:text-[#B99A65] transition-colors whitespace-nowrap cursor-pointer"
          >
            Ver todos os eventos
          </button>
        </div>

        {recentEvents.length === 0 ? (
          <div className="bg-white border border-[#111111]/10 p-10 text-center space-y-3">
            <p className="font-editorial text-2xl text-[#111111]">
              Nenhum evento cadastrado
            </p>
            <p className="text-sm text-[#8C8C8C] max-w-md mx-auto">
              Crie seu primeiro evento para gerar uma galeria exclusiva e QR Code
              para os convidados.
            </p>
            <Button onClick={onOpenNewEvent}>Criar primeiro evento</Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {recentEvents.map((evt) => {
              const linkedGallery = galleries.find((g) => g.eventId === evt.id);
              return (
                <article
                  key={evt.id}
                  className="bg-white border border-[#111111]/10 flex flex-col sm:flex-row overflow-hidden"
                >
                  <div className="sm:w-44 aspect-[4/3] sm:aspect-auto bg-[#202020] shrink-0 overflow-hidden">
                    {evt.coverImage ? (
                      <img
                        src={evt.coverImage}
                        alt={evt.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#8C8C8C]">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs text-[#8C8C8C]">
                        {evt.isDemo ? 'Demonstração · ' : ''}
                        {formatDateBR(evt.eventDate)}
                        {evt.location ? ` · ${evt.location}` : ''}
                      </p>
                      <h3 className="font-editorial text-xl text-[#111111] leading-snug">
                        {evt.name}
                      </h3>
                      <p className="text-xs text-[#8C8C8C] tabular-nums">
                        {linkedGallery?.photoCount ?? 0} fotografia(s) ·{' '}
                        {evt.status === 'active'
                          ? 'Ativo'
                          : evt.status === 'archived'
                          ? 'Arquivado'
                          : 'Rascunho'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 pt-2 border-t border-[#111111]/10">
                      <button
                        type="button"
                        onClick={() => onNavigate('galleries')}
                        className="text-xs font-medium text-[#111111] hover:text-[#B99A65] transition-colors cursor-pointer"
                      >
                        Gerenciar galeria
                      </button>
                      {linkedGallery && linkedGallery.isPublished && linkedGallery.isPublic && (
                        <>
                          <span className="text-[#8C8C8C]" aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenPublicGallery(linkedGallery.slug)}
                            className="text-xs font-medium text-[#111111] hover:text-[#B99A65] transition-colors cursor-pointer"
                          >
                            Abrir pública
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Photos */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-normal text-[#111111]">
            Últimas fotografias recebidas
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('transfers')}
            className="text-xs font-medium text-[#111111] hover:text-[#B99A65] transition-colors whitespace-nowrap cursor-pointer"
          >
            Histórico de transferências
          </button>
        </div>

        {recentPhotos.length === 0 ? (
          <div className="bg-white border border-[#111111]/10 p-8 text-center">
            <p className="text-sm text-[#8C8C8C]">
              Nenhuma fotografia recebida ainda. Inicie uma sessão na Central de Captura.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {recentPhotos.map((photo) => {
              const gal = galleries.find((g) => g.id === photo.galleryId);
              return (
                <figure
                  key={photo.id}
                  className="bg-white border border-[#111111]/10 overflow-hidden"
                >
                  <div className="aspect-[4/3] bg-[#202020] overflow-hidden">
                    <img
                      src={photo.thumbnailPath}
                      alt={photo.originalFilename}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <figcaption className="p-3 space-y-0.5">
                    <p className="text-xs font-medium text-[#111111] truncate">
                      {photo.originalFilename}
                    </p>
                    <p className="text-[11px] text-[#8C8C8C] truncate">
                      {photo.isDemo ? 'Demo · ' : ''}
                      {gal?.title || 'Galeria'} · {formatTimeBR(photo.capturedAt)}
                    </p>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
