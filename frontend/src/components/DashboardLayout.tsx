import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Menu, Shield } from 'lucide-react';
import { Sidebar, type NavItem } from './Sidebar';
import { LoadingState } from './Feedback';
import type { User } from '../types';

interface Props {
  portal: 'student' | 'teacher' | 'supervisor';
  user: User;
  items: NavItem[];
  onLogout: () => void;
  children: (active: string, navigate: (id: string) => void) => ReactNode;
}

export function DashboardLayout({ portal, user, items, onLogout, children }: Props) {
  const navigate = useNavigate();
  const section = useLocation().pathname.split('/')[2];
  const active = items.find(item => item.id === section)?.id ?? 'home';
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const supervisor = portal === 'supervisor';
  const Icon = supervisor ? Shield : BookOpen;

  useEffect(() => {
    const dialog = drawer.current!;
    if (!open) return;
    dialog.showModal();
    const desktop = window.matchMedia('(min-width: 768px)');
    const close = () => setOpen(false);
    desktop.addEventListener('change', close);
    return () => {
      dialog.close();
      desktop.removeEventListener('change', close);
    };
  }, [open]);

  const navigateTo = (id: string) => {
    setOpen(false);
    navigate(`/${portal}/${id === 'home' ? 'dashboard' : id}`);
  };
  const sidebar = { user, items, active, onNavigate: navigateTo, onLogout };

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-[#f0f4f8]">
      <Sidebar {...sidebar} />
      <dialog ref={drawer} id="mobile-navigation" aria-label="Navigation" onCancel={() => setOpen(false)}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent backdrop:bg-black/40">
        <div className="flex h-full">
          <Sidebar {...sidebar} className="flex h-dvh w-[min(18rem,85vw)] flex-col overflow-y-auto" />
          <button type="button" className="flex-1" aria-label="Close navigation menu" onClick={() => setOpen(false)} />
        </div>
      </dialog>
      <main id="content" tabIndex={-1} className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden">
        <div className="md:hidden sticky top-0 z-40 flex items-center justify-between border-b border-gray-200 bg-white/95 px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-blue-700">
              <Icon size={15} className="text-white" />
            </div>
            <div className="min-w-0">
              <span className="block font-semibold text-gray-900">EduPortal{supervisor && ' Supervisor'}</span>
              <span className="block truncate text-xs text-gray-600">{items.find(item => item.id === active)?.label}</span>
            </div>
          </div>
          <button type="button" aria-label="Open navigation menu" aria-controls="mobile-navigation"
            aria-expanded={open} onClick={() => setOpen(true)}
            className="grid min-h-11 min-w-11 place-items-center rounded-xl text-gray-700 hover:bg-gray-50">
            <Menu size={20} />
          </button>
        </div>
        <div key={active} className="dashboard-scroll flex-1 min-h-0 px-3 py-3 sm:px-6 sm:py-6 md:px-10 md:pt-8 animate-slide-up">
          <Suspense fallback={<LoadingState />}>{children(active, navigateTo)}</Suspense>
        </div>
      </main>
    </div>
  );
}
