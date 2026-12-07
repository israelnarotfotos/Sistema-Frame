import React, { useEffect, useState } from 'react';
import { Copy, Key, Plus, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/src/contexts/AuthContext';
import { CompanionKey } from '@/src/types/frame';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';

export function SettingsView() {
  const { profile, user, updateProfileSettings, getToken } = useAuth();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [studioName, setStudioName] = useState(profile?.studioName || 'Estúdio FRAME');
  const [defaultCameraModel, setDefaultCameraModel] = useState(
    profile?.defaultCameraModel || 'Canon EOS R8'
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [keys, setKeys] = useState<CompanionKey[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState('iPhone 14 · Canon EOS R8');
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [creatingKey, setCreatingKey] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setStudioName(profile.studioName || 'Estúdio FRAME');
      setDefaultCameraModel(profile.defaultCameraModel || 'Canon EOS R8');
    }
  }, [profile]);

  const loadKeys = React.useCallback(async () => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch('/api/companion/keys', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = (await res.json()) as { keys: CompanionKey[] };
      setKeys(data.keys || []);
    }
  }, [getToken]);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfileSettings({
        fullName,
        studioName,
        defaultCameraModel,
      });
      toast.success('Configurações do estúdio atualizadas.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar perfil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleGenerateKey = async () => {
    setCreatingKey(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/companion/keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ label: newKeyLabel }),
      });
      const data = (await res.json()) as { apiKey?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Falha ao gerar chave.');
      setRevealedKey(data.apiKey || null);
      await loadKeys();
      toast.success('Chave de integração iOS gerada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar chave.');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    const token = await getToken();
    if (!token) return;
    const res = await fetch(`/api/companion/keys/${keyId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadKeys();
      toast.success('Chave revogada.');
    }
  };

  const ingestEndpoint = `${window.location.origin}/api/v1/ingest`;

  return (
    <div className="space-y-10 max-w-4xl">
      <div className="pb-6 border-b border-[#111111]/10 space-y-1">
        <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
          Preferências e hardware
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[#111111]">
          Configurações
        </h1>
      </div>

      {/* Studio Profile */}
      <section className="bg-white border border-[#111111]/10 p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <h2 className="font-editorial text-2xl font-normal text-[#111111]">
            Perfil do fotógrafo
          </h2>
          <p className="text-xs text-[#8C8C8C]">
            Conta conectada: {user?.email}
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Nome completo
              </label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#111111]">
                Nome do estúdio
              </label>
              <Input
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5 max-w-sm">
            <label className="text-xs font-medium text-[#111111]">
              Câmera padrão
            </label>
            <Input
              value={defaultCameraModel}
              onChange={(e) => setDefaultCameraModel(e.target.value)}
            />
          </div>

          <div className="pt-2">
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? 'Salvando...' : 'Salvar perfil'}
            </Button>
          </div>
        </form>
      </section>

      {/* Native iOS Companion Integration */}
      <section className="bg-white border border-[#111111]/10 p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[#B99A65] font-medium uppercase tracking-wider">
              <Smartphone className="w-4 h-4" />
              <span>Integração iOS (Swift · PhotoKit · Canon Camera Connect)</span>
            </div>
            <h2 className="font-editorial text-2xl font-normal text-[#111111]">
              Chaves do aplicativo auxiliar iOS
            </h2>
            <p className="text-xs text-[#8C8C8C] max-w-2xl leading-relaxed">
              O aplicativo nativo em Swift para iPhone 14 observa novas imagens
              salvas pelo Canon Camera Connect na fototeca (PHPhotoLibrary) e
              envia cada arquivo automaticamente para o endpoint abaixo.
            </p>
          </div>
        </div>

        <div className="bg-[#F7F5F0] border border-[#111111]/10 p-4 space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[#8C8C8C]">
            Endpoint de ingestão automática
          </p>
          <div className="flex items-center justify-between gap-3">
            <code className="font-mono text-xs text-[#111111] break-all">
              POST {ingestEndpoint}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(ingestEndpoint);
                toast.success('Endpoint copiado.');
              }}
              className="text-xs font-medium text-[#111111] hover:text-[#B99A65] shrink-0 inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copiar</span>
            </button>
          </div>
          <p className="font-mono text-[11px] text-[#8C8C8C]">
            Headers: x-frame-api-key: &lt;SUA_CHAVE&gt; · Multipart: file, galleryId,
            cameraModel, deviceName
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            value={newKeyLabel}
            onChange={(e) => setNewKeyLabel(e.target.value)}
            placeholder="Nome do dispositivo (ex.: iPhone 14 Pro)"
            className="sm:max-w-xs"
          />
          <Button onClick={handleGenerateKey} disabled={creatingKey}>
            <Plus className="w-4 h-4" />
            <span>{creatingKey ? 'Gerando...' : 'Gerar nova chave iOS'}</span>
          </Button>
        </div>

        {revealedKey && (
          <div className="border border-[#B99A65] bg-[#B99A65]/10 p-4 space-y-2">
            <p className="text-xs font-medium text-[#111111]">
              Copie esta chave agora — por segurança ela não será exibida
              novamente:
            </p>
            <div className="flex items-center justify-between gap-3 bg-white border border-[#111111]/10 px-3 py-2">
              <code className="font-mono text-xs text-[#111111] break-all">
                {revealedKey}
              </code>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(revealedKey);
                  toast.success('Chave copiada.');
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar</span>
              </Button>
            </div>
          </div>
        )}

        <div className="divide-y divide-[#111111]/10 border-t border-[#111111]/10">
          {keys.length === 0 ? (
            <p className="py-4 text-xs text-[#8C8C8C]">
              Nenhuma chave de integração cadastrada até o momento.
            </p>
          ) : (
            keys.map((k) => (
              <div
                key={k.id}
                className="py-3.5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Key className="w-4 h-4 text-[#B99A65] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111111] truncate">
                      {k.label}
                    </p>
                    <p className="font-mono text-[11px] text-[#8C8C8C]">
                      {k.keyPrefix}
                      {k.lastUsedAt ? ` · Último uso em ${k.lastUsedAt.slice(0, 10)}` : ''}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRevokeKey(k.id)}
                  className="text-[#991B1B] hover:text-[#991B1B]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Revogar</span>
                </Button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
