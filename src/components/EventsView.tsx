import React, { useState } from 'react';
import { Archive, Edit3, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EventRecord, EventStatus, GalleryRecord } from '@/src/types/frame';
import { formatDateBR, slugify } from '@/src/lib/utils';
import { DEMO_PHOTO_ASSETS } from '@/src/lib/demoSeed';
import { useAuth } from '@/src/contexts/AuthContext';
import { Button } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import { Switch } from '@/src/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';

interface EventsViewProps {
  events: EventRecord[];
  galleries: GalleryRecord[];
  onCreateEvent: (data: {
    name: string;
    description: string;
    eventDate: string;
    location: string;
    photographerName: string;
    coverImage: string;
    status: EventStatus;
    slug: string;
    isPublic: boolean;
  }) => Promise<unknown>;
  onUpdateEvent: (
    eventId: string,
    data: {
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
  ) => Promise<void>;
  onArchiveEvent: (eventId: string, archive: boolean) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onOpenGalleries: () => void;
  onOpenPublicGallery: (slug: string) => void;
  externalCreateOpen?: boolean;
  onExternalCreateClose?: () => void;
}

const COVER_PRESETS = [
  { label: 'Casamento Editorial', url: DEMO_PHOTO_ASSETS.wedding1 },
  { label: 'Recepção Clássica', url: DEMO_PHOTO_ASSETS.wedding2 },
  { label: 'Corporativo Átrio', url: DEMO_PHOTO_ASSETS.corp1 },
  { label: 'Palestra Executiva', url: DEMO_PHOTO_ASSETS.corp2 },
  { label: 'Celebração 15 Anos', url: DEMO_PHOTO_ASSETS.bday1 },
  { label: 'Pista Iluminada', url: DEMO_PHOTO_ASSETS.bday2 },
];

export function EventsView({
  events,
  galleries,
  onCreateEvent,
  onUpdateEvent,
  onArchiveEvent,
  onDeleteEvent,
  onOpenGalleries,
  onOpenPublicGallery,
  externalCreateOpen,
  onExternalCreateClose,
}: EventsViewProps) {
  const { profile, user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EventRecord | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [location, setLocation] = useState('');
  const [photographerName, setPhotographerName] = useState('');
  const [coverImage, setCoverImage] = useState(DEMO_PHOTO_ASSETS.wedding1);
  const [status, setStatus] = useState<EventStatus>('active');
  const [slug, setSlug] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  React.useEffect(() => {
    if (externalCreateOpen) {
      openCreateModal();
      onExternalCreateClose?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalCreateOpen]);

  const openCreateModal = () => {
    setEditingEvent(null);
    setName('');
    setDescription('');
    setEventDate(new Date().toISOString().slice(0, 10));
    setLocation('');
    setPhotographerName(profile?.fullName || user?.displayName || '');
    setCoverImage(DEMO_PHOTO_ASSETS.wedding1);
    setStatus('active');
    setSlug('');
    setIsPublic(true);
    setModalOpen(true);
  };

  const openEditModal = (evt: EventRecord) => {
    setEditingEvent(evt);
    setName(evt.name);
    setDescription(evt.description || '');
    setEventDate(evt.eventDate);
    setLocation(evt.location || '');
    setPhotographerName(evt.photographerName);
    setCoverImage(evt.coverImage || DEMO_PHOTO_ASSETS.wedding1);
    setStatus(evt.status);
    setSlug(evt.slug);
    setIsPublic(evt.isPublic);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Informe o nome do evento.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name,
        description,
        eventDate,
        location,
        photographerName: photographerName || profile?.fullName || 'Fotógrafo',
        coverImage,
        status,
        slug: slug || slugify(name),
        isPublic,
      };
      if (editingEvent) {
        await onUpdateEvent(editingEvent.id, payload);
        toast.success('Evento atualizado.');
      } else {
        await onCreateEvent(payload);
        toast.success('Evento e galeria exclusiva criados.');
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar evento.');
    } finally {
      setSaving(false);
    }
  };

  const filteredEvents = events.filter((evt) => {
    const matchesStatus = statusFilter === 'all' || evt.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchesQuery =
      !q ||
      evt.name.toLowerCase().includes(q) ||
      (evt.location || '').toLowerCase().includes(q) ||
      evt.slug.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#111111]/10">
        <div className="space-y-1">
          <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
            Agenda e produções
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#111111]">
            Meus eventos
          </h1>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          <span>Cadastrar evento</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-white border border-[#111111]/10 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'active', label: 'Ativos' },
              { id: 'draft', label: 'Rascunhos' },
              { id: 'archived', label: 'Arquivados' },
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

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#8C8C8C] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar evento, local ou slug..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Events List */}
      {filteredEvents.length === 0 ? (
        <div className="bg-white border border-[#111111]/10 p-12 text-center space-y-3">
          <p className="font-editorial text-2xl text-[#111111]">
            Nenhum evento encontrado
          </p>
          <p className="text-sm text-[#8C8C8C]">
            Ajuste os filtros ou cadastre um novo evento para iniciar uma galeria
            independente.
          </p>
          <Button onClick={openCreateModal}>Novo evento</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredEvents.map((evt) => {
            const gal = galleries.find((g) => g.eventId === evt.id);
            const statusText =
              evt.status === 'active'
                ? 'Ativo'
                : evt.status === 'archived'
                ? 'Arquivado'
                : 'Rascunho';

            return (
              <article
                key={evt.id}
                className="bg-white border border-[#111111]/10 flex flex-col lg:flex-row overflow-hidden"
              >
                <div className="lg:w-64 aspect-[4/3] lg:aspect-auto bg-[#202020] shrink-0 overflow-hidden">
                  {evt.coverImage && (
                    <img
                      src={evt.coverImage}
                      alt={evt.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>

                <div className="flex-1 p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8C8C8C]">
                      {evt.isDemo && (
                        <>
                          <span className="text-[#B99A65] font-medium">
                            Demonstração
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{statusText}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateBR(evt.eventDate)}</span>
                      {evt.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{evt.location}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{evt.isPublic ? 'Público' : 'Privado'}</span>
                    </div>

                    <h2 className="font-editorial text-2xl text-[#111111]">
                      {evt.name}
                    </h2>

                    {evt.description && (
                      <p className="text-sm text-[#8C8C8C] line-clamp-2 max-w-2xl">
                        {evt.description}
                      </p>
                    )}

                    <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#8C8C8C]">
                      <span>Responsável: {evt.photographerName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">/{evt.slug}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {gal?.photoCount ?? 0} fotografia(s)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#111111]/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(evt)}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={onOpenGalleries}
                      >
                        <span>Configurar galeria</span>
                      </Button>

                      {gal && gal.isPublic && gal.isPublished && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenPublicGallery(gal.slug)}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Página pública</span>
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await onArchiveEvent(evt.id, evt.status !== 'archived');
                          toast.success(
                            evt.status === 'archived'
                              ? 'Evento reativado.'
                              : 'Evento arquivado.'
                          );
                        }}
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>
                          {evt.status === 'archived' ? 'Desarquivar' : 'Arquivar'}
                        </span>
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(evt)}
                        className="text-[#991B1B] hover:text-[#991B1B] hover:bg-[#991B1B]/5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Excluir</span>
                      </Button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Event Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingEvent ? 'Editar evento' : 'Novo evento'}
            </DialogTitle>
            <DialogDescription>
              Cada evento possui uma galeria independente para manter as
              fotografias isoladas por cobertura.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Nome do evento
              </label>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingEvent) {
                    setSlug(slugify(e.target.value));
                  }
                }}
                placeholder="Ex.: Casamento — Marina e Rafael"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">Data</label>
                <Input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">Local</label>
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ex.: Espaço Villa Jardim · SP"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">
                  Fotógrafo responsável
                </label>
                <Input
                  value={photographerName}
                  onChange={(e) => setPhotographerName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">
                  Slug exclusivo da galeria
                </label>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(slugify(e.target.value))}
                  placeholder="casamento-marina-rafael"
                  className="font-mono text-xs"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Descrição
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notas sobre o evento e orientações para os convidados..."
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[#111111]">
                Imagem de capa
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setCoverImage(preset.url)}
                    className={`aspect-[4/3] overflow-hidden border-2 transition-all cursor-pointer ${
                      coverImage === preset.url
                        ? 'border-[#B99A65]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    title={preset.label}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#111111]/10">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#111111]">
                  Status do evento
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="h-10 w-full border border-[#111111]/15 bg-white px-3 text-sm text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  <option value="active">Ativo</option>
                  <option value="draft">Rascunho</option>
                  <option value="archived">Arquivado</option>
                </select>
              </div>

              <div className="flex items-center justify-between pt-5">
                <div>
                  <p className="text-xs font-medium text-[#111111]">
                    Visibilidade pública
                  </p>
                  <p className="text-[11px] text-[#8C8C8C]">
                    Convidados acessam via link ou QR Code
                  </p>
                </div>
                <Switch checked={isPublic} onCheckedChange={setIsPublic} />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[#111111]/10">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving
                  ? 'Salvando...'
                  : editingEvent
                  ? 'Salvar alterações'
                  : 'Criar evento'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir evento</DialogTitle>
            <DialogDescription>
              Esta ação removerá o evento &ldquo;{deleteTarget?.name}&rdquo;, sua
              galeria associada e todas as fotografias armazenadas nela.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!deleteTarget) return;
                await onDeleteEvent(deleteTarget.id);
                setDeleteTarget(null);
                toast.success('Evento excluído.');
              }}
            >
              Confirmar exclusão
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
