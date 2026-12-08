import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Clock,
  FilePlus2,
  FileSpreadsheet,
  GraduationCap,
  Handshake,
  HelpCircle,
  History,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import { ViewId, logoKopSukabumi } from '../../lib/constants';
import { UserRole } from '../../lib/types';

export interface NotificationItem {
  count: number;
  text: string;
  targetView: ViewId;
  filterKey?: string;
  filterValue?: string;
  examples: string[];
}

interface AdminShellProps {
  activeView: ViewId;
  onNavigate: (view: ViewId, filterPayload?: { key: string; value: string }) => void;
  userEmail: string;
  role: UserRole;
  dbConnected: boolean | null;
  notifications: NotificationItem[];
  onRefreshNotifications: () => void;
  onLogout: () => void;
  onOpenCommandPalette: () => void;
  children: React.ReactNode;
}

const VIEW_ICONS: Record<ViewId, React.ReactNode> = {
  dashboard: <LayoutDashboard className="h-4 w-4" />,
  'data-profil-umkm': <Store className="h-4 w-4" />,
  'input-profil-umkm': <FilePlus2 className="h-4 w-4" />,
  'data-umkm': <ClipboardList className="h-4 w-4" />,
  'input-umkm': <FilePlus2 className="h-4 w-4" />,
  'pengajuan-masuk': <Inbox className="h-4 w-4" />,
  'legalitas-umkm': <ShieldCheck className="h-4 w-4" />,
  'akun-layanan-umkm': <KeyRound className="h-4 w-4" />,
  'kemitraan-umkm': <Handshake className="h-4 w-4" />,
  'pelatihan-umkm': <GraduationCap className="h-4 w-4" />,
  'kegiatan-umkm': <CalendarDays className="h-4 w-4" />,
  'input-koperasi': <Building2 className="h-4 w-4" />,
  'data-koperasi': <Building2 className="h-4 w-4" />,
  'detail-koperasi': <BookOpen className="h-4 w-4" />,
  'riwayat-koperasi': <Clock className="h-4 w-4" />,
  'laporan-rekap': <FileSpreadsheet className="h-4 w-4" />,
  'laporan-pelayanan': <FileSpreadsheet className="h-4 w-4" />,
  'laporan-legalitas': <FileSpreadsheet className="h-4 w-4" />,
  'laporan-kegiatan': <FileSpreadsheet className="h-4 w-4" />,
  'laporan-pelatihan': <FileSpreadsheet className="h-4 w-4" />,
  'laporan-kemitraan': <FileSpreadsheet className="h-4 w-4" />,
  'laporan-koperasi': <FileSpreadsheet className="h-4 w-4" />,
  'catatan-perubahan': <History className="h-4 w-4" />,
  panduan: <HelpCircle className="h-4 w-4" />,
  pengaturan: <Settings className="h-4 w-4" />,
};

interface SidebarSection {
  title: string;
  items: Array<{ id: ViewId; label: string; adminOnly?: boolean }>;
}

const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    title: 'Utama',
    items: [{ id: 'dashboard', label: 'Dashboard' }],
  },
  {
    title: 'UMKM & Pelayanan',
    items: [
      { id: 'data-profil-umkm', label: 'Profil UMKM' },
      { id: 'input-profil-umkm', label: 'Tambah Profil UMKM' },
      { id: 'data-umkm', label: 'Data Pelayanan' },
      { id: 'input-umkm', label: 'Input Pelayanan UMKM', adminOnly: true },
      { id: 'pengajuan-masuk', label: 'Pengajuan Masuk', adminOnly: true },
    ],
  },
  {
    title: 'Legalitas & Pemberdayaan',
    items: [
      { id: 'legalitas-umkm', label: 'Legalitas UMKM' },
      { id: 'akun-layanan-umkm', label: 'Arsip Akun Layanan', adminOnly: true },
      { id: 'kemitraan-umkm', label: 'Kemitraan UMKM', adminOnly: true },
      { id: 'pelatihan-umkm', label: 'Pelatihan UMKM', adminOnly: true },
      { id: 'kegiatan-umkm', label: 'Kegiatan UMKM' },
    ],
  },
  {
    title: 'Koperasi',
    items: [
      { id: 'input-koperasi', label: 'Input Koperasi', adminOnly: true },
      { id: 'data-koperasi', label: 'Data Koperasi' },
      { id: 'detail-koperasi', label: 'Detail Koperasi' },
      { id: 'riwayat-koperasi', label: 'Riwayat Koperasi' },
    ],
  },
];

const LAPORAN_SUBITEMS: Array<{ id: ViewId; label: string; adminOnly?: boolean }> = [
  { id: 'laporan-rekap', label: 'Laporan Bulanan', adminOnly: true },
  { id: 'laporan-pelayanan', label: 'Laporan Pelayanan' },
  { id: 'laporan-legalitas', label: 'Laporan Legalitas' },
  { id: 'laporan-kegiatan', label: 'Laporan Kegiatan' },
  { id: 'laporan-pelatihan', label: 'Laporan Pelatihan', adminOnly: true },
  { id: 'laporan-kemitraan', label: 'Laporan Kemitraan', adminOnly: true },
  { id: 'laporan-koperasi', label: 'Laporan Koperasi' },
];

const SYSTEM_ITEMS: Array<{ id: ViewId; label: string; adminOnly?: boolean }> = [
  { id: 'catatan-perubahan', label: 'Catatan Perubahan', adminOnly: true },
  { id: 'panduan', label: 'Panduan Penggunaan' },
  { id: 'pengaturan', label: 'Pengaturan Akun' },
];

export function AdminShell({
  activeView,
  onNavigate,
  userEmail,
  role,
  dbConnected,
  notifications,
  onRefreshNotifications,
  onLogout,
  onOpenCommandPalette,
  children,
}: AdminShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [laporanOpen, setLaporanOpen] = useState(
    activeView.startsWith('laporan-')
  );
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeView.startsWith('laporan-')) setLaporanOpen(true);
  }, [activeView]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const isAllowed = (viewId: ViewId) => {
    if (role === 'tanpa') return viewId === 'dashboard' || viewId === 'pengaturan';
    if (role === 'petugas') {
      const adminOnlyIds: ViewId[] = [
        'input-umkm',
        'pengajuan-masuk',
        'akun-layanan-umkm',
        'kemitraan-umkm',
        'pelatihan-umkm',
        'input-koperasi',
        'laporan-rekap',
        'laporan-pelatihan',
        'laporan-kemitraan',
        'catatan-perubahan',
      ];
      return !adminOnlyIds.includes(viewId);
    }
    return true;
  };

  const totalNotif = notifications.reduce((acc, n) => acc + n.count, 0);
  const initialChar = (userEmail.includes('@') ? userEmail[0] : 'T').toUpperCase();
  const roleLabel =
    role === 'admin'
      ? 'Administrator'
      : role === 'petugas'
        ? 'Petugas'
        : role === 'tanpa'
          ? 'Belum Terdaftar'
          : 'Memeriksa Akses...';

  const handleNavClick = (view: ViewId) => {
    onNavigate(view);
    setDrawerOpen(false);
  };

  const renderNavContent = () => (
    <div className="flex flex-col h-full py-4 px-3 space-y-5 overflow-y-auto">
      {SIDEBAR_SECTIONS.map((sec) => {
        const visibleItems = sec.items.filter((i) => isAllowed(i.id));
        if (visibleItems.length === 0) return null;
        return (
          <div key={sec.title}>
            <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
              {sec.title}
            </p>
            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition ${
                      isActive
                        ? 'bg-[#0F4C81]/10 text-[#0F4C81] font-bold'
                        : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span
                      className={`shrink-0 ${
                        isActive ? 'text-[#0F4C81]' : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                    >
                      {VIEW_ICONS[item.id]}
                    </span>
                    <span className="truncate flex-1">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Collapsible Laporan Excel */}
      {LAPORAN_SUBITEMS.some((i) => isAllowed(i.id)) && (
        <div>
          <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Pelaporan
          </p>
          <button
            type="button"
            onClick={() => setLaporanOpen((o) => !o)}
            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition ${
              activeView.startsWith('laporan-')
                ? 'bg-[#0F4C81]/10 text-[#0F4C81] font-bold'
                : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <BarChart3 className="h-4 w-4 shrink-0" />
              <span>Laporan Excel</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${laporanOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <AnimatePresence initial={false}>
            {laporanOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="overflow-hidden ml-4 pl-2.5 mt-1 border-l border-slate-200 space-y-0.5"
              >
                {LAPORAN_SUBITEMS.filter((i) => isAllowed(i.id)).map((sub) => {
                  const isActive = activeView === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleNavClick(sub.id)}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        isActive
                          ? 'bg-[#0F4C81]/10 text-[#0F4C81] font-bold'
                          : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="truncate">{sub.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* System & Account */}
      <div>
        <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Sistem & Akun
        </p>
        <div className="space-y-0.5">
          {SYSTEM_ITEMS.filter((i) => isAllowed(i.id)).map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition ${
                  isActive
                    ? 'bg-[#0F4C81]/10 text-[#0F4C81] font-bold'
                    : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span
                  className={`shrink-0 ${
                    isActive ? 'text-[#0F4C81]' : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                >
                  {VIEW_ICONS[item.id]}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 h-16 bg-gradient-to-r from-[#0B3860] via-[#0F4C81] to-[#0F766E] text-white shadow-md">
        <div className="flex h-full items-center justify-between px-3 sm:px-5 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-xl border border-white/25 bg-white/10 p-2 text-white hover:bg-white/20 transition"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-white p-1 shadow shrink-0">
                <img
                  src={logoKopSukabumi}
                  alt="Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold tracking-tight leading-none truncate">
                  TARAPTI Admin
                </p>
                <p className="text-[11px] text-sky-100/80 mt-0.5 truncate hidden sm:block">
                  UPTD PLUT KUMKM Kabupaten Sukabumi
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Command Palette Trigger */}
            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden md:inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-xs text-white/90 hover:bg-white/20 transition"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Cari Menu...</span>
              <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">
                Ctrl+K
              </kbd>
            </button>

            {/* Real DB Connection Indicator */}
            <div
              className="hidden xl:flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold"
              title="Status koneksi database Supabase"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  dbConnected === true
                    ? 'bg-emerald-400'
                    : dbConnected === false
                      ? 'bg-rose-400'
                      : 'bg-amber-300'
                }`}
              />
              <span>
                {dbConnected === true
                  ? 'Terhubung'
                  : dbConnected === false
                    ? 'Terputus'
                    : 'Memeriksa...'}
              </span>
            </div>

            {/* Notifications Bell */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) onRefreshNotifications();
                }}
                className="relative rounded-xl border border-white/25 bg-white/10 p-2 text-white hover:bg-white/20 transition"
                aria-label="Notifikasi sistem"
              >
                <Bell className="h-4 w-4" />
                {totalNotif > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 border-2 border-[#0F4C81] px-1 text-[10px] font-extrabold grid place-items-center text-white">
                    {totalNotif > 99 ? '99+' : totalNotif}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3.5 text-slate-800 shadow-2xl z-50"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                      <p className="text-sm font-bold text-slate-900">Notifikasi Sistem</p>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {totalNotif} perhatian
                      </span>
                    </div>

                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        {role === 'tanpa'
                          ? 'Akun Anda belum didaftarkan.'
                          : 'Tidak ada peringatan. Semua data dalam kondisi aman.'}
                      </p>
                    ) : (
                      <div className="max-h-80 overflow-y-auto space-y-1.5">
                        {notifications.map((n, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onNavigate(
                                n.targetView,
                                n.filterKey && n.filterValue
                                  ? { key: n.filterKey, value: n.filterValue }
                                  : undefined
                              );
                            }}
                            className="block w-full rounded-xl p-2.5 text-left text-xs text-slate-700 hover:bg-sky-50 transition border border-transparent hover:border-sky-100"
                          >
                            <p className="leading-snug">
                              <span className="font-extrabold text-[#0F4C81]">{n.count}</span>
                              {n.text}
                            </p>
                            {n.examples.length > 0 && (
                              <div className="mt-1 space-y-0.5 text-[11px] text-slate-500">
                                {n.examples.map((ex, i) => (
                                  <p key={i} className="truncate">
                                    • {ex}
                                  </p>
                                ))}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Badge */}
            <div className="hidden sm:flex items-center gap-2.5 rounded-xl border border-white/20 bg-white/10 pl-1.5 pr-3 py-1">
              <div className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-xs font-extrabold text-white shadow">
                {initialChar}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-bold text-white flex items-center gap-1">
                  {roleLabel}
                  {role === 'admin' && <Award className="h-3 w-3 text-amber-300" />}
                </p>
                <p className="text-[11px] text-sky-100/80 max-w-[160px] truncate">
                  {userEmail}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500/80 hover:border-rose-300/60 transition"
              title="Keluar dari sesi"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container with Desktop Sidebar */}
      <div className="flex flex-1 min-h-0">
        <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200/80 bg-white">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">{renderNavContent()}</div>
        </aside>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {drawerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 lg:hidden bg-slate-900/50 backdrop-blur-[2px]"
              onClick={() => setDrawerOpen(false)}
            >
              <motion.div
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                onClick={(e) => e.stopPropagation()}
                className="h-full w-72 bg-white shadow-2xl flex flex-col"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 bg-[#0F4C81] text-white">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-8 w-8 place-items-center rounded-lg bg-white p-1">
                      <img src={logoKopSukabumi} alt="Logo" className="h-full w-full object-contain" />
                    </div>
                    <span className="text-sm font-extrabold">TARAPTI Admin</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="rounded-lg p-1 text-white/80 hover:bg-white/15"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex-1 min-h-0">{renderNavContent()}</div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main View Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto flex flex-col">
          {role === 'petugas' && (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900 font-medium">
              Anda masuk sebagai <b>Petugas</b>: data dapat dilihat, sedangkan perubahan data hanya dapat dilakukan oleh Admin (kecuali Kegiatan UMKM dan Pengaturan Akun pribadi).
            </div>
          )}
          {role === 'tanpa' && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-900 font-medium">
              Akun Anda belum didaftarkan sebagai petugas atau sudah dinonaktifkan. Hubungi Administrator untuk mengaktifkannya.
            </div>
          )}

          <div className="flex-1">{children}</div>

          <footer className="mt-10 pt-5 pb-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <p className="font-semibold">
              TARAPTI UPTD PLUT KUMKM Kabupaten Sukabumi · © 2026
            </p>
            <p>Dinas Koperasi, Usaha Kecil dan Menengah</p>
          </footer>
        </main>
      </div>
    </div>
  );
}
