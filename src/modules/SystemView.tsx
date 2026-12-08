import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { safeErrorMessage, supabaseClient } from '../lib/supabase';
import { KOPERASI_AUDIT_TABLES } from '../lib/constants';
import { UserRole } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

const AUDIT_TABLES = [
  'master_umkm',
  'master_pelayanan',
  'umkm_legalitas',
  'umkm_legalitas_dokumen',
  'umkm_akun_layanan',
  'master_mitra',
  'master_kemitraan',
  'kemitraan_umkm',
  'master_pelatihan',
  'peserta_pelatihan',
  'kehadiran_pelatihan',
  'kegiatan_umkm',
  'pengajuan_tarapti',
  'profil_pengguna',
  ...KOPERASI_AUDIT_TABLES,
];

interface AuditRow {
  id?: string | number;
  waktu: string;
  email: string | null;
  aksi: 'INSERT' | 'UPDATE' | 'DELETE' | string;
  tabel: string;
  kunci: string | null;
  perubahan: Record<string, { dari?: unknown; menjadi?: unknown } | unknown> | null;
}

interface StaffRow {
  user_id: string;
  email: string | null;
  nama_lengkap: string | null;
  peran: string | null;
  status_aktif: boolean;
  terakhir_masuk: string | null;
}

const AKSI_LABEL: Record<string, string> = {
  INSERT: 'Tambah',
  UPDATE: 'Ubah',
  DELETE: 'Hapus',
};

// ============================================================================
// 1. CATATAN PERUBAHAN (AUDIT LOG)
// ============================================================================
function CatatanPerubahanPanel() {
  const { showToast } = useToast();
  const [tabel, setTabel] = useState('');
  const [aksi, setAksi] = useState('');
  const [kata, setKata] = useState('');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [rows, setRows] = useState<AuditRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [detailRow, setDetailRow] = useState<AuditRow | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      let q = supabaseClient.from('catatan_perubahan').select('*', { count: 'exact' });
      if (tabel) q = q.eq('tabel', tabel);
      if (aksi) q = q.eq('aksi', aksi);
      const cleanedKata = kata.trim().replace(/[\\%_,()*]/g, ' ');
      if (cleanedKata) {
        q = q.or(`kunci.ilike.%${cleanedKata}%,email.ilike.%${cleanedKata}%`);
      }
      if (dari) q = q.gte('waktu', `${dari}T00:00:00+07:00`);
      if (sampai) q = q.lte('waktu', `${sampai}T23:59:59+07:00`);

      const { data, error, count } = await q
        .order('waktu', { ascending: false })
        .range((page - 1) * pageSize, page * pageSize - 1);

      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') {
          setErrorMsg('Tabel catatan belum ada. Jalankan SQL catatan_perubahan terlebih dahulu.');
          setRows([]);
          setTotalCount(0);
          return;
        }
        throw error;
      }
      setRows((data || []) as AuditRow[]);
      setTotalCount(count || 0);
    } catch (err) {
      const msg = safeErrorMessage(err);
      setErrorMsg(msg);
      showToast('error', 'Gagal Memuat Catatan Perubahan', msg);
    } finally {
      setLoading(false);
    }
  }, [tabel, aksi, kata, dari, sampai, page, showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catatan Perubahan"
        subtitle="Jejak audit penambahan, pembaruan, dan penghapusan seluruh data operasional TARAPTI."
        badge="Audit Log Admin"
        actions={
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </button>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tabel</label>
            <select
              value={tabel}
              onChange={(e) => {
                setTabel(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
            >
              <option value="">Semua Tabel</option>
              {AUDIT_TABLES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Aksi</label>
            <select
              value={aksi}
              onChange={(e) => {
                setAksi(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
            >
              <option value="">Semua Aksi</option>
              <option value="INSERT">Tambah (INSERT)</option>
              <option value="UPDATE">Ubah (UPDATE)</option>
              <option value="DELETE">Hapus (DELETE)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cari ID / Email</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={kata}
                onChange={(e) => {
                  setKata(e.target.value);
                  setPage(1);
                }}
                placeholder="ID atau email..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={dari}
              onChange={(e) => {
                setDari(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={sampai}
              onChange={(e) => {
                setSampai(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            {errorMsg ? (
              <span className="font-semibold text-rose-600">{errorMsg}</span>
            ) : loading ? (
              'Memuat catatan perubahan...'
            ) : totalCount > 0 ? (
              `${totalCount.toLocaleString('id-ID')} catatan ditemukan.`
            ) : (
              'Belum ada catatan yang sesuai.'
            )}
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-3">Waktu (WIB)</th>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Tabel</th>
                <th className="px-4 py-3">ID / Kunci</th>
                <th className="px-4 py-3">Ringkasan</th>
                <th className="px-4 py-3 text-right">Rincian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {rows.map((r, idx) => {
                const p = r.perubahan || {};
                const cols = Object.keys(p);
                const summary =
                  r.aksi === 'UPDATE'
                    ? `Kolom diubah: ${cols.slice(0, 3).join(', ')}${cols.length > 3 ? ` +${cols.length - 3}` : ''}`
                    : r.aksi === 'INSERT'
                      ? 'Data baru ditambahkan'
                      : 'Data dihapus';
                const badgeVal =
                  r.aksi === 'INSERT'
                    ? 'Aktif'
                    : r.aksi === 'UPDATE'
                      ? 'Proses Pengajuan'
                      : 'Dibatalkan';
                return (
                  <tr key={String(r.id || idx)} className="hover:bg-slate-50/70 transition">
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-700">
                      {new Date(r.waktu).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {r.email || '(sistem)'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={badgeVal}
                        labelOverride={AKSI_LABEL[r.aksi] || r.aksi}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#0F4C81]">{r.tabel}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{r.kunci || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{summary}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailRow(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F4C81] hover:bg-blue-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Rincian
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">
                    Tidak ada catatan perubahan yang ditampilkan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-600">
          <span>
            Halaman <b>{page}</b> dari <b>{totalPages}</b>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Detail Perubahan */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={
          detailRow
            ? `${AKSI_LABEL[detailRow.aksi] || detailRow.aksi} · ${detailRow.tabel} · ${detailRow.kunci || ''}`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-500 block">Waktu:</span>
                <span className="font-semibold text-slate-800">
                  {new Date(detailRow.waktu).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Aktor:</span>
                <span className="font-semibold text-slate-800">{detailRow.email || '(sistem)'}</span>
              </div>
            </div>

            {detailRow.aksi === 'UPDATE' && detailRow.perubahan ? (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {Object.entries(detailRow.perubahan).map(([col, val]) => {
                  const diff = (val && typeof val === 'object' ? val : {}) as {
                    dari?: unknown;
                    menjadi?: unknown;
                  };
                  return (
                    <div
                      key={col}
                      className="rounded-xl border border-slate-200 bg-white p-3 text-xs space-y-1.5"
                    >
                      <div className="font-bold text-[#0F4C81] font-mono">{col}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="rounded-lg bg-rose-50/80 border border-rose-200/60 p-2">
                          <span className="text-[10px] font-bold uppercase text-rose-700 block mb-0.5">
                            Dari
                          </span>
                          <code className="text-slate-800 break-all">
                            {JSON.stringify(diff.dari)}
                          </code>
                        </div>
                        <div className="rounded-lg bg-emerald-50/80 border border-emerald-200/60 p-2">
                          <span className="text-[10px] font-bold uppercase text-emerald-700 block mb-0.5">
                            Menjadi
                          </span>
                          <code className="text-slate-800 break-all">
                            {JSON.stringify(diff.menjadi)}
                          </code>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <pre className="max-h-96 overflow-auto rounded-xl bg-slate-900 text-slate-100 p-4 text-xs whitespace-pre-wrap break-words font-mono">
                {JSON.stringify(detailRow.perubahan || {}, null, 2).slice(0, 6000)}
              </pre>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ============================================================================
// 2. PANDUAN PENGGUNAAN
// ============================================================================
const PANDUAN_SECTIONS = [
  {
    id: 'peran',
    title: 'Memulai dan Peran Pengguna',
    icon: Shield,
    content: (
      <div className="space-y-2 text-sm text-slate-700">
        <p>
          Masuk memakai email dan kata sandi yang diberikan admin. Hak akses ditentukan oleh peran akun:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <b>Admin:</b> dapat menambah, mengubah, menghapus, melihat Catatan Perubahan, dan mengelola pengguna di Pengaturan Akun.
          </li>
          <li>
            <b>Petugas:</b> dapat melihat data UMKM, pelayanan, legalitas, dan koperasi, serta mencatat kegiatan miliknya sendiri.
          </li>
          <li>
            <b>Belum terdaftar:</b> dapat masuk tetapi tidak dapat melihat data. Hubungi admin.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'cari',
    title: 'Mencari Data, Command Palette (Ctrl+K), dan Halaman',
    icon: Search,
    content: (
      <div className="space-y-2 text-sm text-slate-700">
        <p>
          Setiap daftar menampilkan 10 baris per halaman secara baku. Gunakan kolom cari untuk mengetik, atau dropdown (Kecamatan, Status, dan lainnya) untuk menyaring. Ubah jumlah baris lewat &ldquo;Per halaman&rdquo;, lalu pindah halaman dengan tombol di bawah tabel.
        </p>
        <p>
          Tekan <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-mono">Ctrl</kbd> + <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-mono">K</kbd> (atau <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-mono">⌘K</kbd>) kapan saja untuk melompat cepat ke halaman atau modul mana pun.
        </p>
      </div>
    ),
  },
  {
    id: 'umkm',
    title: 'UMKM, Pelayanan, dan Legalitas',
    icon: BookOpen,
    content: (
      <ol className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700">
        <li>
          Daftarkan UMKM lewat <b>Profil UMKM → Tambah Profil UMKM</b>.
        </li>
        <li>
          Catat layanan lewat <b>Input Pelayanan UMKM</b>, lalu pilih UMKM-nya (ketik untuk mencari).
        </li>
        <li>
          Catat NIB, P-IRT, Halal, dan dokumen lain lewat <b>Legalitas UMKM</b>. Berkas dapat diunggah dan dibuka kembali pada modal pratinjau.
        </li>
        <li>
          Koreksi catatan pelayanan dengan tombol <b>Ubah</b> pada Data Pelayanan.
        </li>
      </ol>
    ),
  },
  {
    id: 'koperasi',
    title: 'Koperasi (13 Bagian & 12 Tab Detail)',
    icon: Users,
    content: (
      <ol className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700">
        <li>
          <b>Input Koperasi:</b> isi profil lengkap dalam 13 bagian. Hanya nama, jenis, dan status kelembagaan yang wajib.
        </li>
        <li>
          <b>Data Koperasi:</b> daftar, pencarian, ubah, dan hapus koperasi. Kolom Kelengkapan menunjukkan bagian data yang masih kosong.
        </li>
        <li>
          <b>Detail Koperasi:</b> tambah atau ubah pengurus, keuangan, rapat, pembinaan, dokumen, dan lainnya untuk satu koperasi.
        </li>
        <li>
          <b>Status koperasi</b> (AKTIF atau TIDAK AKTIF) adalah ringkasan. Status kelembagaan di tab Kelembagaan lebih rinci dan memperbarui ringkasan itu secara otomatis.
        </li>
      </ol>
    ),
  },
  {
    id: 'laporan',
    title: 'Laporan & Preset Excel',
    icon: History,
    content: (
      <p className="text-sm text-slate-700">
        Buka menu <b>Laporan</b> dan pilih satu jenis laporan. Atur filter dan pilih urutan kolom yang diinginkan, lalu klik <b>Unduh Excel</b>. Susunan kolom dapat disimpan sebagai preset di database agar bisa dipakai ulang oleh petugas maupun admin.
      </p>
    ),
  },
  {
    id: 'keamanan',
    title: 'Keamanan Akun & Audit Sistem',
    icon: ShieldAlert,
    content: (
      <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700">
        <li>Ubah kata sandi secara berkala di Pengaturan Akun (minimal 8 karakter).</li>
        <li>Jangan membagikan akun. Admin dapat membuatkan dan mendaftarkan akun untuk setiap petugas.</li>
        <li>Gunakan &ldquo;Keluar dari Semua Perangkat&rdquo; jika perangkat hilang atau dipinjam orang lain.</li>
        <li>Setiap penambahan, perubahan, dan penghapusan data tercatat otomatis di Catatan Perubahan.</li>
      </ul>
    ),
  },
];

function PanduanPanel() {
  const [openIds, setOpenIds] = useState<string[]>(['peran']);

  const toggle = (id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Panduan Penggunaan"
        subtitle="Ringkasan prosedur operasional pemakaian TARAPTI untuk petugas dan administrator UPTD PLUT KUMKM."
        badge="Dokumentasi"
      />

      <div className="space-y-3">
        {PANDUAN_SECTIONS.map((sec) => {
          const isOpen = openIds.includes(sec.id);
          const Icon = sec.icon;
          return (
            <div
              key={sec.id}
              className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden transition"
            >
              <button
                type="button"
                onClick={() => toggle(sec.id)}
                className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-slate-50/70 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-[#0F4C81]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="font-bold text-slate-900 text-sm sm:text-base">{sec.title}</span>
                </div>
                <ChevronDown
                  className={`h-5 w-5 text-slate-400 transition-transform ${
                    isOpen ? 'rotate-180 text-[#0F4C81]' : ''
                  }`}
                />
              </button>
              {isOpen && <div className="border-t border-slate-100 px-5 py-4 bg-slate-50/30">{sec.content}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 3. PENGATURAN AKUN & MANAJEMEN PETUGAS
// ============================================================================
function PengaturanPanel({
  userEmail,
  userId,
  lastSignIn,
  role,
}: {
  userEmail: string;
  userId: string;
  lastSignIn: string | null;
  role: UserRole;
}) {
  const { showToast } = useToast();
  const { confirmAction } = useDialog();

  // Ubah kata sandi
  const [passBaru, setPassBaru] = useState('');
  const [passUlang, setPassUlang] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  // Admin: daftar petugas
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffError, setStaffError] = useState('');

  // Admin: form tambah petugas
  const [newNama, setNewNama] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPeran, setNewPeran] = useState<'petugas' | 'admin'>('petugas');
  const [addingStaff, setAddingStaff] = useState(false);

  const loadStaff = useCallback(async () => {
    if (role !== 'admin') return;
    setLoadingStaff(true);
    setStaffError('');
    try {
      const { data, error } = await supabaseClient.rpc('daftar_petugas');
      if (error) {
        if (error.code === 'PGRST202') {
          setStaffError('Fungsi database belum ada. Jalankan SQL pengaturan_dan_koperasi terlebih dahulu.');
          return;
        }
        throw error;
      }
      setStaffList((data || []) as StaffRow[]);
    } catch (err) {
      setStaffError(safeErrorMessage(err));
    } finally {
      setLoadingStaff(false);
    }
  }, [role]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passBaru.length < 8) {
      showToast('warning', 'Kata Sandi Terlalu Pendek', 'Kata sandi minimal 8 karakter.');
      return;
    }
    if (passBaru !== passUlang) {
      showToast('warning', 'Tidak Cocok', 'Kata sandi baru dan pengulangannya tidak sama.');
      return;
    }
    setSavingPass(true);
    try {
      const { error } = await supabaseClient.auth.updateUser({ password: passBaru });
      if (error) throw error;
      setPassBaru('');
      setPassUlang('');
      showToast('success', 'Kata Sandi Diubah', 'Kata sandi akun Anda berhasil diperbarui.');
    } catch (err) {
      showToast('error', 'Gagal Mengubah Kata Sandi', safeErrorMessage(err));
    } finally {
      setSavingPass(false);
    }
  };

  const handleGlobalSignOut = async () => {
    const ok = await confirmAction({
      title: 'Keluar dari Semua Perangkat',
      message: 'Sesi aktif di seluruh perangkat termasuk perangkat ini akan diakhiri. Lanjutkan?',
      confirmLabel: 'Ya, Keluar Semua',
      danger: true,
    });
    if (!ok) return;
    await supabaseClient.auth.signOut({ scope: 'global' });
  };

  const handleChangeStaff = async (
    targetUserId: string,
    aktif: boolean | null,
    peran: string | null
  ) => {
    try {
      const { error } = await supabaseClient.rpc('ubah_petugas', {
        p_user: targetUserId,
        p_aktif: aktif,
        p_peran: peran,
      });
      if (error) throw error;
      showToast('success', 'Hak Akses Diperbarui', 'Perubahan akun pengguna tersimpan.');
      await loadStaff();
    } catch (err) {
      showToast('error', 'Gagal Mengubah Pengguna', safeErrorMessage(err));
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setAddingStaff(true);
    try {
      const { error } = await supabaseClient.rpc('tambah_petugas', {
        p_email: newEmail.trim(),
        p_peran: newPeran,
        p_nama: newNama.trim() || null,
      });
      if (error) {
        if (error.code === 'PGRST202') {
          throw new Error('Fungsi database belum ada. Jalankan SQL pengaturan_dan_koperasi terlebih dahulu.');
        }
        throw error;
      }
      setNewNama('');
      setNewEmail('');
      setNewPeran('petugas');
      showToast('success', 'Akun Didaftarkan', 'Email berhasil didaftarkan ke portal TARAPTI.');
      await loadStaff();
    } catch (err) {
      showToast('error', 'Gagal Mendaftarkan Akun', safeErrorMessage(err));
    } finally {
      setAddingStaff(false);
    }
  };

  const roleLabel =
    role === 'admin'
      ? 'Administrator Aktif'
      : role === 'petugas'
        ? 'Petugas Aktif'
        : role === 'tanpa'
          ? 'Belum Terdaftar'
          : 'Memeriksa...';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan Akun"
        subtitle="Identitas akun aktif, keamanan kata sandi, dan pengelolaan hak akses petugas."
        badge="Keamanan"
      />

      {/* Akun Saya */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-[#0F4C81]" />
            <h2 className="text-base font-bold text-slate-900">Akun Saya</h2>
          </div>
          <StatusBadge
            status={role === 'admin' || role === 'petugas' ? 'Aktif' : 'Belum Diverifikasi'}
            labelOverride={roleLabel}
          />
        </div>

        <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4 bg-slate-50/80 rounded-xl border border-slate-200 p-4">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</dt>
            <dd className="mt-1 font-bold text-slate-900 break-all">{userEmail || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Hak Akses</dt>
            <dd className="mt-1 font-bold text-[#0F4C81]">{roleLabel}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Masuk Terakhir</dt>
            <dd className="mt-1 font-semibold text-slate-700">
              {lastSignIn ? new Date(lastSignIn).toLocaleString('id-ID') : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">ID Akun</dt>
            <dd className="mt-1 font-mono text-xs text-slate-600 break-all">{userId || '—'}</dd>
          </div>
        </dl>

        <div>
          <button
            type="button"
            onClick={handleGlobalSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 transition"
          >
            <LogOut className="h-4 w-4" />
            Keluar dari Semua Perangkat
          </button>
        </div>
      </div>

      {/* Ubah Kata Sandi */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-[#0F766E]" />
          <h2 className="text-base font-bold text-slate-900">Ubah Kata Sandi</h2>
        </div>

        <form onSubmit={handlePasswordSubmit} className="grid gap-4 sm:grid-cols-2" autoComplete="off">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Kata Sandi Baru (min. 8 karakter)
            </label>
            <input
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={passBaru}
              onChange={(e) => setPassBaru(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Ulangi Kata Sandi
            </label>
            <input
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={passUlang}
              onChange={(e) => setPassUlang(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={savingPass}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3B66] disabled:opacity-50 transition"
            >
              {savingPass ? 'Menyimpan...' : 'Simpan Kata Sandi'}
            </button>
          </div>
        </form>
      </div>

      {/* Admin: Pengguna & Hak Akses */}
      {role === 'admin' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Pengguna dan Hak Akses</h2>
              <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
                Akun dibuat di Supabase (Authentication → Users → Create new user, centang Auto Confirm User). Setelah itu daftarkan emailnya di sini sebagai petugas atau admin.
              </p>
            </div>
            <button
              type="button"
              onClick={loadStaff}
              disabled={loadingStaff}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingStaff ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          </div>

          {staffError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 font-medium">
              {staffError}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3">Pengguna / Email</th>
                  <th className="px-4 py-3">Peran</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Masuk Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {staffList.map((p) => {
                  const isSelf = p.user_id === userId;
                  return (
                    <tr key={p.user_id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">
                        {p.nama_lengkap ? `${p.nama_lengkap} · ` : ''}
                        {p.email || p.user_id}
                        {isSelf && (
                          <span className="ml-2 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-bold text-[#0F4C81]">
                            Anda
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={p.peran || 'petugas'}
                          disabled={isSelf}
                          onChange={(e) => handleChangeStaff(p.user_id, null, e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
                        >
                          <option value="admin">admin</option>
                          <option value="petugas">petugas</option>
                          {p.peran && !['admin', 'petugas'].includes(p.peran) && (
                            <option value={p.peran}>{p.peran}</option>
                          )}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleChangeStaff(p.user_id, !p.status_aktif, null)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                            p.status_aktif
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                          }`}
                        >
                          {p.status_aktif ? 'Aktif · Nonaktifkan' : 'Nonaktif · Aktifkan'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {p.terakhir_masuk ? new Date(p.terakhir_masuk).toLocaleString('id-ID') : '—'}
                      </td>
                    </tr>
                  );
                })}
                {!loadingStaff && staffList.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-sm text-slate-500">
                      Belum ada daftar pengguna terdaftar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <form
            onSubmit={handleAddStaff}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end rounded-xl border border-slate-200 bg-slate-50/70 p-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nama Lengkap (opsional)
              </label>
              <input
                type="text"
                value={newNama}
                onChange={(e) => setNewNama(e.target.value)}
                placeholder="Nama petugas..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email Akun *</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="petugas@sukabumi.go.id"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Peran</label>
              <select
                value={newPeran}
                onChange={(e) => setNewPeran(e.target.value as 'petugas' | 'admin')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F766E] focus:outline-none"
              >
                <option value="petugas">Petugas</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <button
                type="submit"
                disabled={addingStaff}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5E58] disabled:opacity-50 transition"
              >
                <UserPlus className="h-4 w-4" />
                {addingStaff ? 'Mendaftarkan...' : 'Daftarkan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// KOMPONEN UTAMA SYSTEM VIEW
// ============================================================================
export function SystemView({
  mode,
  userEmail,
  userId,
  lastSignIn,
  role,
}: {
  mode: 'catatan-perubahan' | 'panduan' | 'pengaturan';
  userEmail: string;
  userId: string;
  lastSignIn: string | null;
  role: UserRole;
}) {
  if (mode === 'catatan-perubahan') {
    return <CatatanPerubahanPanel />;
  }
  if (mode === 'panduan') {
    return <PanduanPanel />;
  }
  return (
    <PengaturanPanel
      userEmail={userEmail}
      userId={userId}
      lastSignIn={lastSignIn}
      role={role}
    />
  );
}
