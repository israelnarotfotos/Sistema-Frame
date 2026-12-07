import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  Camera,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X,
} from 'lucide-react';
import { AdminSection } from '@/src/types/frame';
import { useAuth } from '@/src/contexts/AuthContext';
import { cn } from '@/src/lib/utils';

interface AdminLayoutProps {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  pendingCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Visão geral', icon: LayoutDashboard },
  { id: 'events', label: 'Meus eventos', icon: Calendar },
  { id: 'galleries', label: 'Minhas galerias', icon: Images },
  { id: 'capture', label: 'Central de captura', icon: Camera },
  { id: 'transfers', label: 'Transferências', icon: ArrowLeftRight },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

export function AdminLayout({
  activeSection,
  onSelectSection,
  pendingCount,
  children,
}: AdminLayoutProps) {
  const { user, profile, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeLabel =
    NAV_ITEMS.find((item) => item.id === activeSection)?.label || 'Visão geral';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#111111] text-white">
      <div className="h-16 px-6 flex items-center justify-between border-b border-white/10">
        <span className="font-editorial text-2xl font-medium tracking-[0.18em] text-white whitespace-nowrap">
          FRAME
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 text-white/70 hover:text-white cursor-pointer"
          aria-label="Fechar menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-6 py-5 border-b border-white/10">
        <p className="text-xs text-[#8C8C8C] truncate">
          {profile?.studioName || 'Estúdio FRAME'}
        </p>
        <p className="text-sm font-medium text-white truncate mt-0.5">
          {profile?.fullName || user?.displayName || 'Fotógrafo'}
        </p>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Menu principal">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileMenuOpen(false);
              }}
              className={cn(
                'w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors cursor-pointer whitespace-nowrap',
                isActive
                  ? 'bg-[#202020] text-[#B99A65] font-medium'
                  : 'text-white/75 hover:text-white hover:bg-[#202020]/60'
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={cn(
                    'w-4 h-4 shrink-0',
                    isActive ? 'text-[#B99A65]' : 'text-[#8C8C8C]'
                  )}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'transfers' && pendingCount > 0 && (
                <span className="font-mono text-[11px] text-[#B99A65] tabular-nums">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 text-xs text-white/70 hover:text-white hover:bg-[#202020] transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 text-[#8C8C8C]" />
          <span>Encerrar sessão</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#111111] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#111111]/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-[#111111]/10 bg-white px-5 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#111111] hover:bg-[#F7F5F0] cursor-pointer"
              aria-label="Abrir navegação"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#8C8C8C] min-w-0">
              <span className="hidden sm:inline">FRAME</span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-[#111111] font-medium truncate">
                {activeLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {user?.photoURL && (
              <img
                src={user.photoURL}
                alt={profile?.fullName || 'Fotógrafo'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 object-cover border border-[#111111]/15"
              />
            )}
            <span className="hidden sm:inline text-xs text-[#8C8C8C] truncate max-w-[200px]">
              {user?.email}
            </span>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 lg:p-10 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
