import React, { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download, ExternalLink, Printer, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { GalleryRecord } from '@/src/types/frame';
import { formatDateBR, getPublicGalleryUrl } from '@/src/lib/utils';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';

interface QRCodeModalProps {
  gallery: GalleryRecord | null;
  onClose: () => void;
  onOpenPublicGallery: (slug: string) => void;
}

export function QRCodeModal({
  gallery,
  onClose,
  onOpenPublicGallery,
}: QRCodeModalProps) {
  const canvasWrapRef = useRef<HTMLDivElement>(null);

  if (!gallery) return null;

  const publicUrl = getPublicGalleryUrl(gallery.slug);

  const handleDownloadPng = () => {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    if (!canvas) {
      toast.error('QR Code ainda não renderizado.');
      return;
    }

    // Compose an editorial high-res PNG card with event title + QR
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 900;
    exportCanvas.height = 1160;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, exportCanvas.width - 72, exportCanvas.height - 72);

    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.font = '600 24px Georgia, serif';
    ctx.fillText('F R A M E', exportCanvas.width / 2, 120);

    ctx.font = '400 42px Georgia, serif';
    const title = gallery.title.slice(0, 40);
    ctx.fillText(title, exportCanvas.width / 2, 200);

    ctx.fillStyle = '#8C8C8C';
    ctx.font = '400 20px sans-serif';
    ctx.fillText(formatDateBR(gallery.eventDate), exportCanvas.width / 2, 245);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(210, 310, 480, 480);
    ctx.drawImage(canvas, 250, 350, 400, 400);

    ctx.fillStyle = '#111111';
    ctx.font = '500 22px sans-serif';
    ctx.fillText(
      'Aponte a câmera do celular para acessar as fotografias',
      exportCanvas.width / 2,
      870
    );

    ctx.fillStyle = '#8C8C8C';
    ctx.font = '400 16px monospace';
    ctx.fillText(`/${gallery.slug}`, exportCanvas.width / 2, 920);

    const dataUrl = exportCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `FRAME_QRCode_${gallery.slug}.png`;
    a.click();
    toast.success('QR Code salvo em PNG.');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success('Link público copiado.');
    } catch {
      toast.error('Não foi possível copiar automaticamente.');
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: gallery.title,
          text: `Acesse as fotografias ao vivo de ${gallery.title}`,
          url: publicUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    await handleCopy();
  };

  return (
    <Dialog open={Boolean(gallery)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Compartilhamento e QR Code</DialogTitle>
          <DialogDescription>
            Cartão editorial pronto para impressão em mesas, recepção ou envio
            direto aos convidados.
          </DialogDescription>
        </DialogHeader>

        {/* Printable Editorial Card */}
        <div className="print-qr-sheet bg-[#F7F5F0] border border-[#111111]/15 p-8 text-center space-y-5">
          <p className="font-editorial text-sm tracking-[0.26em] uppercase text-[#111111]">
            FRAME
          </p>
          <div className="space-y-1">
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#111111]">
              {gallery.title}
            </h3>
            <p className="text-xs text-[#8C8C8C]">
              {formatDateBR(gallery.eventDate)}
            </p>
          </div>

          <div
            ref={canvasWrapRef}
            className="inline-flex p-5 bg-white border border-[#111111]/10"
          >
            <QRCodeCanvas
              value={publicUrl}
              size={220}
              bgColor="#FFFFFF"
              fgColor="#111111"
              level="H"
            />
          </div>

          <div className="space-y-1 max-w-sm mx-auto">
            <p className="text-sm font-medium text-[#111111]">
              Escaneie para visualizar e baixar suas fotografias em tempo real
            </p>
            <p className="font-mono text-[11px] text-[#8C8C8C] break-all">
              {publicUrl}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
          <Button onClick={handleDownloadPng}>
            <Download className="w-4 h-4" />
            <span>Baixar PNG</span>
          </Button>
          <Button variant="outline" onClick={handleCopy}>
            <Copy className="w-4 h-4" />
            <span>Copiar link</span>
          </Button>
          <Button variant="outline" onClick={handleShare}>
            <Share2 className="w-4 h-4" />
            <span>Compartilhar</span>
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="w-4 h-4" />
            <span>Imprimir cartão</span>
          </Button>
          <Button
            variant="accent"
            className="col-span-2 sm:col-span-2"
            onClick={() => {
              onClose();
              onOpenPublicGallery(gallery.slug);
            }}
          >
            <ExternalLink className="w-4 h-4" />
            <span>Abrir página pública</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
