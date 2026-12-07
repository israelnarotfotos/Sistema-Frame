import React, { useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Lock,
  QrCode,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { GalleryRecord, PhotoRecord } from '@/src/types/frame';
import { formatDateBR, getPublicGalleryUrl, slugify } from '@/src/lib/utils';
import { DEMO_PHOTO_ASSETS } from '@/src/lib/demoSeed';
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

interface GalleriesViewProps {
  galleries: GalleryRecord[];
  photos: PhotoRecord[];
  onUpdateGallery: (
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
      newPassword?: string;
      clearPassword?: boolean;
    }
  ) => Promise<void>;
  onDeletePhoto: (photo: PhotoRecord) => Promise<void>;
  onUploadToGallery: (files: File[], gallery: GalleryRecord) => Promise<void>;
  onOpenQRCode: (gallery: GalleryRecord) => void;
  onOpenPublicGallery: (slug: string) => void;
}

const COVER_CHOICES = [
  DEMO_PHOTO_ASSETS.wedding1,
  DEMO_PHOTO_ASSETS.wedding2,
  DEMO_PHOTO_ASSETS.corp1,
  DEMO_PHOTO_ASSETS.corp2,
  DEMO_PHOTO_ASSETS.bday1,
  DEMO_PHOTO_ASSETS.bday2,
];

export function GalleriesView({
  galleries,
  photos,
  onUpdateGallery,
  onDeletePhoto,
  onUploadToGallery,
  onOpenQRCode,
  onOpenPublicGallery,
}: GalleriesViewProps) {
  const [filter, setFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [editingGallery, setEditingGallery] = useState<GalleryRecord | null>(null);
  const [inspectGallery, setInspectGallery] = useState<GalleryRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [slug, setSlug] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [isPublished, setIsPublished] = useState(true);
  const [downloadsEnabled, setDownloadsEnabled] = useState(true);
  const [passwordInput, setPasswordInput] = useState('');
  const [clearPassword, setClearPassword] = useState(false);

  const openConfig = (gal: GalleryRecord) => {
    setEditingGallery(gal);
    setTitle(gal.title);
    setDescription(gal.description || '');
    setSlug(gal.slug);
    setCoverImage(gal.coverImage || DEMO_PHOTO_ASSETS.wedding1);
    setIsPublic(gal.isPublic);
    setIsPublished(gal.isPublished);
    setDownloadsEnabled(gal.downloadsEnabled);
    setPasswordInput('');
    setClearPassword(false);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGallery) return;
    setSaving(true);
    try {
      await onUpdateGallery(editingGallery.id, {
        title,
        description,
        slug,
        coverImage,
        isPublic,
        isPublished,
        downloadsEnabled,
        newPassword: passwordInput.trim() || undefined,
        clearPassword,
      });
      toast.success('Configurações da galeria salvas.');
      setEditingGallery(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao atualizar galeria.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async (gal: GalleryRecord) => {
    const url = getPublicGalleryUrl(gal.slug);
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link público copiado.');
    } catch {
      toast.error('Não foi possível copiar o link.');
    }
  };

  const filteredGalleries = galleries.filter((g) => {
    if (filter === 'published') return g.isPublished && !g.isArchived;
    if (filter === 'draft') return !g.isPublished && !g.isArchived;
    if (filter === 'archived') return g.isArchived;
    return true;
  });

  const inspectedPhotos = inspectGallery
    ? photos.filter((p) => p.galleryId === inspectGallery.id)
    : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#111111]/10">
        <div className="space-y-1">
          <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
            Publicação e entrega
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#111111]">
            Minhas galerias
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 bg-white border border-[#111111]/10 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'published', label: 'Publicadas' },
              { id: 'draft', label: 'Não publicadas' },
              { id: 'archived', label: 'Arquivadas' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#111111] text-white'
                  : 'text-[#8C8C8C] hover:text-[#111111]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredGalleries.length === 0 ? (
        <div className="bg-white border border-[#111111]/10 p-12 text-center space-y-2">
          <p className="font-editorial text-2xl text-[#111111]">
            Nenhuma galeria nesta visualização
          </p>
          <p className="text-sm text-[#8C8C8C]">
            As galerias são criadas automaticamente ao cadastrar um novo evento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredGalleries.map((gal) => {
            const galleryPhotos = photos.filter((p) => p.galleryId === gal.id);
            const publicUrl = getPublicGalleryUrl(gal.slug);

            return (
              <article
                key={gal.id}
                className="bg-white border border-[#111111]/10 overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/9] bg-[#202020] relative overflow-hidden">
                  {gal.coverImage ? (
                    <img
                      src={gal.coverImage}
                      alt={gal.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#8C8C8C]">
                      <ImageIcon className="w-8 h-8" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#111111]/85 via-[#111111]/35 to-transparent p-5 text-white">
                    <p className="text-xs text-white/80">
                      {gal.isDemo ? 'Demonstração · ' : ''}
                      {formatDateBR(gal.eventDate)} ·{' '}
                      <span className="tabular-nums">{galleryPhotos.length}</span>{' '}
                      fotografia(s)
                    </p>
                    <h2 className="font-editorial text-2xl mt-0.5">{gal.title}</h2>
                  </div>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8C8C8C]">
                      <span className="font-medium text-[#111111]">
                        {gal.isArchived
                          ? 'Arquivada'
                          : gal.isPublished
                          ? 'Publicada'
                          : 'Rascunho'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{gal.isPublic ? 'Acesso público' : 'Privada'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {gal.downloadsEnabled ? 'Downloads ativos' : 'Downloads bloqueados'}
                      </span>
                      {gal.hasPassword && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#B99A65]">
                            <Lock className="w-3 h-3" />
                            Protegida por senha
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-[#F7F5F0] px-3 py-2 border border-[#111111]/10">
                      <span className="font-mono text-[11px] text-[#111111]/80 truncate">
                        {publicUrl}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(gal)}
                        className="text-xs font-medium text-[#111111] hover:text-[#B99A65] shrink-0 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick toggles */}
                  <div className="grid grid-cols-2 gap-4 py-3 border-y border-[#111111]/10">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#111111]">Publicada</span>
                      <Switch
                        checked={gal.isPublished}
                        onCheckedChange={async (checked) => {
                          await onUpdateGallery(gal.id, { isPublished: checked });
                          toast.success(
                            checked ? 'Galeria publicada.' : 'Galeria despublicada.'
                          );
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#111111]">Downloads</span>
                      <Switch
                        checked={gal.downloadsEnabled}
                        onCheckedChange={async (checked) => {
                          await onUpdateGallery(gal.id, { downloadsEnabled: checked });
                          toast.success(
                            checked ? 'Downloads habilitados.' : 'Downloads desativados.'
                          );
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setInspectGallery(gal)}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Acervo ({galleryPhotos.length})</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenQRCode(gal)}
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR Code</span>
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openConfig(gal)}
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>Configurar</span>
                      </Button>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await onUpdateGallery(gal.id, {
                            isArchived: !gal.isArchived,
                            isPublished: gal.isArchived ? gal.isPublished : false,
                          });
                          toast.success(
                            gal.isArchived ? 'Galeria restaurada.' : 'Galeria arquivada.'
                          );
                        }}
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{gal.isArchived ? 'Restaurar' : 'Arquivar'}</span>
                      </Button>

                      {gal.isPublished && gal.isPublic && !gal.isArchived && (
                        <Button
                          size="sm"
                          onClick={() => onOpenPublicGallery(gal.slug)}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Abrir</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Gallery Configuration Modal */}
      <Dialog
        open={Boolean(editingGallery)}
        onOpenChange={(open) => !open && setEditingGallery(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configurar galeria</DialogTitle>
            <DialogDescription>
              Personalize a apresentação editorial, acesso por senha e regras de
              download.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveConfig} className="space-y-5">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Título da galeria
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                URL pública (slug)
              </label>
              <Input
                value={slug}
                onChange={(e) => setSlug(slugify(e.target.value))}
                className="font-mono text-xs"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Descrição editorial
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-[#111111]">
                Imagem de capa
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {COVER_CHOICES.map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setCoverImage(url)}
                    className={`aspect-[4/3] overflow-hidden border-2 cursor-pointer ${
                      coverImage === url
                        ? 'border-[#B99A65]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={url}
                      alt="Capa"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-[#111111]/10">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#111111]">
                    Galeria pública
                  </p>
                  <p className="text-[11px] text-[#8C8C8C]">
                    Permite acesso direto via link e QR Code
                  </p>
                </div>
                <Switch checked={isPublic} onCheckedChange={setIsPublic} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#111111]">
                    Status publicada
                  </p>
                  <p className="text-[11px] text-[#8C8C8C]">
                    Exibe a galeria para os convidados
                  </p>
                </div>
                <Switch checked={isPublished} onCheckedChange={setIsPublished} />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#111111]">
                    Permitir downloads individuais
                  </p>
                  <p className="text-[11px] text-[#8C8C8C]">
                    Habilita o download do arquivo original sem login
                  </p>
                </div>
                <Switch
                  checked={downloadsEnabled}
                  onCheckedChange={setDownloadsEnabled}
                />
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#111111]/10">
              <label className="text-xs font-medium text-[#111111]">
                Acesso por senha {editingGallery?.hasPassword ? '(Ativa atualmente)' : '(Opcional)'}
              </label>
              <Input
                type="password"
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (e.target.value) setClearPassword(false);
                }}
                placeholder={
                  editingGallery?.hasPassword
                    ? 'Digite nova senha para alterar (mín. 4 caracteres)'
                    : 'Definir senha para convidados (opcional)'
                }
              />
              {editingGallery?.hasPassword && (
                <label className="flex items-center gap-2 text-xs text-[#8C8C8C] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={clearPassword}
                    onChange={(e) => setClearPassword(e.target.checked)}
                  />
                  <span>Remover senha e tornar acesso livre</span>
                </label>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[#111111]/10">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingGallery(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Salvando...' : 'Salvar configurações'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Gallery Photos Drawer / Modal */}
      <Dialog
        open={Boolean(inspectGallery)}
        onOpenChange={(open) => !open && setInspectGallery(null)}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{inspectGallery?.title}</DialogTitle>
            <DialogDescription>
              Gerencie as fotografias desta galeria ou envie novas imagens
              manualmente.
            </DialogDescription>
          </DialogHeader>

          {inspectGallery && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#111111]/10">
                <p className="text-xs text-[#8C8C8C] tabular-nums">
                  {inspectedPhotos.length} fotografia(s) na galeria
                </p>

                <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#111111] text-white text-xs font-medium hover:bg-[#202020] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Enviar fotografias</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic"
                    multiple
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length > 0) {
                        await onUploadToGallery(files, inspectGallery);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
              </div>

              {inspectedPhotos.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#8C8C8C]">
                  Nenhuma fotografia enviada para esta galeria ainda.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-h-[55vh] overflow-y-auto pr-1">
                  {inspectedPhotos.map((p) => (
                    <div
                      key={p.id}
                      className="border border-[#111111]/10 bg-[#F7F5F0] overflow-hidden"
                    >
                      <div className="aspect-[4/3] bg-[#202020] overflow-hidden">
                        <img
                          src={p.thumbnailPath}
                          alt={p.originalFilename}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-2.5 bg-white flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#111111] truncate">
                          {p.originalFilename}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <a
                            href={p.storagePath}
                            download={p.originalFilename}
                            className="p-1 text-[#8C8C8C] hover:text-[#111111]"
                            title="Baixar original"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePhoto(p);
                              toast.success('Fotografia removida.');
                            }}
                            className="p-1 text-[#8C8C8C] hover:text-[#991B1B] cursor-pointer"
                            title="Excluir fotografia"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
