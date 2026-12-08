import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldAlert, LogOut } from 'lucide-react';
import { supabaseClient } from './lib/supabase';
import { ADMIN_ONLY_VIEWS, ALL_NAV_ITEMS, ViewId, logoKopSukabumi } from './lib/constants';
import { formatTanggalID, shiftDate, todayWIB } from './lib/formatters';
import { DeepLinkFilter, UserRole } from './lib/types';

import { ToastProvider, useToast } from './components/ui/ToastProvider';
import { DialogProvider, useDialog } from './components/ui/DialogProvider';
import { LoginView } from './components/auth/LoginView';
import { AdminShell, NotificationItem } from './components/layout/AdminShell';
import { CommandPalette } from './components/layout/CommandPalette';

import { DashboardView } from './modules/DashboardView';
import { ProfilUmkmView } from './modules/ProfilUmkmView';
import { ProfilUmkmFormView } from './modules/ProfilUmkmFormView';
import { PelayananView } from './modules/PelayananView';
import { PengajuanView } from './modules/PengajuanView';
import { LegalitasView } from './modules/LegalitasView';
import { ArsipAkunView } from './modules/ArsipAkunView';
import { KemitraanView } from './modules/KemitraanView';
import { KegiatanView } from './modules/KegiatanView';
import { PelatihanView } from './modules/PelatihanView';
import { KoperasiView } from './modules/KoperasiView';
import { LaporanMode, LaporanView } from './modules/LaporanView';
import { SystemView } from './modules/SystemView';

const VALID_VIEWS = new Set<ViewId>(ALL_NAV_ITEMS.map((item) => item.id));

function parseHashToView(hashStr: string): ViewId {
  const cleaned = hashStr.replace(/^#/, '').trim();
  if (cleaned === 'laporan') return 'laporan-rekap';
  if (VALID_VIEWS.has(cleaned as ViewId)) return cleaned as ViewId;
  return 'dashboard';
}

function TaraptiPortal() {
  const { showToast } = useToast();
  const { confirmAction } = useDialog();

  // Auth & Role
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);

  // Navigation & UI
  const [activeView, setActiveView] = useState<ViewId>(() =>
    parseHashToView(window.location.hash)
  );
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Cross-view bridges
  const [editingUmkmId, setEditingUmkmId] = useState<string | null>(null);
  const [selectedKopId, setSelectedKopId] = useState<string>('');
  const [deepLinkFilter, setDeepLinkFilter] = useState<DeepLinkFilter | null>(null);

  // =========================================================================
  // 1. SUPABASE AUTH SESSION LISTENER
  // =========================================================================
  useEffect(() => {
    let mounted = true;

    supabaseClient.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: sub } = supabaseClient.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession ?? null);
      setAuthReady(true);
      if (!nextSession) {
        setRole(null);
        setNotifications([]);
        setDbConnected(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // =========================================================================
  // 2. ROLE CHECK (is_active_admin & is_active_staff) + DB HEALTH CHECK
  // =========================================================================
  useEffect(() => {
    if (!session) return;
    let active = true;

    const checkAccessAndDb = async () => {
      try {
        const [resAdmin, resStaff, resDb] = await Promise.all([
          supabaseClient.rpc('is_active_admin'),
          supabaseClient.rpc('is_active_staff'),
          supabaseClient.from('ref_sektor_usaha').select('*', { count: 'exact', head: true }),
        ]);
        if (!active) return;

        const nextRole: UserRole = resAdmin.data
          ? 'admin'
          : resStaff.data
            ? 'petugas'
            : resAdmin.error && resStaff.error
              ? null
              : 'tanpa';
        setRole(nextRole);
        setDbConnected(!resDb.error);
      } catch {
        if (!active) return;
        setDbConnected(false);
      }
    };

    checkAccessAndDb();
    return () => {
      active = false;
    };
  }, [session]);

  // =========================================================================
  // 3. ROLE-BASED VIEW GUARD & HASH SYNC
  // =========================================================================
  const isViewAllowed = useCallback(
    (view: ViewId): boolean => {
      if (role === 'tanpa') {
        return view === 'pengaturan' || view === 'panduan';
      }
      if (role === 'petugas' && ADMIN_ONLY_VIEWS.includes(view)) {
        return false;
      }
      return true;
    },
    [role]
  );

  const navigate = useCallback(
    (view: ViewId, filterPayload?: { key: string; value: string }) => {
      let target = VALID_VIEWS.has(view) ? view : 'dashboard';
      if (role === 'petugas' && ADMIN_ONLY_VIEWS.includes(target)) {
        target = 'dashboard';
        showToast('warning', 'Akses Terbatas', 'Halaman tersebut khusus untuk Administrator.');
      } else if (role === 'tanpa' && target !== 'pengaturan' && target !== 'panduan') {
        target = 'pengaturan';
      }

      if (target !== 'input-profil-umkm' && editingUmkmId && view !== 'input-profil-umkm') {
        setEditingUmkmId(null);
      }

      if (filterPayload) {
        setDeepLinkFilter({
          key: filterPayload.key,
          value: filterPayload.value,
          nonce: Date.now(),
        });
      }

      const nextHash = `#${target}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      setActiveView(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [role, editingUmkmId, showToast]
  );

  useEffect(() => {
    const onHashOrPop = () => {
      const parsed = parseHashToView(window.location.hash);
      if (role === 'petugas' && ADMIN_ONLY_VIEWS.includes(parsed)) {
        window.history.replaceState(null, '', '#dashboard');
        setActiveView('dashboard');
      } else {
        setActiveView(parsed);
      }
    };
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, [role]);

  useEffect(() => {
    if (role === 'petugas' && ADMIN_ONLY_VIEWS.includes(activeView)) {
      window.history.replaceState(null, '', '#dashboard');
      setActiveView('dashboard');
    }
  }, [role, activeView]);

  // =========================================================================
  // 4. KEYBOARD SHORTCUT: CTRL+K / CMD+K COMMAND PALETTE
  // =========================================================================
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session]);

  // =========================================================================
  // 5. LIVE SYSTEM NOTIFICATIONS
  // =========================================================================
  const loadNotifications = useCallback(async () => {
    if (!session || !role || role === 'tanpa') {
      setNotifications([]);
      return;
    }

    try {
      const today = todayWIB();
      const p30 = shiftDate(today, 30);
      const p60 = shiftDate(today, 60);
      const isAdmin = role === 'admin';

      const countQuery = async (
        q: PromiseLike<{ count: number | null; error: unknown }>
      ): Promise<number> => {
        const { count, error } = await q;
        return error ? 0 : count || 0;
      };

      const sampleQuery = async <T,>(
        q: PromiseLike<{ data: T[] | null; error: unknown }>,
        fmt: (row: T) => string
      ): Promise<string[]> => {
        const { data, error } = await q;
        if (error || !data) return [];
        return data.map(fmt);
      };

      const fmtKs = (x: { nama_kerja_sama: string; tanggal_berakhir: string }) =>
        `${x.nama_kerja_sama} (berakhir ${formatTanggalID(x.tanggal_berakhir)})`;

      const fmtLg = (x: {
        jenis_legalitas: string | null;
        tanggal_berakhir: string | null;
        master_umkm: { nama_usaha: string | null } | { nama_usaha: string | null }[] | null;
      }) => {
        const m = Array.isArray(x.master_umkm) ? x.master_umkm[0] : x.master_umkm;
        return `${x.jenis_legalitas || 'Legalitas'} · ${m?.nama_usaha || '-'} (berakhir ${formatTanggalID(
          x.tanggal_berakhir
        )})`;
      };

      const [baru, ksLewat, ksSegera, lgLewat, lgSegera, cKsLewat, cKsSegera, cLgLewat, cLgSegera] =
        await Promise.all([
          isAdmin
            ? countQuery(
                supabaseClient
                  .from('pengajuan_tarapti')
                  .select('*', { count: 'exact', head: true })
                  .eq('status', 'Baru')
              )
            : Promise.resolve(0),
          isAdmin
            ? countQuery(
                supabaseClient
                  .from('master_kemitraan')
                  .select('*', { count: 'exact', head: true })
                  .eq('status_kemitraan', 'Berjalan')
                  .lt('tanggal_berakhir', today)
              )
            : Promise.resolve(0),
          isAdmin
            ? countQuery(
                supabaseClient
                  .from('master_kemitraan')
                  .select('*', { count: 'exact', head: true })
                  .eq('status_kemitraan', 'Berjalan')
                  .gte('tanggal_berakhir', today)
                  .lte('tanggal_berakhir', p30)
              )
            : Promise.resolve(0),
          countQuery(
            supabaseClient
              .from('umkm_legalitas')
              .select('*', { count: 'exact', head: true })
              .eq('status_legalitas', 'Terbit')
              .lt('tanggal_berakhir', today)
          ),
          countQuery(
            supabaseClient
              .from('umkm_legalitas')
              .select('*', { count: 'exact', head: true })
              .eq('status_legalitas', 'Terbit')
              .gte('tanggal_berakhir', today)
              .lte('tanggal_berakhir', p60)
          ),
          isAdmin
            ? sampleQuery(
                supabaseClient
                  .from('master_kemitraan')
                  .select('nama_kerja_sama,tanggal_berakhir')
                  .eq('status_kemitraan', 'Berjalan')
                  .lt('tanggal_berakhir', today)
                  .order('tanggal_berakhir')
                  .limit(3),
                fmtKs
              )
            : Promise.resolve([]),
          isAdmin
            ? sampleQuery(
                supabaseClient
                  .from('master_kemitraan')
                  .select('nama_kerja_sama,tanggal_berakhir')
                  .eq('status_kemitraan', 'Berjalan')
                  .gte('tanggal_berakhir', today)
                  .lte('tanggal_berakhir', p30)
                  .order('tanggal_berakhir')
                  .limit(3),
                fmtKs
              )
            : Promise.resolve([]),
          sampleQuery(
            supabaseClient
              .from('umkm_legalitas')
              .select('jenis_legalitas,tanggal_berakhir,master_umkm(nama_usaha)')
              .eq('status_legalitas', 'Terbit')
              .lt('tanggal_berakhir', today)
              .order('tanggal_berakhir')
              .limit(3),
            fmtLg
          ),
          sampleQuery(
            supabaseClient
              .from('umkm_legalitas')
              .select('jenis_legalitas,tanggal_berakhir,master_umkm(nama_usaha)')
              .eq('status_legalitas', 'Terbit')
              .gte('tanggal_berakhir', today)
              .lte('tanggal_berakhir', p60)
              .order('tanggal_berakhir')
              .limit(3),
            fmtLg
          ),
        ]);

      const items: NotificationItem[] = [
        {
          count: baru,
          text: 'pengajuan baru menunggu diproses',
          targetView: 'pengajuan-masuk' as ViewId,
          filterKey: 'pengajuan-filter',
          filterValue: 'Baru',
          examples: [],
        },
        {
          count: ksLewat,
          text: 'kerja sama sudah melewati tanggal berakhir (ubah status atau perpanjang)',
          targetView: 'kemitraan-umkm' as ViewId,
          filterKey: 'kemitraan-filter-masa',
          filterValue: 'lewat',
          examples: cKsLewat,
        },
        {
          count: ksSegera,
          text: 'kerja sama berakhir dalam 30 hari',
          targetView: 'kemitraan-umkm' as ViewId,
          filterKey: 'kemitraan-filter-masa',
          filterValue: 'segera',
          examples: cKsSegera,
        },
        {
          count: lgLewat,
          text: 'legalitas sudah kedaluwarsa (perbarui tanggal berakhir atau status)',
          targetView: 'legalitas-umkm' as ViewId,
          filterKey: 'filter-masa-legalitas',
          filterValue: 'lewat',
          examples: cLgLewat,
        },
        {
          count: lgSegera,
          text: 'legalitas berakhir dalam 60 hari',
          targetView: 'legalitas-umkm' as ViewId,
          filterKey: 'filter-masa-legalitas',
          filterValue: 'segera',
          examples: cLgSegera,
        },
      ].filter((x) => x.count > 0);

      setNotifications(items);
    } catch {
      // Notifikasi bukan fungsi kritis; abaikan kegagalan sementara
    }
  }, [session, role]);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 300000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  // =========================================================================
  // 6. LOGOUT HANDLER
  // =========================================================================
  const handleLogout = async () => {
    const ok = await confirmAction({
      title: 'Keluar dari TARAPTI',
      message: 'Apakah Anda yakin ingin mengakhiri sesi admin saat ini?',
      confirmLabel: 'Keluar',
      danger: true,
    });
    if (!ok) return;
    await supabaseClient.auth.signOut();
  };

  // =========================================================================
  // 7. LOADING / AUTH SPLASH
  // =========================================================================
  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F9] text-slate-700 gap-4">
        <img
          src={logoKopSukabumi}
          alt="Lambang Kabupaten Sukabumi"
          className="h-16 w-auto animate-pulse"
        />
        <div className="text-center">
          <p className="text-sm font-bold text-[#0F4C81]">TARAPTI UPTD PLUT KUMKM</p>
          <p className="text-xs text-slate-500 mt-1">Memeriksa sesi pengguna...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <LoginView />;
  }

  const userEmail = session.user?.email || '';
  const userId = session.user?.id || '';
  const lastSignIn = session.user?.last_sign_in_at || null;

  // =========================================================================
  // 8. RENDER ACTIVE VIEW CONTENT
  // =========================================================================
  const renderView = () => {
    if (role === 'tanpa' && activeView !== 'pengaturan' && activeView !== 'panduan') {
      return (
        <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm space-y-4 max-w-xl mx-auto my-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-slate-900">Akun Belum Terdaftar</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Akun Anda (<b>{userEmail}</b>) berhasil masuk ke autentikasi, tetapi belum didaftarkan ke peran Petugas atau Administrator TARAPTI. Silakan hubungi Administrator UPTD PLUT KUMKM.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('pengaturan')}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Lihat Info Akun Saya
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>
      );
    }

    switch (activeView) {
      case 'dashboard':
        return <DashboardView userEmail={userEmail} role={role} />;

      case 'data-profil-umkm':
        return (
          <ProfilUmkmView
            role={role}
            onNavigate={navigate}
            onEditUmkm={(id) => {
              setEditingUmkmId(id);
              navigate('input-profil-umkm');
            }}
          />
        );

      case 'input-profil-umkm':
        return (
          <ProfilUmkmFormView
            editingUmkmId={editingUmkmId}
            onClearEditing={() => setEditingUmkmId(null)}
            onNavigate={navigate}
            role={role}
          />
        );

      case 'data-umkm':
        return <PelayananView mode="data" role={role} onNavigate={navigate} />;

      case 'input-umkm':
        return <PelayananView mode="input" role={role} onNavigate={navigate} />;

      case 'pengajuan-masuk':
        return (
          <PengajuanView
            deepLinkFilter={deepLinkFilter}
            onNotificationChanged={loadNotifications}
          />
        );

      case 'legalitas-umkm':
        return (
          <LegalitasView
            role={role}
            deepLinkFilter={deepLinkFilter}
            onNotificationChanged={loadNotifications}
          />
        );

      case 'akun-layanan-umkm':
        return <ArsipAkunView />;

      case 'kemitraan-umkm':
        return (
          <KemitraanView
            deepLinkFilter={deepLinkFilter}
            onNotificationChanged={loadNotifications}
          />
        );

      case 'kegiatan-umkm':
        return <KegiatanView />;

      case 'pelatihan-umkm':
        return <PelatihanView />;

      case 'input-koperasi':
        return (
          <KoperasiView
            mode="input"
            role={role}
            onNavigate={navigate}
            externalSelectedKopId={selectedKopId}
            onExternalSelectKopId={setSelectedKopId}
          />
        );

      case 'data-koperasi':
        return (
          <KoperasiView
            mode="data"
            role={role}
            onNavigate={navigate}
            externalSelectedKopId={selectedKopId}
            onExternalSelectKopId={setSelectedKopId}
          />
        );

      case 'detail-koperasi':
        return (
          <KoperasiView
            mode="detail"
            role={role}
            onNavigate={navigate}
            externalSelectedKopId={selectedKopId}
            onExternalSelectKopId={setSelectedKopId}
          />
        );

      case 'riwayat-koperasi':
        return (
          <KoperasiView
            mode="riwayat"
            role={role}
            onNavigate={navigate}
            externalSelectedKopId={selectedKopId}
            onExternalSelectKopId={setSelectedKopId}
          />
        );

      case 'laporan-rekap':
      case 'laporan-pelayanan':
      case 'laporan-legalitas':
      case 'laporan-kegiatan':
      case 'laporan-pelatihan':
      case 'laporan-kemitraan':
      case 'laporan-koperasi': {
        const laporanMode = activeView.replace('laporan-', '') as LaporanMode;
        return <LaporanView mode={laporanMode} onNavigate={navigate} />;
      }

      case 'catatan-perubahan':
      case 'panduan':
      case 'pengaturan':
        return (
          <SystemView
            mode={activeView}
            userEmail={userEmail}
            userId={userId}
            lastSignIn={lastSignIn}
            role={role}
          />
        );

      default:
        return <DashboardView userEmail={userEmail} role={role} />;
    }
  };

  return (
    <>
      <AdminShell
        activeView={activeView}
        onNavigate={navigate}
        userEmail={userEmail}
        role={role}
        dbConnected={dbConnected}
        notifications={notifications}
        onRefreshNotifications={loadNotifications}
        onLogout={handleLogout}
        onOpenCommandPalette={() => setCmdOpen(true)}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {renderView()}
          </motion.div>
        </AnimatePresence>
      </AdminShell>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={(v) => navigate(v)}
        isAllowed={isViewAllowed}
      />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <DialogProvider>
        <TaraptiPortal />
      </DialogProvider>
    </ToastProvider>
  );
}
