import React from 'react';
import { ArrowRight, Camera, QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { Button } from '@/src/components/ui/button';
import { DEMO_PHOTO_ASSETS } from '@/src/lib/demoSeed';

interface AuthScreenProps {
  onOpenSampleGallery?: () => void;
}

export function AuthScreen({ onOpenSampleGallery }: AuthScreenProps) {
  const { signInWithGoogle, signingIn } = useAuth();
  const [authError, setAuthError] = React.useState<string | null>(null);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a autenticação com o Google.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#111111] flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="border-b border-[#111111]/10 bg-[#F7F5F0]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="font-editorial text-2xl font-semibold tracking-[0.14em] text-[#111111] whitespace-nowrap shrink-0"
          >
            FRAME
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm text-[#111111]/75">
            <a
              href="#arquitetura"
              className="hover:text-[#111111] transition-colors whitespace-nowrap shrink-0"
            >
              Fluxo de captura
            </a>
            <a
              href="#galerias-modelo"
              className="hover:text-[#111111] transition-colors whitespace-nowrap shrink-0"
            >
              Curadoria
            </a>
            <a
              href="#seguranca"
              className="hover:text-[#111111] transition-colors whitespace-nowrap shrink-0"
            >
              Privacidade
            </a>
          </nav>

          <div className="shrink-0">
            <Button
              onClick={handleSignIn}
              disabled={signingIn}
              className="whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Autenticando...' : 'Entrar no painel'}
            </Button>
          </div>
        </div>
      </header>

      {/* Split-Screen Editorial Hero */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-6 lg:px-10 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div className="space-y-6">
                <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C]">
                  Plataforma editorial para fotógrafos profissionais
                </p>
                <h1
                  className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-normal leading-[1.05] tracking-tight text-[#111111]"
                  style={{ textWrap: 'balance' }}
                >
                  Da câmera ao olhar dos convidados, no mesmo instante.
                </h1>
                <p className="text-base text-[#111111]/75 leading-relaxed max-w-xl">
                  Crie galerias independentes para cada evento, receba capturas da
                  Canon EOS R8 via aplicativo auxiliar no iPhone e entregue
                  fotografias em alta resolução com QR Code exclusivo em tempo real.
                </p>

                {authError && (
                  <p className="text-sm text-[#991B1B] border border-[#991B1B]/25 bg-white px-4 py-3">
                    {authError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Button
                    size="lg"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    className="gap-3"
                  >
                    <span>
                      {signingIn
                        ? 'Conectando conta...'
                        : 'Entrar com Google'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>

                  {onOpenSampleGallery && (
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={onOpenSampleGallery}
                    >
                      Explorar galeria pública
                    </Button>
                  )}
                </div>
              </div>

              <div className="pt-10 mt-10 border-t border-[#111111]/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#8C8C8C]">
                <span>Canon EOS R8 · iPhone 14</span>
                <span aria-hidden="true">·</span>
                <span>Originais preservados</span>
                <span aria-hidden="true">·</span>
                <span>QR Code de mesa para impressão</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[360px] lg:min-h-[520px] bg-[#202020] overflow-hidden border border-[#111111]/10">
                <img
                  src={DEMO_PHOTO_ASSETS.wedding1}
                  alt="Noivos caminhando sob arcos de pedra ao entardecer"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#111111]/85 via-[#111111]/35 to-transparent p-6 sm:p-8 text-white">
                  <p className="text-xs tracking-[0.14em] uppercase text-[#B99A65]">
                    Demonstração editorial
                  </p>
                  <p className="font-editorial text-2xl sm:text-3xl mt-1">
                    Casamento — Marina e Rafael
                  </p>
                  <p className="text-xs text-white/80 mt-1">
                    Fazenda Vila Rica · Entrega instantânea para convidados
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 3-Column Workflow Strip */}
        <section
          id="arquitetura"
          className="border-t border-[#111111]/10 bg-white py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-6 lg:px-10">
            <div className="max-w-2xl mb-12">
              <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C] mb-3">
                Arquitetura do fluxo
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-normal tracking-tight">
                Simplicidade operacional durante o evento.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12">
              <div className="space-y-3 pt-6 border-t border-[#111111]/15">
                <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
                  <span className="font-mono tabular-nums">01</span>
                  <Camera className="w-4 h-4 text-[#B99A65]" />
                </div>
                <h3 className="text-lg font-medium text-[#111111]">
                  Captura vinculada à galeria
                </h3>
                <p className="text-sm text-[#8C8C8C] leading-relaxed">
                  Selecione o evento ativo na Central de Captura. Fotografias
                  enviadas pelo fluxo Canon Camera Connect e aplicativo iOS
                  chegam diretamente à galeria correta sem misturar acervos.
                </p>
              </div>

              <div className="space-y-3 pt-6 border-t border-[#111111]/15">
                <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
                  <span className="font-mono tabular-nums">02</span>
                  <Smartphone className="w-4 h-4 text-[#B99A65]" />
                </div>
                <h3 className="text-lg font-medium text-[#111111]">
                  Fila resiliente e deduplicada
                </h3>
                <p className="text-sm text-[#8C8C8C] leading-relaxed">
                  Cada imagem recebe miniatura otimizada para navegação rápida
                  enquanto o arquivo original permanece protegido para download
                  individual com tentativas automáticas em caso de oscilação.
                </p>
              </div>

              <div className="space-y-3 pt-6 border-t border-[#111111]/15">
                <div className="flex items-center justify-between text-xs text-[#8C8C8C]">
                  <span className="font-mono tabular-nums">03</span>
                  <QrCode className="w-4 h-4 text-[#B99A65]" />
                </div>
                <h3 className="text-lg font-medium text-[#111111]">
                  QR Code e galeria ao vivo
                </h3>
                <p className="text-sm text-[#8C8C8C] leading-relaxed">
                  Convidados escaneiam o QR Code exclusivo sem criar conta. As
                  novas imagens surgem automaticamente na tela com opção de
                  visualização ampliada e download em alta resolução.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Curated Showcase */}
        <section
          id="galerias-modelo"
          className="border-t border-[#111111]/10 bg-[#F7F5F0] py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-6 lg:px-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs tracking-[0.18em] uppercase text-[#8C8C8C] mb-2">
                  Ambientes de demonstração incluídos
                </p>
                <h2 className="font-editorial text-3xl sm:text-4xl font-normal">
                  Três formatos prontos ao criar sua conta
                </h2>
              </div>
              <p className="text-xs text-[#8C8C8C]">
                Dados demonstrativos isolados e removíveis a qualquer momento
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  title: 'Casamento — Marina e Rafael',
                  meta: '14 nov 2026 · Itatiba, SP',
                  img: DEMO_PHOTO_ASSETS.wedding2,
                },
                {
                  title: 'Evento corporativo — Confraternização 2026',
                  meta: '03 dez 2026 · São Paulo, SP',
                  img: DEMO_PHOTO_ASSETS.corp1,
                },
                {
                  title: 'Aniversário — Festa de 15 anos',
                  meta: '25 out 2026 · Rio de Janeiro, RJ',
                  img: DEMO_PHOTO_ASSETS.bday1,
                },
              ].map((item) => (
                <article
                  key={item.title}
                  className="bg-white border border-[#111111]/10 overflow-hidden"
                >
                  <div className="aspect-[4/3] bg-[#202020] overflow-hidden">
                    <img
                      src={item.img}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-1.5">
                    <p className="text-xs text-[#8C8C8C]">
                      Demonstração · {item.meta}
                    </p>
                    <h3 className="font-editorial text-xl text-[#111111]">
                      {item.title}
                    </h3>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy & Security */}
        <section
          id="seguranca"
          className="border-t border-[#111111]/10 bg-[#111111] text-white py-14"
        >
          <div className="max-w-7xl mx-auto px-6 lg:px-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-[#B99A65] text-xs tracking-[0.16em] uppercase">
                <ShieldCheck className="w-4 h-4" />
                <span>Controle de acesso por fotógrafo</span>
              </div>
              <h2 className="font-editorial text-3xl font-normal">
                Cada estúdio administra exclusivamente seus eventos e galerias.
              </h2>
              <p className="text-sm text-white/70">
                Regras rígidas de isolamento no banco de dados, proteção opcional
                por senha em galerias privadas e controle granular de downloads.
              </p>
            </div>
            <Button
              variant="accent"
              size="lg"
              onClick={handleSignIn}
              disabled={signingIn}
            >
              Acessar meu painel
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#111111]/10 bg-[#F7F5F0] py-6">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8C8C8C]">
          <span>FRAME · Plataforma de Galerias Fotográficas Instantâneas</span>
          <span>Acesso protegido por autenticação verificada</span>
        </div>
      </footer>
    </div>
  );
}
