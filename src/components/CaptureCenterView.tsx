import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Copy,
  Pause,
  Play,
  RefreshCw,
  Smartphone,
  Square,
  Upload,
} from 'lucide-react';
import { doc, increment, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { useAuth } from '@/src/contexts/AuthContext';
import {
  CaptureSessionRecord,
  CaptureVisualState,
  CompanionIngestEvent,
  GalleryRecord,
  PhotoRecord,
  UploadQueueRecord,
} from '@/src/types/frame';
import { formatBytes, formatTimeBR, generateId } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';

interface CaptureCenterViewProps {
  galleries: GalleryRecord[];
  photos: PhotoRecord[];
  captureSessions: CaptureSessionRecord[];
  uploadQueue: UploadQueueRecord[];
  isUploading: boolean;
  onEnqueueFiles: (
    files: File[],
    gallery: GalleryRecord,
    onProgress?: (stats: { uploaded: number; failed: number }) => void
  ) => Promise<{ uploaded: number; failed: number }>;
  onRetryQueueItem: (queueId: string) => Promise<{ ok: boolean; error?: string }>;
  canRetryLocally: (queueId: string) => boolean;
  onNavigateSettings: () => void;
}

const STATE_LABELS: Record<CaptureVisualState, string> = {
  disconnected: 'Desconectado',
  connected: 'Conectado',
  waiting: 'Aguardando fotografia',
  receiving: 'Recebendo fotografia',
  uploading: 'Enviando fotografia',
  synced: 'Sincronizado',
  paused: 'Sessão em pausa',
  ended: 'Sessão encerrada',
  error: 'Erro de transferência',
};

export function CaptureCenterView({
  galleries,
  photos,
  captureSessions,
  uploadQueue,
  isUploading,
  onEnqueueFiles,
  onRetryQueueItem,
  canRetryLocally,
  onNavigateSettings,
}: CaptureCenterViewProps) {
  const { user, profile, getToken } = useAuth();
  const activeGalleries = galleries.filter((g) => !g.isArchived);

  const [selectedGalleryId, setSelectedGalleryId] = useState<string>('');
  const [cameraModel, setCameraModel] = useState(
    profile?.defaultCameraModel || 'Canon EOS R8'
  );
  const [deviceName, setDeviceName] = useState('iPhone 14');
  const [companionIngests, setCompanionIngests] = useState<CompanionIngestEvent[]>([]);
  const processedIngestsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!selectedGalleryId && activeGalleries.length > 0) {
      setSelectedGalleryId(activeGalleries[0].id);
    }
  }, [activeGalleries, selectedGalleryId]);

  const selectedGallery = galleries.find((g) => g.id === selectedGalleryId) || null;

  // Locate current open session (not ended)
  const currentSession = captureSessions.find((s) => s.status !== 'ended') || null;

  const activeVisualState: CaptureVisualState = currentSession
    ? isUploading
      ? 'uploading'
      : currentSession.status
    : 'disconnected';

  const isLive =
    activeVisualState === 'connected' ||
    activeVisualState === 'waiting' ||
    activeVisualState === 'receiving' ||
    activeVisualState === 'uploading' ||
    activeVisualState === 'synced';

  // Poll real iOS Companion API ingestion events while a session is active
  useEffect(() => {
    if (!user || !currentSession || currentSession.status === 'paused') return;

    let cancelled = false;
    const pollIngests = async () => {
      try {
        const token = await getToken();
        if (!token || cancelled) return;
        const res = await fetch('/api/companion/ingests', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { ingests: CompanionIngestEvent[] };
        if (cancelled) return;
        setCompanionIngests(data.ingests || []);

        // Commit newly ingested companion photos targeting the active session's gallery
        const targetGallery = galleries.find((g) => g.id === currentSession.galleryId);
        if (!targetGallery) return;

        for (const item of data.ingests || []) {
          if (
            item.status === 'received' &&
            item.galleryId === currentSession.galleryId &&
            !processedIngestsRef.current.has(item.photoId) &&
            !photos.some((p) => p.id === item.photoId)
          ) {
            processedIngestsRef.current.add(item.photoId);
            const isGalleryPublic =
              targetGallery.isPublic &&
              targetGallery.isPublished &&
              !targetGallery.isArchived &&
              !targetGallery.hasPassword;

            const batch = writeBatch(db);
            batch.set(doc(db, 'photos', item.photoId), {
              id: item.photoId,
              photographerId: user.uid,
              eventId: targetGallery.eventId,
              galleryId: targetGallery.id,
              originalFilename: item.filename,
              internalFilename: item.filename,
              storagePath: item.storagePath,
              thumbnailPath: item.thumbnailPath,
              fileSize: item.fileSize,
              mimeType: item.mimeType,
              uploadStatus: 'completed',
              isGalleryPublic,
              isDemo: false,
              capturedAt: item.capturedAt,
              createdAt: serverTimestamp(),
            });
            batch.update(doc(db, 'galleries', targetGallery.id), {
              photoCount: increment(1),
              updatedAt: serverTimestamp(),
            });
            batch.update(doc(db, 'capture_sessions', currentSession.id), {
              status: 'synced',
              receivedCount: increment(1),
              uploadedCount: increment(1),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            toast.success(`Nova captura recebida via iOS: ${item.filename}`);
          }
        }
      } catch {
        // silent background check
      }
    };

    void pollIngests();
    const timer = setInterval(pollIngests, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, currentSession, galleries, photos, getToken]);

  const handleStartSession = async () => {
    if (!user || !selectedGallery) {
      toast.error('Selecione uma galeria de destino antes de iniciar.');
      return;
    }
    const sessionId = generateId('ses');
    try {
      await setDoc(doc(db, 'capture_sessions', sessionId), {
        id: sessionId,
        photographerId: user.uid,
        galleryId: selectedGallery.id,
        deviceName: deviceName.trim() || 'iPhone 14',
        cameraModel: cameraModel.trim() || 'Canon EOS R8',
        status: 'waiting',
        receivedCount: 0,
        uploadedCount: 0,
        failedCount: 0,
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      toast.success(`Sessão iniciada para "${selectedGallery.title}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `capture_sessions/${sessionId}`);
    }
  };

  const handlePauseToggle = async () => {
    if (!currentSession) return;
    const nextStatus = currentSession.status === 'paused' ? 'waiting' : 'paused';
    try {
      await updateDoc(doc(db, 'capture_sessions', currentSession.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      toast.success(nextStatus === 'paused' ? 'Sessão pausada.' : 'Sessão retomada.');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `capture_sessions/${currentSession.id}`
      );
    }
  };

  const handleEndSession = async () => {
    if (!currentSession) return;
    try {
      await updateDoc(doc(db, 'capture_sessions', currentSession.id), {
        status: 'ended',
        endedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      toast.success('Sessão encerrada.');
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `capture_sessions/${currentSession.id}`
      );
    }
  };

  const handleManualFiles = async (files: File[]) => {
    if (!selectedGallery) {
      toast.error('Selecione a galeria de destino.');
      return;
    }
    if (files.length === 0) return;

    if (currentSession) {
      await updateDoc(doc(db, 'capture_sessions', currentSession.id), {
        status: 'receiving',
        receivedCount: increment(files.length),
        updatedAt: serverTimestamp(),
      });
    }

    const res = await onEnqueueFiles(files, selectedGallery);

    if (currentSession) {
      await updateDoc(doc(db, 'capture_sessions', currentSession.id), {
        status: res.failed > 0 ? 'error' : 'synced',
        uploadedCount: increment(res.uploaded),
        failedCount: increment(res.failed),
        updatedAt: serverTimestamp(),
      });
    }

    if (res.uploaded > 0) {
      toast.success(`${res.uploaded} fotografia(s) sincronizada(s) na galeria.`);
    }
    if (res.failed > 0) {
      toast.error(`${res.failed} transferência(s) falharam e permanecem na fila.`);
    }
  };

  const galleryQueue = uploadQueue.filter(
    (q) => !selectedGalleryId || q.galleryId === selectedGalleryId
  );
  const galleryPhotos = photos.filter((p) => p.galleryId === selectedGalleryId);
  const lastPhoto = galleryPhotos[0] || null;
  const failedCount = galleryQueue.filter((q) => q.status === 'failed').length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#111111]/10">
        <div className="space-y-1">
          <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
            Operação ao vivo
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#111111]">
            Central de Captura
          </h1>
        </div>

        {/* Real status bar (only shows live indicator when session is genuinely active) */}
        <div className="flex items-center gap-3 bg-white border border-[#111111]/12 px-4 py-2.5">
          {isLive && (
            <span
              className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse shrink-0"
              aria-hidden="true"
            />
          )}
          <span className="text-xs font-medium text-[#111111]">
            {STATE_LABELS[activeVisualState]}
          </span>
          <span className="text-[#8C8C8C]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-xs text-[#8C8C8C]">
            {currentSession ? currentSession.cameraModel : 'Sem hardware conectado'}
          </span>
        </div>
      </div>

      {/* Main Split Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Session Configuration & Controls */}
        <section className="lg:col-span-7 bg-white border border-[#111111]/10 p-6 space-y-6">
          <div className="space-y-4">
            <h2 className="font-editorial text-2xl font-normal text-[#111111]">
              Configuração da sessão vinculada
            </h2>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Galeria de destino
              </label>
              <select
                value={selectedGalleryId}
                onChange={(e) => setSelectedGalleryId(e.target.value)}
                disabled={Boolean(currentSession)}
                className="h-10 w-full border border-[#111111]/15 bg-white px-3 text-sm text-[#111111] focus:outline-none focus:border-[#111111] disabled:bg-[#F7F5F0]"
              >
                {activeGalleries.length === 0 && (
                  <option value="">Nenhuma galeria ativa disponível</option>
                )}
                {activeGalleries.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.photoCount} fotos)
                  </option>
                ))}
              </select>
              {selectedGallery && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[#8C8C8C]">
                  <span className="font-mono truncate">
                    galleryId: {selectedGallery.id}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(selectedGallery.id);
                      toast.success('ID da galeria copiado.');
                    }}
                    className="inline-flex items-center gap-1 text-[#111111] hover:text-[#B99A65] shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copiar ID</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">
                  Câmera identificada
                </label>
                <Input
                  value={cameraModel}
                  onChange={(e) => setCameraModel(e.target.value)}
                  disabled={Boolean(currentSession)}
                  placeholder="Canon EOS R8"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">
                  Dispositivo ponte iOS
                </label>
                <Input
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  disabled={Boolean(currentSession)}
                  placeholder="iPhone 14"
                />
              </div>
            </div>
          </div>

          {/* Session Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#111111]/10">
            {!currentSession ? (
              <Button
                onClick={handleStartSession}
                disabled={!selectedGallery}
              >
                <Play className="w-4 h-4" />
                <span>Iniciar sessão</span>
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={handlePauseToggle}>
                  <Pause className="w-4 h-4" />
                  <span>
                    {currentSession.status === 'paused'
                      ? 'Retomar sessão'
                      : 'Pausar sessão'}
                  </span>
                </Button>
                <Button variant="destructive" onClick={handleEndSession}>
                  <Square className="w-4 h-4" />
                  <span>Encerrar sessão</span>
                </Button>
              </>
            )}
          </div>

          {/* Live Counters */}
          <div className="grid grid-cols-3 gap-px bg-[#111111]/10 border border-[#111111]/10">
            <div className="bg-[#F7F5F0] p-4">
              <p className="text-[11px] text-[#8C8C8C]">Recebidas</p>
              <p className="font-mono text-2xl font-medium text-[#111111] tabular-nums mt-1">
                {currentSession?.receivedCount ?? 0}
              </p>
            </div>
            <div className="bg-[#F7F5F0] p-4">
              <p className="text-[11px] text-[#8C8C8C]">Enviadas</p>
              <p className="font-mono text-2xl font-medium text-[#111111] tabular-nums mt-1">
                {currentSession?.uploadedCount ?? 0}
              </p>
            </div>
            <div className="bg-[#F7F5F0] p-4">
              <p className="text-[11px] text-[#8C8C8C]">Falhas na fila</p>
              <p className="font-mono text-2xl font-medium text-[#111111] tabular-nums mt-1">
                {failedCount}
              </p>
            </div>
          </div>

          {/* Honest Hardware / iOS Companion Architecture Notice */}
          <div className="bg-[#F7F5F0] border border-[#111111]/10 p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-[#111111]">
                <Smartphone className="w-4 h-4 text-[#B99A65]" />
                <span>Camada de integração Canon EOS R8 · iPhone 14</span>
              </div>
              <button
                type="button"
                onClick={onNavigateSettings}
                className="text-xs font-medium text-[#111111] underline underline-offset-4 hover:text-[#B99A65] cursor-pointer"
              >
                Gerenciar chaves da API iOS
              </button>
            </div>
            <p className="text-xs text-[#8C8C8C] leading-relaxed">
              Navegadores web não acessam diretamente os arquivos privados do
              aplicativo Canon Camera Connect por Wi-Fi. A arquitetura da FRAME
              recebe as imagens pelo endpoint autenticado{' '}
              <code className="font-mono text-[#111111]">POST /api/v1/ingest</code>{' '}
              (preparado para o app auxiliar nativo em Swift via PhotoKit no
              iOS). Enquanto o app nativo não estiver pareado, utilize o envio
              manual abaixo para transferir imagens reais em tempo real.
            </p>
          </div>

          {/* Manual Upload Zone */}
          <div className="border border-dashed border-[#111111]/25 bg-[#F7F5F0]/60 p-6 text-center space-y-3">
            <Upload className="w-6 h-6 text-[#B99A65] mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#111111]">
                Envio manual para validação e operação imediata
              </p>
              <p className="text-xs text-[#8C8C8C]">
                Selecione uma ou mais fotografias (JPEG, PNG, WebP ou HEIC). As
                miniaturas são geradas automaticamente e os originais são
                preservados.
              </p>
            </div>
            <div>
              <label className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#111111] text-white text-xs font-medium hover:bg-[#202020] transition-colors cursor-pointer">
                <Camera className="w-4 h-4" />
                <span>
                  {isUploading ? 'Processando fila...' : 'Selecionar fotografias'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic"
                  multiple
                  disabled={!selectedGallery || isUploading}
                  className="hidden"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = '';
                    await handleManualFiles(files);
                  }}
                />
              </label>
            </div>
          </div>
        </section>

        {/* Last Received Photo + Live Queue */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#111111]/10 p-6 space-y-4">
            <h2 className="font-editorial text-2xl font-normal text-[#111111]">
              Última fotografia recebida
            </h2>
            {lastPhoto ? (
              <div className="space-y-3">
                <div className="aspect-[4/3] bg-[#202020] overflow-hidden border border-[#111111]/10">
                  <img
                    src={lastPhoto.thumbnailPath}
                    alt={lastPhoto.originalFilename}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-[#111111] truncate">
                    {lastPhoto.originalFilename}
                  </p>
                  <p className="text-xs text-[#8C8C8C] font-mono tabular-nums">
                    {formatBytes(lastPhoto.fileSize)} · {formatTimeBR(lastPhoto.capturedAt)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="aspect-[4/3] bg-[#F7F5F0] border border-[#111111]/10 flex items-center justify-center p-6 text-center">
                <p className="text-xs text-[#8C8C8C]">
                  Aguardando o primeiro envio nesta galeria.
                </p>
              </div>
            )}
          </div>

          {/* Transfer Queue */}
          <div className="bg-white border border-[#111111]/10 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-normal text-[#111111]">
                Fila de transferências
              </h2>
              <span className="font-mono text-xs text-[#8C8C8C] tabular-nums">
                {galleryQueue.length} item(ns)
              </span>
            </div>

            {galleryQueue.length === 0 ? (
              <p className="text-xs text-[#8C8C8C] py-4">
                Nenhuma transferência registrada nesta galeria ainda.
              </p>
            ) : (
              <div className="divide-y divide-[#111111]/10 max-h-80 overflow-y-auto">
                {galleryQueue.slice(0, 12).map((q) => (
                  <div
                    key={q.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs font-medium text-[#111111] truncate">
                        {q.filename}
                      </p>
                      <p className="text-[11px] text-[#8C8C8C] font-mono tabular-nums">
                        {formatBytes(q.fileSize)} · tentativa {q.attempts}
                        {q.errorMessage ? ` · ${q.errorMessage}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {q.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#16A34A]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Concluído</span>
                        </span>
                      ) : q.status === 'failed' ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#991B1B]">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>Falha</span>
                          </span>
                          {canRetryLocally(q.id) && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await onRetryQueueItem(q.id);
                                if (res.ok) toast.success('Reenvio concluído.');
                                else toast.error(res.error || 'Erro no reenvio.');
                              }}
                              className="p-1 text-[#111111] hover:text-[#B99A65] cursor-pointer"
                              title="Tentar novamente"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#B99A65]">
                          {q.status === 'uploading' ? 'Enviando' : 'Na fila'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Companion Ingest API Feed */}
          {companionIngests.length > 0 && (
            <div className="bg-white border border-[#111111]/10 p-6 space-y-3">
              <h3 className="text-xs font-medium uppercase tracking-wider text-[#8C8C8C]">
                Recebimentos recentes via API iOS
              </h3>
              <div className="divide-y divide-[#111111]/10">
                {companionIngests.slice(0, 5).map((ing) => (
                  <div key={ing.id} className="py-2 text-xs flex justify-between gap-2">
                    <span className="truncate text-[#111111]">{ing.filename}</span>
                    <span className="font-mono text-[#8C8C8C] shrink-0">
                      {ing.cameraModel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
