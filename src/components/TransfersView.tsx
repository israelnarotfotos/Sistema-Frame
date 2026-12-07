import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { GalleryRecord, UploadQueueRecord } from '@/src/types/frame';
import { formatBytes } from '@/src/lib/utils';

interface TransfersViewProps {
  uploadQueue: UploadQueueRecord[];
  galleries: GalleryRecord[];
  onRetryQueueItem: (queueId: string) => Promise<{ ok: boolean; error?: string }>;
  canRetryLocally: (queueId: string) => boolean;
}

export function TransfersView({
  uploadQueue,
  galleries,
  onRetryQueueItem,
  canRetryLocally,
}: TransfersViewProps) {
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'completed' | 'pending' | 'failed'
  >('all');

  const filtered = uploadQueue.filter((item) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'pending') {
      return item.status === 'pending' || item.status === 'uploading';
    }
    return item.status === statusFilter;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#111111]/10">
        <div className="space-y-1">
          <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
            Auditoria de arquivos
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#111111]">
            Transferências
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#111111]/10 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'completed', label: 'Concluídas' },
              { id: 'pending', label: 'Em fila' },
              { id: 'failed', label: 'Com falha' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#111111] text-white'
                  : 'text-[#8C8C8C] hover:text-[#111111]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#111111]/10 p-12 text-center space-y-2">
          <p className="font-editorial text-2xl text-[#111111]">
            Nenhuma transferência registrada
          </p>
          <p className="text-sm text-[#8C8C8C]">
            Todos os envios realizados pela Central de Captura ou pelo app
            auxiliar iOS são listados aqui.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-[#111111]/10 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#111111]/10 text-[11px] uppercase tracking-wider text-[#8C8C8C]">
                <th className="py-3.5 px-5 font-medium">Arquivo</th>
                <th className="py-3.5 px-4 font-medium">Galeria</th>
                <th className="py-3.5 px-4 font-medium">Formato</th>
                <th className="py-3.5 px-4 font-medium text-right">Tamanho</th>
                <th className="py-3.5 px-4 font-medium text-right">Tentativas</th>
                <th className="py-3.5 px-5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111111]/10 text-sm">
              {filtered.map((item) => {
                const gal = galleries.find((g) => g.id === item.galleryId);
                return (
                  <tr key={item.id} className="hover:bg-[#F7F5F0]/60 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-[#111111] truncate max-w-[240px]">
                        {item.filename}
                      </p>
                      {item.errorMessage && (
                        <p className="text-xs text-[#991B1B] mt-0.5">
                          {item.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#8C8C8C]">
                      {gal?.title || item.galleryId}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#8C8C8C]">
                      {item.mimeType}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#111111] text-right tabular-nums">
                      {formatBytes(item.fileSize)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#111111] text-right tabular-nums">
                      {item.attempts}
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs">
                      {item.status === 'completed' ? (
                        <span className="text-[#16A34A] font-medium">Concluído</span>
                      ) : item.status === 'failed' ? (
                        <span className="inline-flex items-center gap-2 text-[#991B1B] font-medium">
                          <span>Falha</span>
                          {canRetryLocally(item.id) && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await onRetryQueueItem(item.id);
                                if (res.ok) toast.success('Arquivo reenviado.');
                                else toast.error(res.error || 'Erro ao reenviar.');
                              }}
                              className="text-[#111111] hover:text-[#B99A65] cursor-pointer"
                              title="Tentar novamente"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </span>
                      ) : (
                        <span className="text-[#B99A65] font-medium">
                          {item.status === 'uploading' ? 'Enviando' : 'Na fila'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
