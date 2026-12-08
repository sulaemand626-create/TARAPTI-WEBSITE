import React, { useCallback, useEffect, useMemo, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  Award,
  Bookmark,
  Building2,
  CalendarDays,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Filter,
  GraduationCap,
  Handshake,
  ListOrdered,
  RefreshCw,
  Save,
  ShieldCheck,
  Square,
  Trash2,
} from 'lucide-react';
import { safeErrorMessage, supabaseClient, tpSemua } from '../lib/supabase';
import {
  blokKop,
  JENIS_KEGIATAN_OPTIONS,
  JENIS_LEGALITAS_OPTIONS,
  logoKopSukabumi,
  STATUS_LEGALITAS_OPTIONS,
  ViewId,
} from '../lib/constants';
import {
  applyKopSuratExcel,
  currentYearMonthWIB,
  downloadBlob,
  formatTanggalID,
  shiftDate,
  todayWIB,
} from '../lib/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

export type LaporanMode =
  | 'rekap'
  | 'pelayanan'
  | 'legalitas'
  | 'kegiatan'
  | 'pelatihan'
  | 'kemitraan'
  | 'koperasi';

interface PresetRow {
  id_preset: string;
  nama_preset: string;
  kolom_urut: unknown;
  created_by?: string | null;
}

interface ColOption {
  key: string;
  label: string;
  group?: string;
  locked?: boolean;
}

// ============================================================================
// DEFINISI KOLOM STANDAR SETIAP LAPORAN
// ============================================================================

const KOLOM_PELAYANAN: ColOption[] = [
  { key: 'tanggal', label: 'Tanggal Pelayanan' },
  { key: 'id_pelayanan', label: 'ID Pelayanan' },
  { key: 'id_umkm', label: 'ID UMKM' },
  { key: 'nama_pelaku', label: 'Nama Pelaku Usaha' },
  { key: 'nama_usaha', label: 'Nama Usaha' },
  { key: 'provinsi', label: 'Provinsi' },
  { key: 'kabupaten', label: 'Kabupaten/Kota' },
  { key: 'kecamatan', label: 'Kecamatan' },
  { key: 'desa', label: 'Desa/Kelurahan' },
  { key: 'nib', label: 'NIB' },
  { key: 'pirt', label: 'P-IRT' },
  { key: 'halal', label: 'Halal' },
  { key: 'pendampingan', label: 'Pendampingan' },
  { key: 'keterangan', label: 'Keterangan' },
];

const KELOMPOK_KOLOM_LEGALITAS: Record<string, string[]> = {
  Legalitas: [
    'id_legalitas',
    'created_at',
    'id_umkm',
    'jenis_legalitas',
    'nomor_dokumen',
    'nama_dokumen',
    'tanggal_pengajuan',
    'tanggal_terbit',
    'tanggal_berakhir',
    'instansi_penerbit',
    'status_legalitas',
    'url_dokumen',
    'keterangan',
    'updated_at',
  ],
  UMKM: [
    'nik',
    'rt_ktp',
    'rw_ktp',
    'id_umkm',
    'no_hp_wa',
    'provinsi',
    'rt_usaha',
    'rw_usaha',
    'kecamatan',
    'pemasaran',
    'alamat_ktp',
    'aset_usaha',
    'created_at',
    'keterangan',
    'nama_usaha',
    'updated_at',
    'marketplace',
    'modal_utang',
    'status_umkm',
    'sumber_data',
    'alamat_usaha',
    'bentuk_usaha',
    'jenis_produk',
    'media_sosial',
    'provinsi_ktp',
    'tempat_lahir',
    'tenaga_kerja',
    'email_pemilik',
    'jenis_kelamin',
    'kecamatan_ktp',
    'modal_sendiri',
    'omzet_bulanan',
    'omzet_tahunan',
    'status_binaan',
    'tanggal_lahir',
    'desa_kelurahan',
    'jenis_usaha_id',
    'kabupaten_kota',
    'kegiatan_usaha',
    'petugas_pendata',
    'sektor_usaha_id',
    'wilayah_operasi',
    'bahan_baku_utama',
    'instansi_perujuk',
    'metode_penjualan',
    'nama_merek_usaha',
    'kategori_usaha_id',
    'nama_pelaku_usaha',
    'tahun_mulai_usaha',
    'tanggal_pendataan',
    'desa_kelurahan_ktp',
    'jenis_lokasi_usaha',
    'kabupaten_kota_ktp',
    'petugas_pendamping',
    'jangkauan_pemasaran',
    'jenis_usaha_lainnya',
    'pelatihan_diharapkan',
    'tanggal_mulai_binaan',
    'keterangan_sumber_data',
    'tenaga_kerja_laki_laki',
    'tenaga_kerja_perempuan',
    'pelatihan_pernah_diikuti',
  ],
  Dokumen: [
    'nama_file',
    'path_file',
    'tipe_file',
    'created_at',
    'id_dokumen',
    'ukuran_file',
    'id_legalitas',
  ],
  Akun: [
    'id_akun',
    'id_umkm',
    'nama_layanan',
    'username',
    'email_terdaftar',
    'no_hp_terdaftar',
    'status_akun',
    'tanggal_pembuatan',
    'petugas_pendamping',
    'keterangan',
    'created_at',
  ],
};

function labelKolomExcel(nama: string): string {
  return nama.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const KOLOM_LEGALITAS: ColOption[] = Object.entries(KELOMPOK_KOLOM_LEGALITAS).flatMap(
  ([kelompok, fields]) =>
    fields.map((f) => {
      const key = `${kelompok} - ${f}`;
      return { key, label: labelKolomExcel(key), group: kelompok };
    })
);

const KOLOM_KEGIATAN: ColOption[] = [
  { key: 'detail.kode_kegiatan', label: 'Kode Kegiatan', group: 'Daftar Kegiatan' },
  { key: 'detail.nama_kegiatan', label: 'Nama Kegiatan', group: 'Daftar Kegiatan' },
  { key: 'detail.tanggal_kegiatan', label: 'Tanggal', group: 'Daftar Kegiatan' },
  { key: 'detail.jenis_kegiatan', label: 'Jenis', group: 'Daftar Kegiatan' },
  { key: 'detail.status_kegiatan', label: 'Status', group: 'Daftar Kegiatan' },
  { key: 'detail.lokasi', label: 'Lokasi', group: 'Daftar Kegiatan' },
  { key: 'detail.penyelenggara', label: 'Penyelenggara', group: 'Daftar Kegiatan' },
  { key: 'detail.jumlah_umkm', label: 'Jumlah UMKM', group: 'Daftar Kegiatan' },
  { key: 'detail.total_penjualan', label: 'Penjualan (Rp)', group: 'Daftar Kegiatan' },
  { key: 'detail.ringkasan', label: 'Ringkasan Hasil', group: 'Daftar Kegiatan' },
  { key: 'detail.calon_mitra', label: 'Calon Mitra', group: 'Daftar Kegiatan' },
  { key: 'detail.tindak_lanjut', label: 'Tindak Lanjut', group: 'Daftar Kegiatan' },
  { key: 'peserta.kode_kegiatan', label: 'Kode Kegiatan — UMKM Terlibat', group: 'UMKM Terlibat' },
  { key: 'peserta.nama_kegiatan', label: 'Nama Kegiatan — UMKM Terlibat', group: 'UMKM Terlibat' },
  { key: 'peserta.tanggal_kegiatan', label: 'Tanggal — UMKM Terlibat', group: 'UMKM Terlibat' },
  { key: 'peserta.id_umkm', label: 'ID UMKM', group: 'UMKM Terlibat' },
  { key: 'peserta.nama_pelaku_usaha', label: 'Nama Pelaku Usaha', group: 'UMKM Terlibat' },
  { key: 'peserta.nama_usaha', label: 'Nama Usaha', group: 'UMKM Terlibat' },
  { key: 'peserta.produk', label: 'Produk', group: 'UMKM Terlibat' },
];

const KOLOM_PELATIHAN: Record<'peserta' | 'kehadiran' | 'rekap', ColOption[]> = {
  peserta: [
    { key: 'nama', label: 'Nama' },
    { key: 'usaha_instansi', label: 'Usaha atau Instansi' },
    { key: 'jenis_peserta', label: 'Jenis Peserta' },
    { key: 'status_pendaftaran', label: 'Status Pendaftaran' },
    { key: 'id_umkm', label: 'ID UMKM' },
  ],
  kehadiran: [
    { key: 'no', label: 'No.' },
    { key: 'tanggal', label: 'Tanggal' },
    { key: 'sesi', label: 'Sesi' },
    { key: 'nama', label: 'Nama' },
    { key: 'status_pendaftaran', label: 'Status Pendaftaran Saat Ini' },
    { key: 'kehadiran', label: 'Kehadiran' },
    { key: 'jam_masuk', label: 'Jam Masuk' },
    { key: 'keterangan', label: 'Keterangan' },
    { key: 'tanda_tangan', label: 'Tanda Tangan Peserta', locked: true },
  ],
  rekap: [
    { key: 'tanggal', label: 'Tanggal' },
    { key: 'sesi', label: 'Sesi' },
    { key: 'hadir', label: 'Hadir' },
    { key: 'izin', label: 'Izin' },
    { key: 'sakit', label: 'Sakit' },
    { key: 'alpa', label: 'Alpa' },
    { key: 'catatan_absensi', label: 'Catatan Absensi' },
    { key: 'jumlah_bukti', label: 'Jumlah File Bukti' },
    { key: 'status_bukti', label: 'Status Bukti' },
  ],
};

const KOLOM_KEMITRAAN: ColOption[] = [
  { key: 'no', label: 'No.' },
  { key: 'nama_kerja_sama', label: 'Nama Kerja Sama' },
  { key: 'mitra', label: 'Mitra' },
  { key: 'bidang', label: 'Bidang' },
  { key: 'tanggal_mulai', label: 'Tanggal Mulai' },
  { key: 'tanggal_berakhir', label: 'Tanggal Berakhir' },
  { key: 'status', label: 'Status' },
  { key: 'jumlah_umkm', label: 'Jumlah UMKM' },
];

const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function isTruthyYa(v: unknown): boolean {
  return ['ya', 'yes', 'true', '1'].includes(String(v ?? '').trim().toLowerCase());
}

function amanUntukExcel(nilai: unknown): string | number | boolean {
  if (nilai == null) return '';
  if (Array.isArray(nilai)) return nilai.join(' | ');
  if (typeof nilai === 'object') return JSON.stringify(nilai);
  return nilai as string | number | boolean;
}

function kolomRahasia(nama: string): boolean {
  return /password|passwd|kata.?sandi|secret|token/i.test(nama);
}

// ============================================================================
// KOMPONEN PRESET BAR REUSABLE
// ============================================================================
function PresetManagerBar({
  presets,
  selectedPresetId,
  onSelectPresetId,
  presetName,
  onPresetNameChange,
  onApply,
  onSave,
  onDelete,
  loading,
}: {
  presets: PresetRow[];
  selectedPresetId: string;
  onSelectPresetId: (id: string) => void;
  presetName: string;
  onPresetNameChange: (name: string) => void;
  onApply: () => void;
  onSave: () => void;
  onDelete: () => void;
  loading?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
        <Bookmark className="h-3.5 w-3.5 text-[#0F766E]" />
        <span>Preset Susunan Kolom</span>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedPresetId}
            onChange={(e) => onSelectPresetId(e.target.value)}
            className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Pilih preset tersimpan...</option>
            {presets.map((p) => (
              <option key={p.id_preset} value={p.id_preset}>
                {p.nama_preset}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onApply}
            disabled={!selectedPresetId || loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Terapkan
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={!selectedPresetId || loading}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            title="Hapus preset terpilih"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={presetName}
            onChange={(e) => onPresetNameChange(e.target.value)}
            placeholder="Nama preset baru / perbarui..."
            className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0F766E] focus:outline-none"
          />
          <button
            type="button"
            onClick={onSave}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0B5E58] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            Simpan Preset
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// KOMPONEN COLUMN CHOOSER + PREVIEW URUTAN
// ============================================================================
function ColumnSelectorCard({
  options,
  selectedKeys,
  onToggleKey,
  onSelectAll,
  onClearAll,
  searchable = false,
}: {
  options: ColOption[];
  selectedKeys: string[];
  onToggleKey: (key: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  searchable?: boolean;
}) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.key.toLowerCase().includes(q) ||
        (o.group && o.group.toLowerCase().includes(q))
    );
  }, [options, search]);

  const groups = useMemo(() => {
    const map = new Map<string, ColOption[]>();
    filtered.forEach((o) => {
      const g = o.group || '';
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(o);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const optionMap = useMemo(() => new Map(options.map((o) => [o.key, o])), [options]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSelectAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <CheckSquare className="h-3.5 w-3.5 text-[#0F766E]" />
            Pilih Semua ({options.length})
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Square className="h-3.5 w-3.5" />
            Kosongkan
          </button>
        </div>

        {searchable && (
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kolom..."
            className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        )}
      </div>

      <div className="space-y-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3">
        {groups.map(([groupName, cols]) => (
          <div key={groupName || '_default'} className="space-y-2">
            {groupName && (
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F4C81] border-b border-slate-100 pb-1">
                {groupName} ({cols.filter((c) => selectedKeys.includes(c.key)).length}/{cols.length})
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {cols.map((col) => {
                const checked = selectedKeys.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className={`flex items-start gap-2 rounded-lg border p-2 text-xs transition cursor-pointer ${
                      checked
                        ? 'border-[#0F766E]/40 bg-teal-50/50 text-slate-900 font-medium'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={col.locked}
                      onChange={() => onToggleKey(col.key)}
                      className="mt-0.5 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                    />
                    <span className="leading-snug">
                      {col.label}
                      {col.locked && (
                        <span className="ml-1 text-[10px] font-bold text-[#0F766E]">(Wajib akhir)</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-4 text-center text-sm text-slate-500">Tidak ada kolom yang cocok.</p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-2">
          <ListOrdered className="h-3.5 w-3.5 text-[#0F4C81]" />
          <span>Pratinjau Urutan Header Excel ({selectedKeys.length} kolom)</span>
        </div>
        {selectedKeys.length === 0 ? (
          <p className="text-xs text-slate-500">Belum ada kolom yang dipilih.</p>
        ) : (
          <ol className="flex flex-wrap gap-1.5">
            {selectedKeys.map((k, idx) => (
              <li
                key={k}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
              >
                <span className="font-bold text-[#0F4C81]">{idx + 1}.</span>
                <span>{optionMap.get(k)?.label || k}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// SUB-MODUL 1: REKAP BULANAN GABUNGAN
// ============================================================================
function RekapBulananPanel({ onNavigate }: { onNavigate: (v: ViewId) => void }) {
  const { showToast } = useToast();
  const [periode, setPeriode] = useState(() => {
    const { year, month } = currentYearMonthWIB();
    return `${year}-${String(month).padStart(2, '0')}`;
  });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    labelBulan: string;
    pelatihan: number;
    kegiatan: number;
    kemitraan: number;
  } | null>(null);

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(periode)) {
      showToast('warning', 'Periode Tidak Valid', 'Pilih bulan dalam format YYYY-MM.');
      return;
    }
    setLoading(true);
    try {
      const awal = new Date(`${periode}-01T00:00:00Z`);
      const akhir = new Date(awal);
      akhir.setUTCMonth(akhir.getUTCMonth() + 1);
      const tglAwal = `${periode}-01`;
      const tglAkhir = akhir.toISOString().split('T')[0];

      const res = await Promise.all([
        supabaseClient
          .from('master_pelatihan')
          .select('id_pelatihan', { count: 'exact', head: true })
          .gte('tanggal_mulai', tglAwal)
          .lt('tanggal_mulai', tglAkhir),
        supabaseClient
          .from('kegiatan_umkm')
          .select('id_kegiatan', { count: 'exact', head: true })
          .gte('tanggal_kegiatan', tglAwal)
          .lt('tanggal_kegiatan', tglAkhir),
        supabaseClient
          .from('master_kemitraan')
          .select('id_kemitraan', { count: 'exact', head: true })
          .gte('tanggal_mulai', tglAwal)
          .lt('tanggal_mulai', tglAkhir),
      ]);

      const err = res.find((r) => r.error || r.count == null);
      if (err) throw err.error || new Error('Jumlah data tidak tersedia.');

      const labelBulan = new Intl.DateTimeFormat('id-ID', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(awal);

      setResult({
        labelBulan,
        pelatihan: res[0].count || 0,
        kegiatan: res[1].count || 0,
        kemitraan: res[2].count || 0,
      });
    } catch (err) {
      showToast('error', 'Gagal Memuat Rekap', safeErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Rekap Bulanan Gabungan</h2>
            <p className="text-sm text-slate-500">
              Pelatihan & kemitraan dihitung berdasarkan tanggal mulai. Kegiatan berdasarkan tanggal kegiatan.
            </p>
          </div>
        </div>

        <form onSubmit={handleFetch} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
              Bulan Laporan
            </label>
            <input
              type="month"
              required
              value={periode}
              onChange={(e) => {
                setPeriode(e.target.value);
                setResult(null);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E58] disabled:opacity-50 transition"
          >
            {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
            {loading ? 'Memuat...' : 'Tampilkan Rekap'}
          </button>
        </form>

        {result && (
          <div className="pt-2 space-y-4">
            <div className="text-sm font-semibold text-[#0F4C81]">
              Rekap Periode: {result.labelBulan}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50/80 to-white p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Program Pelatihan
                  </span>
                  <GraduationCap className="h-5 w-5 text-teal-700" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900">
                  <AnimatedNumber value={result.pelatihan} />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('laporan-pelatihan')}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  Buka Laporan Pelatihan →
                </button>
              </div>

              <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/80 to-white p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
                    Kegiatan UMKM
                  </span>
                  <Award className="h-5 w-5 text-[#0F4C81]" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900">
                  <AnimatedNumber value={result.kegiatan} />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('laporan-kegiatan')}
                  className="text-xs font-semibold text-[#0F4C81] hover:underline"
                >
                  Buka Laporan Kegiatan →
                </button>
              </div>

              <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50/80 to-white p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    Kerja Sama Kemitraan
                  </span>
                  <Handshake className="h-5 w-5 text-amber-700" />
                </div>
                <div className="text-3xl font-extrabold text-slate-900">
                  <AnimatedNumber value={result.kemitraan} />
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('laporan-kemitraan')}
                  className="text-xs font-semibold text-amber-700 hover:underline"
                >
                  Buka Laporan Kemitraan →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pintasan ke 6 Laporan Excel */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(
          [
            ['laporan-pelayanan', 'Laporan Pelayanan UMKM', 'Ekspor catatan pelayanan per periode & jenis layanan.', FileSpreadsheet],
            ['laporan-legalitas', 'Laporan Legalitas UMKM', 'Gabungkan legalitas, profil UMKM, dokumen, dan akun.', ShieldCheck],
            ['laporan-kegiatan', 'Laporan Kegiatan UMKM', '3 lembar kerja: Ringkasan, Kegiatan, dan UMKM Terlibat.', Award],
            ['laporan-pelatihan', 'Laporan Pelatihan', 'Peserta, Detail Kehadiran ber-Kop Surat, dan Rekap Sesi.', GraduationCap],
            ['laporan-kemitraan', 'Laporan Kemitraan', 'Rekap kerja sama ber-Kop Surat dan masa berlaku.', Handshake],
            ['laporan-koperasi', 'Laporan Koperasi', 'Rekap koperasi ber-Kop Surat dengan anggota & keuangan terbaru.', Building2],
          ] as [ViewId, string, string, React.ComponentType<{ className?: string }>][]
        ).map(([target, title, desc, Icon]) => (
          <button
            key={target}
            type="button"
            onClick={() => onNavigate(target)}
            className="group text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-[#0F4C81] hover:shadow-md transition"
          >
            <div className="flex items-center gap-3 mb-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-[#0F4C81] group-hover:bg-[#0F4C81] group-hover:text-white transition">
                <Icon className="h-4 w-4" />
              </div>
              <span className="font-bold text-sm text-slate-900 group-hover:text-[#0F4C81]">{title}</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">{desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// HOOK HELPER UNTUK PRESET MODUL
// ============================================================================
function useModulePresets(modul: string) {
  const { showToast } = useToast();
  const { confirmAction } = useDialog();
  const [presets, setPresets] = useState<PresetRow[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [presetName, setPresetName] = useState('');
  const [presetLoading, setPresetLoading] = useState(false);

  const loadPresets = useCallback(async () => {
    try {
      const { data, error } = await supabaseClient
        .from('tarapti_laporan_preset')
        .select('id_preset, nama_preset, kolom_urut, created_by')
        .eq('modul', modul)
        .order('nama_preset', { ascending: true });
      if (error) throw error;
      setPresets((data || []) as PresetRow[]);
    } catch (err) {
      showToast('error', `Gagal Memuat Preset (${modul})`, safeErrorMessage(err));
    }
  }, [modul, showToast]);

  useEffect(() => {
    loadPresets();
  }, [loadPresets]);

  const savePreset = async (kolomUrut: unknown) => {
    const nama = presetName.trim();
    if (!nama) {
      showToast('warning', 'Nama Preset Kosong', 'Isi nama preset terlebih dahulu.');
      return;
    }
    setPresetLoading(true);
    try {
      const existing = presets.find((p) => p.nama_preset.toLowerCase() === nama.toLowerCase());
      const payload = {
        nama_preset: nama,
        kolom_urut: kolomUrut,
        updated_at: new Date().toISOString(),
      };
      if (existing) {
        const { error } = await supabaseClient
          .from('tarapti_laporan_preset')
          .update(payload)
          .eq('id_preset', existing.id_preset);
        if (error) throw error;
        showToast('success', 'Preset Diperbarui', `Preset "${nama}" berhasil diperbarui.`);
      } else {
        const { error } = await supabaseClient
          .from('tarapti_laporan_preset')
          .insert({ ...payload, modul });
        if (error) throw error;
        showToast('success', 'Preset Disimpan', `Preset "${nama}" berhasil disimpan.`);
      }
      await loadPresets();
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Preset', safeErrorMessage(err));
    } finally {
      setPresetLoading(false);
    }
  };

  const deletePreset = async () => {
    const target = presets.find((p) => p.id_preset === selectedPresetId);
    if (!target) return;
    const ok = await confirmAction({
      title: 'Hapus Preset Laporan',
      message: `Hapus preset "${target.nama_preset}" secara permanen?`,
      confirmLabel: 'Hapus Preset',
      danger: true,
    });
    if (!ok) return;
    setPresetLoading(true);
    try {
      const { error } = await supabaseClient
        .from('tarapti_laporan_preset')
        .delete()
        .eq('id_preset', target.id_preset);
      if (error) throw error;
      setSelectedPresetId('');
      showToast('success', 'Preset Dihapus', `Preset "${target.nama_preset}" telah dihapus.`);
      await loadPresets();
    } catch (err) {
      showToast('error', 'Gagal Menghapus Preset', safeErrorMessage(err));
    } finally {
      setPresetLoading(false);
    }
  };

  return {
    presets,
    selectedPresetId,
    setSelectedPresetId,
    presetName,
    setPresetName,
    presetLoading,
    savePreset,
    deletePreset,
  };
}

// ============================================================================
// SUB-MODUL 2: LAPORAN PELAYANAN UMKM
// ============================================================================
function LaporanPelayananPanel() {
  const { showToast } = useToast();
  const today = useMemo(() => todayWIB(), []);
  const [dari, setDari] = useState(`${today.slice(0, 4)}-01-01`);
  const [sampai, setSampai] = useState(today);
  const [jenis, setJenis] = useState('');
  const [selectedCols, setSelectedCols] = useState<string[]>(() =>
    KOLOM_PELAYANAN.map((c) => c.key)
  );
  const [exporting, setExporting] = useState(false);

  const preset = useModulePresets('pelayanan');

  const toggleCol = (key: string) => {
    setSelectedCols((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleApplyPreset = () => {
    const p = preset.presets.find((x) => x.id_preset === preset.selectedPresetId);
    if (!p) return;
    const valid = new Set(KOLOM_PELAYANAN.map((c) => c.key));
    const arr = Array.isArray(p.kolom_urut) ? p.kolom_urut.filter((k) => valid.has(k)) : [];
    setSelectedCols(arr);
    showToast('info', 'Preset Diterapkan', `Memuat ${arr.length} kolom dari "${p.nama_preset}".`);
  };

  const handleSavePreset = () => {
    if (selectedCols.length === 0) {
      showToast('warning', 'Kolom Kosong', 'Pilih minimal satu kolom untuk disimpan.');
      return;
    }
    preset.savePreset(selectedCols);
  };

  const handleDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dari > sampai) {
      showToast('warning', 'Rentang Tanggal Salah', 'Tanggal Mulai tidak boleh melewati Tanggal Sampai.');
      return;
    }
    if (selectedCols.length === 0) {
      showToast('warning', 'Pilih Kolom', 'Centang minimal satu kolom untuk diunduh.');
      return;
    }

    setExporting(true);
    try {
      const semuaData: Record<string, unknown>[] = [];
      const size = 500;
      for (let start = 0; ; start += size) {
        const { data, error } = await supabaseClient
          .from('master_pelayanan')
          .select(
            'id_pelayanan,id_umkm,tanggal_pelayanan,nama_pelaku_usaha,nama_usaha,provinsi,kabupaten_kota,kecamatan,desa_kelurahan,nib,p_irt,halal,pendampingan,keterangan'
          )
          .gte('tanggal_pelayanan', dari)
          .lte('tanggal_pelayanan', sampai)
          .order('tanggal_pelayanan', { ascending: true })
          .order('id_pelayanan', { ascending: true })
          .range(start, start + size - 1);
        if (error) throw error;
        const rows = (data || []) as Record<string, unknown>[];
        const filtered = jenis ? rows.filter((r) => isTruthyYa(r[jenis])) : rows;
        semuaData.push(...filtered);
        if (rows.length < size) break;
      }

      if (semuaData.length === 0) {
        showToast('info', 'Data Kosong', 'Tidak ada data pelayanan pada filter tersebut.');
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Pelayanan UMKM');
      sheet.columns = selectedCols.map((key) => {
        const col = KOLOM_PELAYANAN.find((c) => c.key === key);
        return { header: col ? col.label : key, key, width: 24 };
      });

      semuaData.forEach((item) => {
        const valMap: Record<string, unknown> = {
          tanggal: item.tanggal_pelayanan || '',
          id_pelayanan: item.id_pelayanan || '',
          id_umkm: item.id_umkm || '',
          nama_pelaku: item.nama_pelaku_usaha || '',
          nama_usaha: item.nama_usaha || '',
          provinsi: item.provinsi || '',
          kabupaten: item.kabupaten_kota || '',
          kecamatan: item.kecamatan || '',
          desa: item.desa_kelurahan || '',
          nib: isTruthyYa(item.nib) ? 'Ya' : '',
          pirt: isTruthyYa(item.p_irt) ? 'Ya' : '',
          halal: isTruthyYa(item.halal) ? 'Ya' : '',
          pendampingan: isTruthyYa(item.pendampingan) ? 'Ya' : '',
          keterangan: item.keterangan || '',
        };
        const rowObj: Record<string, unknown> = {};
        selectedCols.forEach((k) => {
          rowObj[k] = valMap[k] ?? '';
        });
        sheet.addRow(rowObj);
      });

      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: selectedCols.length },
      };

      const buffer = await workbook.xlsx.writeBuffer();
      const filename = `TARAPTI_Laporan_Pelayanan_${dari}_${sampai}${jenis ? '_' + jenis : ''}.xlsx`;
      downloadBlob(new Blob([buffer], { type: EXCEL_MIME }), filename);
      showToast(
        'success',
        'Laporan Berhasil Diunduh',
        `${semuaData.length.toLocaleString('id-ID')} catatan pelayanan diekspor ke Excel.`
      );
    } catch (err) {
      showToast('error', 'Gagal Membuat Laporan', safeErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Laporan Pelayanan UMKM</h2>
        <p className="text-sm text-slate-500">
          Unduh catatan pelayanan berdasarkan rentang tanggal, jenis layanan, dan susunan kolom kustom.
        </p>
      </div>

      <form onSubmit={handleDownload} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Tanggal Mulai
          </label>
          <input
            type="date"
            required
            value={dari}
            onChange={(e) => setDari(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Tanggal Sampai
          </label>
          <input
            type="date"
            required
            value={sampai}
            onChange={(e) => setSampai(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Jenis Layanan
          </label>
          <select
            value={jenis}
            onChange={(e) => setJenis(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Jenis Layanan</option>
            <option value="nib">NIB</option>
            <option value="p_irt">P-IRT</option>
            <option value="halal">Halal</option>
            <option value="pendampingan">Pendampingan</option>
          </select>
        </div>
        <div>
          <button
            type="submit"
            disabled={exporting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B3B66] disabled:opacity-50 transition"
          >
            {exporting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? 'Menyiapkan Excel...' : 'Unduh Excel'}
          </button>
        </div>
      </form>

      <PresetManagerBar
        presets={preset.presets}
        selectedPresetId={preset.selectedPresetId}
        onSelectPresetId={preset.setSelectedPresetId}
        presetName={preset.presetName}
        onPresetNameChange={preset.setPresetName}
        onApply={handleApplyPreset}
        onSave={handleSavePreset}
        onDelete={preset.deletePreset}
        loading={preset.presetLoading}
      />

      <ColumnSelectorCard
        options={KOLOM_PELAYANAN}
        selectedKeys={selectedCols}
        onToggleKey={toggleCol}
        onSelectAll={() => setSelectedCols(KOLOM_PELAYANAN.map((c) => c.key))}
        onClearAll={() => setSelectedCols([])}
      />
    </div>
  );
}

// ============================================================================
// SUB-MODUL 3: LAPORAN LEGALITAS UMKM
// ============================================================================
function LaporanLegalitasPanel() {
  const { showToast } = useToast();
  const [jenis, setJenis] = useState('');
  const [status, setStatus] = useState('');
  const [selectedCols, setSelectedCols] = useState<string[]>(() =>
    KOLOM_LEGALITAS.map((c) => c.key)
  );
  const [exporting, setExporting] = useState(false);

  const preset = useModulePresets('legalitas');

  const toggleCol = (key: string) => {
    setSelectedCols((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleApplyPreset = () => {
    const p = preset.presets.find((x) => x.id_preset === preset.selectedPresetId);
    if (!p) return;
    const valid = new Set(KOLOM_LEGALITAS.map((c) => c.key));
    const arr = Array.isArray(p.kolom_urut) ? p.kolom_urut.filter((k) => valid.has(k)) : [];
    setSelectedCols(arr);
    showToast('info', 'Preset Diterapkan', `Memuat ${arr.length} kolom dari "${p.nama_preset}".`);
  };

  const handleSavePreset = () => {
    if (selectedCols.length === 0) {
      showToast('warning', 'Kolom Kosong', 'Pilih minimal satu kolom untuk disimpan.');
      return;
    }
    preset.savePreset(selectedCols);
  };

  const handleDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCols.length === 0) {
      showToast('warning', 'Pilih Kolom', 'Centang minimal satu header untuk diunduh.');
      return;
    }

    setExporting(true);
    try {
      const semuaData: Record<string, unknown>[] = [];
      const size = 500;
      for (let start = 0; ; start += size) {
        const { data, error } = await supabaseClient
          .from('umkm_legalitas')
          .select('*, umkm_legalitas_dokumen (*), master_umkm (*)')
          .order('created_at', { ascending: true })
          .order('id_legalitas', { ascending: true })
          .range(start, start + size - 1);
        if (error) throw error;
        const rows = (data || []) as Record<string, unknown>[];
        semuaData.push(...rows);
        if (rows.length < size) break;
      }

      const umkmIds = Array.from(
        new Set(semuaData.map((r) => String(r.id_umkm || '')).filter(Boolean))
      );

      const semuaAkun: Record<string, unknown>[] = [];
      if (umkmIds.length > 0) {
        for (let i = 0; i < umkmIds.length; i += 200) {
          const chunk = umkmIds.slice(i, i + 200);
          for (let start = 0; ; start += size) {
            const { data: akunRows, error: errAkun } = await supabaseClient
              .from('umkm_akun_layanan')
              .select(
                'id_akun,id_umkm,nama_layanan,username,email_terdaftar,no_hp_terdaftar,status_akun,tanggal_pembuatan,petugas_pendamping,keterangan,created_at'
              )
              .in('id_umkm', chunk)
              .order('created_at', { ascending: true })
              .range(start, start + size - 1);
            if (errAkun) throw errAkun;
            const list = (akunRows || []) as Record<string, unknown>[];
            semuaAkun.push(...list);
            if (list.length < size) break;
          }
        }
      }

      const akunPerUmkm = new Map<string, Record<string, unknown>[]>();
      semuaAkun.forEach((a) => {
        const id = String(a.id_umkm || '');
        if (!akunPerUmkm.has(id)) akunPerUmkm.set(id, []);
        akunPerUmkm.get(id)!.push(a);
      });

      const jFilter = jenis.trim().toLowerCase();
      const sFilter = status.trim().toLowerCase();
      const filtered = semuaData.filter((item) => {
        const okJ = !jFilter || String(item.jenis_legalitas || '').trim().toLowerCase() === jFilter;
        const okS = !sFilter || String(item.status_legalitas || '').trim().toLowerCase() === sFilter;
        return okJ && okS;
      });

      if (filtered.length === 0) {
        showToast('info', 'Data Kosong', 'Tidak ada data legalitas untuk filter tersebut.');
        return;
      }

      const rowsExcel = filtered.map((item) => {
        const baris: Record<string, unknown> = {};
        Object.entries(item).forEach(([k, v]) => {
          if (
            k === 'master_umkm' ||
            k === 'umkm_legalitas_dokumen' ||
            k === 'akun_layanan' ||
            kolomRahasia(k)
          )
            return;
          baris[`Legalitas - ${k}`] = amanUntukExcel(v);
        });

        const profil = Array.isArray(item.master_umkm)
          ? (item.master_umkm[0] as Record<string, unknown>)
          : (item.master_umkm as Record<string, unknown> | null);

        Object.entries(profil || {}).forEach(([k, v]) => {
          if (kolomRahasia(k)) return;
          baris[`UMKM - ${k}`] = amanUntukExcel(v);
        });

        const dok = Array.isArray(item.umkm_legalitas_dokumen)
          ? (item.umkm_legalitas_dokumen as Record<string, unknown>[])
          : [];
        const dokCols = new Set<string>();
        dok.forEach((d) =>
          Object.keys(d || {}).forEach((k) => {
            if (!kolomRahasia(k)) dokCols.add(k);
          })
        );
        dokCols.forEach((col) => {
          baris[`Dokumen - ${col}`] = dok
            .map((d) => d?.[col])
            .filter((v) => v != null && v !== '')
            .map(amanUntukExcel)
            .join(' | ');
        });

        const akuns = akunPerUmkm.get(String(item.id_umkm || '')) || [];
        const akunCols = new Set<string>();
        akuns.forEach((a) =>
          Object.keys(a || {}).forEach((k) => {
            if (!kolomRahasia(k)) akunCols.add(k);
          })
        );
        akunCols.forEach((col) => {
          baris[`Akun - ${col}`] = akuns
            .map((a) => {
              const v = a?.[col];
              if (v == null || v === '') return '';
              return `${String(a.nama_layanan || 'Akun')}: ${amanUntukExcel(v)}`;
            })
            .filter(Boolean)
            .join(' | ');
        });

        return baris;
      });

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Legalitas UMKM');
      sheet.columns = selectedCols.map((key) => {
        const col = KOLOM_LEGALITAS.find((c) => c.key === key);
        return { header: col ? col.label : labelKolomExcel(key), key, width: 24 };
      });

      rowsExcel.forEach((baris) => {
        const obj: Record<string, unknown> = {};
        selectedCols.forEach((k) => {
          obj[k] = baris[k] ?? '';
        });
        sheet.addRow(obj);
      });

      sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: selectedCols.length },
      };

      const buffer = await workbook.xlsx.writeBuffer();
      const jName = (jenis || 'semua-jenis').replace(/[^a-z0-9-]+/gi, '_');
      const sName = (status || 'semua-status').replace(/[^a-z0-9-]+/gi, '_');
      downloadBlob(
        new Blob([buffer], { type: EXCEL_MIME }),
        `TARAPTI_Laporan_Legalitas_${jName}_${sName}.xlsx`
      );
      showToast(
        'success',
        'Laporan Berhasil Diunduh',
        `${filtered.length.toLocaleString('id-ID')} catatan legalitas diekspor.`
      );
    } catch (err) {
      showToast('error', 'Laporan Gagal Dibuat', safeErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Laporan Legalitas UMKM</h2>
        <p className="text-sm text-slate-500">
          Ekspor data legalitas lengkap beserta profil UMKM, lampiran dokumen, dan akun layanan terdaftar (tanpa kata sandi).
        </p>
      </div>

      <form onSubmit={handleDownload} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Jenis Legalitas
          </label>
          <select
            value={jenis}
            onChange={(e) => setJenis(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Jenis Legalitas</option>
            {JENIS_LEGALITAS_OPTIONS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Status Legalitas
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Status Legalitas</option>
            {STATUS_LEGALITAS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <button
            type="submit"
            disabled={exporting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B3B66] disabled:opacity-50 transition"
          >
            {exporting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? 'Menyiapkan Excel...' : 'Unduh Excel'}
          </button>
        </div>
      </form>

      <PresetManagerBar
        presets={preset.presets}
        selectedPresetId={preset.selectedPresetId}
        onSelectPresetId={preset.setSelectedPresetId}
        presetName={preset.presetName}
        onPresetNameChange={preset.setPresetName}
        onApply={handleApplyPreset}
        onSave={handleSavePreset}
        onDelete={preset.deletePreset}
        loading={preset.presetLoading}
      />

      <ColumnSelectorCard
        options={KOLOM_LEGALITAS}
        selectedKeys={selectedCols}
        onToggleKey={toggleCol}
        onSelectAll={() => setSelectedCols(KOLOM_LEGALITAS.map((c) => c.key))}
        onClearAll={() => setSelectedCols([])}
        searchable
      />
    </div>
  );
}

// ============================================================================
// SUB-MODUL 4: LAPORAN KEGIATAN UMKM
// ============================================================================
function LaporanKegiatanPanel() {
  const { showToast } = useToast();
  const [kata, setKata] = useState('');
  const [mulai, setMulai] = useState('');
  const [akhir, setAkhir] = useState('');
  const [jenis, setJenis] = useState('');
  const [status, setStatus] = useState('');
  const [selectedCols, setSelectedCols] = useState<string[]>(() =>
    KOLOM_KEGIATAN.map((c) => c.key)
  );
  const [exporting, setExporting] = useState(false);

  const preset = useModulePresets('kegiatan');

  const toggleCol = (key: string) => {
    setSelectedCols((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleApplyPreset = () => {
    const p = preset.presets.find((x) => x.id_preset === preset.selectedPresetId);
    if (!p) return;
    const valid = new Set(KOLOM_KEGIATAN.map((c) => c.key));
    const arr = Array.isArray(p.kolom_urut) ? p.kolom_urut.filter((k) => valid.has(k)) : [];
    setSelectedCols(arr);
    showToast('info', 'Preset Diterapkan', `Memuat ${arr.length} kolom dari "${p.nama_preset}".`);
  };

  const handleSavePreset = () => {
    if (selectedCols.length === 0) {
      showToast('warning', 'Kolom Kosong', 'Pilih minimal satu kolom untuk disimpan.');
      return;
    }
    preset.savePreset(selectedCols);
  };

  const handleDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mulai && akhir && mulai > akhir) {
      showToast('warning', 'Tanggal Tidak Valid', 'Tanggal mulai tidak boleh melewati tanggal sampai.');
      return;
    }
    if (selectedCols.length === 0) {
      showToast('warning', 'Pilih Kolom', 'Pilih minimal satu kolom untuk diunduh.');
      return;
    }

    setExporting(true);
    try {
      const { data: kegiatan, error: errKeg } = await tpSemua<Record<string, unknown>>(() => {
        let q = supabaseClient
          .from('kegiatan_umkm')
          .select('id_kegiatan,kode_kegiatan,tanggal_kegiatan,nama_kegiatan,jenis_kegiatan,lokasi,penyelenggara,status_kegiatan,keterangan');
        if (kata.trim()) {
          const lit = kata.trim().replace(/[\\%_*]/g, (ch) => '\\' + ch);
          const pola = ('%' + lit + '%').replace(/[\\"]/g, (ch) => '\\' + ch);
          q = q.or(`nama_kegiatan.ilike."${pola}",kode_kegiatan.ilike."${pola}"`);
        }
        if (mulai) q = q.gte('tanggal_kegiatan', mulai);
        if (akhir) q = q.lte('tanggal_kegiatan', akhir);
        if (jenis) q = q.eq('jenis_kegiatan', jenis);
        if (status === 'tanpa-status') q = q.is('status_kegiatan', null);
        else if (status) q = q.eq('status_kegiatan', status);
        return q
          .order('tanggal_kegiatan', { ascending: false })
          .order('id_kegiatan', { ascending: false });
      });
      if (errKeg) throw errKeg;
      if (!kegiatan || kegiatan.length === 0) {
        showToast('info', 'Data Kosong', 'Tidak ada kegiatan untuk direkap.');
        return;
      }

      const hasil: Record<string, unknown>[] = [];
      const peserta: Record<string, unknown>[] = [];
      for (let i = 0; i < kegiatan.length; i += 50) {
        const ids = kegiatan.slice(i, i + 50).map((k) => String(k.id_kegiatan));
        const [resH, resP] = await Promise.all([
          tpSemua<Record<string, unknown>>(() =>
            supabaseClient
              .from('kegiatan_umkm_hasil')
              .select('id_kegiatan,ringkasan,total_penjualan,calon_mitra,tindak_lanjut')
              .in('id_kegiatan', ids)
              .order('id_kegiatan')
          ),
          tpSemua<Record<string, unknown>>(() =>
            supabaseClient
              .from('kegiatan_umkm_peserta')
              .select('id_kegiatan,id_umkm,produk,umkm:master_umkm(nama_pelaku_usaha,nama_usaha)')
              .in('id_kegiatan', ids)
              .order('id_kegiatan')
              .order('id_umkm')
          ),
        ]);
        if (resH.error) throw resH.error;
        if (resP.error) throw resP.error;
        hasil.push(...(resH.data || []));
        peserta.push(...(resP.data || []));
      }

      const workbook = new ExcelJS.Workbook();
      const hasilPerKeg = new Map(hasil.map((h) => [h.id_kegiatan, h]));
      const kegPerId = new Map(kegiatan.map((k) => [k.id_kegiatan, k]));
      const countUmkm = new Map<unknown, number>();
      peserta.forEach((p) => {
        countUmkm.set(p.id_kegiatan, (countUmkm.get(p.id_kegiatan) || 0) + 1);
      });

      const perBulan = new Map<
        string,
        { kegiatan: number; keikutsertaan: number; tercatat: number; penjualan: number }
      >();
      const total = { kegiatan: 0, keikutsertaan: 0, tercatat: 0, penjualan: 0 };

      const detailRows = kegiatan.map((item) => {
        const hk = hasilPerKeg.get(item.id_kegiatan);
        const penjualan = hk?.total_penjualan == null ? null : Number(hk.total_penjualan);
        const jml = countUmkm.get(item.id_kegiatan) || 0;
        const bulan = String(item.tanggal_kegiatan || '').slice(0, 7) || 'Tanpa tanggal';
        if (!perBulan.has(bulan)) {
          perBulan.set(bulan, { kegiatan: 0, keikutsertaan: 0, tercatat: 0, penjualan: 0 });
        }
        [total, perBulan.get(bulan)!].forEach((r) => {
          r.kegiatan++;
          r.keikutsertaan += jml;
          if (penjualan !== null) {
            r.tercatat++;
            r.penjualan += penjualan;
          }
        });
        return {
          'detail.kode_kegiatan': item.kode_kegiatan ?? '',
          'detail.nama_kegiatan': item.nama_kegiatan ?? '',
          'detail.tanggal_kegiatan': item.tanggal_kegiatan ?? '',
          'detail.jenis_kegiatan': item.jenis_kegiatan ?? '',
          'detail.status_kegiatan': item.status_kegiatan ?? 'Belum ditetapkan',
          'detail.lokasi': item.lokasi ?? '',
          'detail.penyelenggara': item.penyelenggara ?? '',
          'detail.jumlah_umkm': jml,
          'detail.total_penjualan': penjualan,
          'detail.ringkasan': hk?.ringkasan ?? '',
          'detail.calon_mitra': hk?.calon_mitra ?? '',
          'detail.tindak_lanjut': hk?.tindak_lanjut ?? '',
        } as Record<string, unknown>;
      });

      function addSheet(
        name: string,
        cols: [string, number][],
        rows: unknown[][]
      ): ExcelJS.Worksheet {
        const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
        sheet.columns = cols.map(([header, width]) => ({ header, width }));
        rows.forEach((vals) => {
          const row = sheet.addRow(vals);
          row.eachCell((cell) => {
            cell.alignment = { vertical: 'top', wrapText: true };
          });
        });
        sheet.getRow(1).height = 22;
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
        return sheet;
      }

      const ringkasanSheet = addSheet(
        'Ringkasan',
        [
          ['Periode', 30],
          ['Kegiatan', 16],
          ['Keikutsertaan UMKM', 24],
          ['Penjualan tercatat', 22],
          ['Total penjualan (Rp)', 25],
        ],
        [
          [
            'Total',
            total.kegiatan,
            total.keikutsertaan,
            total.tercatat,
            total.tercatat ? total.penjualan : null,
          ],
          ...Array.from(perBulan, ([bln, d]) => [
            bln,
            d.kegiatan,
            d.keikutsertaan,
            d.tercatat,
            d.tercatat ? d.penjualan : null,
          ]),
        ]
      );
      ringkasanSheet.getColumn(5).numFmt = '"Rp" #,##0';
      ringkasanSheet.addRow([]);
      ringkasanSheet.addRows([
        ['Filter aktif', 'Nilai'],
        ['Dari tanggal', mulai || 'Semua'],
        ['Sampai tanggal', akhir || 'Semua'],
        ['Nama atau kode', kata.trim() || 'Semua'],
        ['Jenis', jenis || 'Semua'],
        ['Status', status === 'tanpa-status' ? 'Belum ditetapkan' : status || 'Semua'],
        ['Keikutsertaan UMKM', 'UMKM yang sama dihitung sekali di setiap kegiatan yang diikutinya.'],
        ['Penjualan kosong', 'Belum ada nominal tercatat.'],
      ]);

      const detailKeys = selectedCols.filter((k) => k.startsWith('detail.'));
      if (detailKeys.length > 0) {
        const defs: [string, number][] = detailKeys.map((k) => {
          const c = KOLOM_KEGIATAN.find((x) => x.key === k);
          return [c ? c.label : k, 24];
        });
        const ds = addSheet(
          'Daftar Kegiatan',
          defs,
          detailRows.map((r) => detailKeys.map((k) => r[k] ?? ''))
        );
        ds.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: detailKeys.length } };
        const idxPenjualan = detailKeys.indexOf('detail.total_penjualan');
        if (idxPenjualan >= 0) ds.getColumn(idxPenjualan + 1).numFmt = '"Rp" #,##0';
      }

      const pesertaKeys = selectedCols.filter((k) => k.startsWith('peserta.'));
      if (pesertaKeys.length > 0) {
        const defs: [string, number][] = pesertaKeys.map((k) => {
          const c = KOLOM_KEGIATAN.find((x) => x.key === k);
          return [c ? c.label : k, 24];
        });
        const pRows = peserta.map((p) => {
          const keg = kegPerId.get(p.id_kegiatan);
          const umkm = Array.isArray(p.umkm)
            ? (p.umkm[0] as Record<string, unknown>)
            : (p.umkm as Record<string, unknown> | null);
          const obj: Record<string, unknown> = {
            'peserta.kode_kegiatan': keg?.kode_kegiatan || '',
            'peserta.nama_kegiatan': keg?.nama_kegiatan || '',
            'peserta.tanggal_kegiatan': keg?.tanggal_kegiatan || '',
            'peserta.id_umkm': p.id_umkm || '',
            'peserta.nama_pelaku_usaha': umkm?.nama_pelaku_usaha || '',
            'peserta.nama_usaha': umkm?.nama_usaha || '',
            'peserta.produk': p.produk || '',
          };
          return pesertaKeys.map((k) => obj[k] ?? '');
        });
        const ps = addSheet('UMKM Terlibat', defs, pRows);
        ps.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: pesertaKeys.length } };
      }

      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(
        new Blob([buffer], { type: EXCEL_MIME }),
        `TARAPTI_Rekap_Kegiatan_${mulai || 'awal'}_${akhir || 'akhir'}.xlsx`
      );
      showToast('success', 'Rekap Diunduh', `Rekap ${kegiatan.length} kegiatan berhasil diunduh.`);
    } catch (err) {
      showToast('error', 'Gagal Membuat Rekap', safeErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Laporan Rekap Kegiatan UMKM</h2>
        <p className="text-sm text-slate-500">
          Ekspor 3 lembar kerja (Ringkasan Bulanan, Daftar Kegiatan, dan UMKM Terlibat) ke Excel.
        </p>
      </div>

      <form onSubmit={handleDownload} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Cari Nama / Kode Kegiatan
          </label>
          <input
            type="search"
            value={kata}
            onChange={(e) => setKata(e.target.value)}
            placeholder="Kata kunci..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={mulai}
            onChange={(e) => setMulai(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={akhir}
            onChange={(e) => setAkhir(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Jenis Kegiatan
          </label>
          <select
            value={jenis}
            onChange={(e) => setJenis(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Jenis</option>
            {JENIS_KEGIATAN_OPTIONS.map((j) => (
              <option key={j} value={j}>
                {j}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Status Kegiatan
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Status</option>
            <option value="tanpa-status">Belum ditetapkan</option>
            <option value="Direncanakan">Direncanakan</option>
            <option value="Berjalan">Berjalan</option>
            <option value="Selesai">Selesai</option>
            <option value="Dibatalkan">Dibatalkan</option>
          </select>
        </div>
        <div>
          <button
            type="submit"
            disabled={exporting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E58] disabled:opacity-50 transition"
          >
            {exporting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? 'Menyiapkan Rekap...' : 'Unduh Rekap Excel'}
          </button>
        </div>
      </form>

      <PresetManagerBar
        presets={preset.presets}
        selectedPresetId={preset.selectedPresetId}
        onSelectPresetId={preset.setSelectedPresetId}
        presetName={preset.presetName}
        onPresetNameChange={preset.setPresetName}
        onApply={handleApplyPreset}
        onSave={handleSavePreset}
        onDelete={preset.deletePreset}
        loading={preset.presetLoading}
      />

      <ColumnSelectorCard
        options={KOLOM_KEGIATAN}
        selectedKeys={selectedCols}
        onToggleKey={toggleCol}
        onSelectAll={() => setSelectedCols(KOLOM_KEGIATAN.map((c) => c.key))}
        onClearAll={() => setSelectedCols([])}
      />
    </div>
  );
}

// ============================================================================
// SUB-MODUL 5: LAPORAN PELATIHAN
// ============================================================================
function LaporanPelatihanPanel() {
  const { showToast } = useToast();
  const [programs, setPrograms] = useState<
    {
      id_pelatihan: string;
      kode_pelatihan: string | null;
      nama_pelatihan: string | null;
      tanggal_mulai: string | null;
      tanggal_selesai: string | null;
      lokasi: string | null;
      penyelenggara: string | null;
    }[]
  >([]);
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [loadingPrograms, setLoadingPrograms] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [cols, setCols] = useState<{
    peserta: string[];
    kehadiran: string[];
    rekap: string[];
  }>(() => ({
    peserta: KOLOM_PELATIHAN.peserta.map((c) => c.key),
    kehadiran: KOLOM_PELATIHAN.kehadiran.map((c) => c.key),
    rekap: KOLOM_PELATIHAN.rekap.map((c) => c.key),
  }));

  const preset = useModulePresets('pelatihan');

  const loadPrograms = useCallback(async () => {
    setLoadingPrograms(true);
    try {
      const { data, error } = await tpSemua<typeof programs[number]>(() =>
        supabaseClient
          .from('master_pelatihan')
          .select('id_pelatihan,kode_pelatihan,nama_pelatihan,tanggal_mulai,tanggal_selesai,lokasi,penyelenggara')
          .order('tanggal_mulai', { ascending: false })
          .order('id_pelatihan', { ascending: false })
      );
      if (error) throw error;
      setPrograms(data || []);
    } catch (err) {
      showToast('error', 'Gagal Memuat Program', safeErrorMessage(err));
    } finally {
      setLoadingPrograms(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadPrograms();
  }, [loadPrograms]);

  const toggleCol = (group: 'peserta' | 'kehadiran' | 'rekap', key: string) => {
    if (group === 'kehadiran' && key === 'tanda_tangan') return; // always locked last
    setCols((prev) => {
      const curr = prev[group];
      let next = curr.includes(key) ? curr.filter((k) => k !== key) : [...curr, key];
      if (group === 'kehadiran') {
        next = [...next.filter((k) => k !== 'tanda_tangan'), 'tanda_tangan'];
      }
      return { ...prev, [group]: next };
    });
  };

  const handleApplyPreset = () => {
    const p = preset.presets.find((x) => x.id_preset === preset.selectedPresetId);
    if (!p) return;
    const susunan = (p.kolom_urut && typeof p.kolom_urut === 'object' ? p.kolom_urut : {}) as Record<
      string,
      unknown
    >;
    const applyGroup = (g: 'peserta' | 'kehadiran' | 'rekap') => {
      const valid = new Set(KOLOM_PELATIHAN[g].map((c) => c.key));
      const raw = Array.isArray(susunan[g]) ? (susunan[g] as string[]).filter((k) => valid.has(k)) : [];
      if (g === 'kehadiran') {
        return [...raw.filter((k) => k !== 'tanda_tangan'), 'tanda_tangan'];
      }
      return raw;
    };
    setCols({
      peserta: applyGroup('peserta'),
      kehadiran: applyGroup('kehadiran'),
      rekap: applyGroup('rekap'),
    });
    showToast('info', 'Preset Diterapkan', `Susunan kolom "${p.nama_preset}" dimuat.`);
  };

  const handleSavePreset = () => {
    if (
      !cols.peserta.length ||
      !cols.rekap.length ||
      !cols.kehadiran.some((k) => k !== 'tanda_tangan')
    ) {
      showToast('warning', 'Kolom Tidak Lengkap', 'Pilih minimal satu kolom data pada setiap sheet.');
      return;
    }
    preset.savePreset({
      peserta: [...cols.peserta],
      kehadiran: [...cols.kehadiran.filter((k) => k !== 'tanda_tangan'), 'tanda_tangan'],
      rekap: [...cols.rekap],
    });
  };

  const handleDownload = async () => {
    const prog = programs.find((p) => p.id_pelatihan === selectedProgramId);
    if (!prog) {
      showToast('warning', 'Program Belum Dipilih', 'Pilih program pelatihan terlebih dahulu.');
      return;
    }
    if (
      !cols.peserta.length ||
      !cols.rekap.length ||
      !cols.kehadiran.some((k) => k !== 'tanda_tangan')
    ) {
      showToast('warning', 'Kolom Belum Dipilih', 'Pilih minimal satu kolom data pada setiap sheet.');
      return;
    }

    setExporting(true);
    try {
      const [resP, resH, resD] = await Promise.all([
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('peserta_pelatihan')
            .select('id_peserta,id_umkm,jenis_peserta,nama_peserta_luar,nama_usaha_luar,instansi_asal,dibatalkan,umkm:master_umkm!peserta_pelatihan_id_umkm_fkey(nama_pelaku_usaha,nama_usaha)')
            .eq('id_pelatihan', prog.id_pelatihan)
            .order('created_at', { ascending: true })
            .order('id_peserta', { ascending: true })
        ),
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('kehadiran_pelatihan')
            .select('id_peserta,tanggal_kehadiran,sesi_ke,status_kehadiran,jam_masuk,keterangan,peserta_pelatihan!kehadiran_pelatihan_id_peserta_fkey!inner(id_pelatihan)')
            .eq('peserta_pelatihan.id_pelatihan', prog.id_pelatihan)
            .order('tanggal_kehadiran', { ascending: true })
            .order('sesi_ke', { ascending: true })
            .order('id_kehadiran', { ascending: true })
        ),
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('dokumentasi_pelatihan')
            .select('tanggal_absensi,sesi_absensi')
            .eq('id_pelatihan', prog.id_pelatihan)
            .not('tanggal_absensi', 'is', null)
            .not('sesi_absensi', 'is', null)
        ),
      ]);
      if (resP.error) throw resP.error;
      if (resH.error) throw resH.error;
      if (resD.error) throw resD.error;

      const pesertaList = resP.data || [];
      const hadirList = resH.data || [];
      const dokList = resD.data || [];

      const namaPeserta = (p: Record<string, unknown>) => {
        const u = Array.isArray(p.umkm) ? p.umkm[0] : p.umkm;
        return String(
          (u as Record<string, unknown> | null)?.nama_pelaku_usaha || p.nama_peserta_luar || p.id_peserta || '-'
        );
      };
      const pesertaMap = new Map(pesertaList.map((p) => [p.id_peserta, p]));

      const allPesertaRows = pesertaList.map((item) => {
        const u = (Array.isArray(item.umkm) ? item.umkm[0] : item.umkm) as Record<
          string,
          unknown
        > | null;
        return {
          nama: namaPeserta(item),
          usaha_instansi: u?.nama_usaha ?? item.nama_usaha_luar ?? item.instansi_asal ?? '',
          jenis_peserta: item.jenis_peserta ?? '',
          status_pendaftaran: item.dibatalkan ? 'Dibatalkan' : 'Aktif',
          id_umkm: item.id_umkm ?? '',
        } as Record<string, unknown>;
      });

      const allKehadiranRows = hadirList.map((item, idx) => {
        const p = pesertaMap.get(item.id_peserta);
        return {
          no: idx + 1,
          tanggal: item.tanggal_kehadiran ?? '',
          sesi: item.sesi_ke ?? '',
          nama: p ? namaPeserta(p) : String(item.id_peserta || ''),
          status_pendaftaran: p ? (p.dibatalkan ? 'Dibatalkan' : 'Aktif') : '',
          kehadiran: item.status_kehadiran ?? '',
          jam_masuk: item.jam_masuk ?? '',
          keterangan: item.keterangan ?? '',
          tanda_tangan: '',
        } as Record<string, unknown>;
      });

      // Rekap per sesi
      const sesiMap = new Map<
        string,
        {
          tanggal: string;
          sesi: number;
          hadir: number;
          izin: number;
          sakit: number;
          alpa: number;
          jumlahAbsensi: number;
          jumlahBukti: number;
        }
      >();
      const getSesi = (tgl: string, sesi: number) => {
        const key = `${tgl}|${sesi}`;
        if (!sesiMap.has(key)) {
          sesiMap.set(key, {
            tanggal: tgl,
            sesi,
            hadir: 0,
            izin: 0,
            sakit: 0,
            alpa: 0,
            jumlahAbsensi: 0,
            jumlahBukti: 0,
          });
        }
        return sesiMap.get(key)!;
      };
      hadirList.forEach((h) => {
        const s = getSesi(String(h.tanggal_kehadiran || ''), Number(h.sesi_ke || 1));
        s.jumlahAbsensi++;
        const st = String(h.status_kehadiran || '').toLowerCase();
        if (st === 'hadir') s.hadir++;
        else if (st === 'izin') s.izin++;
        else if (st === 'sakit') s.sakit++;
        else if (st === 'tanpa keterangan' || st === 'alpa') s.alpa++;
      });
      dokList.forEach((d) => {
        const s = getSesi(String(d.tanggal_absensi || ''), Number(d.sesi_absensi || 1));
        s.jumlahBukti++;
      });
      const allRekapRows = Array.from(sesiMap.values())
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.sesi - b.sesi)
        .map(
          (s) =>
            ({
              tanggal: s.tanggal,
              sesi: s.sesi,
              hadir: s.hadir,
              izin: s.izin,
              sakit: s.sakit,
              alpa: s.alpa,
              catatan_absensi: s.jumlahAbsensi,
              jumlah_bukti: s.jumlahBukti,
              status_bukti: s.jumlahBukti > 0 ? 'Sudah diunggah' : 'Belum diunggah',
            }) as Record<string, unknown>
        );

      const workbook = new ExcelJS.Workbook();
      const judul = `${prog.kode_pelatihan ? prog.kode_pelatihan + ' · ' : ''}${prog.nama_pelatihan || 'Pelatihan'}`;

      const buildSheet = (
        name: string,
        colKeys: string[],
        defs: ColOption[],
        dataRows: Record<string, unknown>[]
      ) => {
        const sheet = workbook.addWorksheet(name);
        const isDetail = name === 'Detail Kehadiran';
        const headers = colKeys.map((k) => defs.find((d) => d.key === k)?.label || k);
        const rows = dataRows.map((r) => colKeys.map((k) => r[k] ?? ''));

        if (isDetail) {
          applyKopSuratExcel(workbook, sheet, headers.length, 'DAFTAR KEHADIRAN PELATIHAN UMKM', [
            `Program: ${judul} | Lokasi: ${prog.lokasi || '-'} | Penyelenggara: ${prog.penyelenggara || '-'}`,
            `Periode: ${formatTanggalID(prog.tanggal_mulai)} s.d. ${formatTanggalID(prog.tanggal_selesai)} | Total Catatan Kehadiran: ${rows.length}`,
          ]);
        } else {
          sheet.addRow(['Program', judul]);
          sheet.addRow([]);
          if (headers.length > 2) sheet.mergeCells(1, 2, 1, headers.length);
        }

        const thinBorder: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF64748B' } };
        const borderBox = { top: thinBorder, right: thinBorder, bottom: thinBorder, left: thinBorder };

        const headerRow = sheet.addRow(headers);
        headerRow.height = 24;
        headerRow.eachCell((cell) => {
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
          cell.alignment = { vertical: 'middle', wrapText: true };
          cell.border = borderBox;
        });

        rows.forEach((vals, idx) => {
          const r = sheet.addRow(vals);
          r.eachCell({ includeEmpty: true }, (c) => {
            c.border = borderBox;
            c.alignment = { vertical: 'middle', wrapText: true };
          });
          if (isDetail) {
            r.height = 32;
            const ttCell = r.getCell(headers.length);
            const num = idx + 1;
            ttCell.value = `${num}. ................`;
            ttCell.alignment = { horizontal: num % 2 === 1 ? 'left' : 'right', vertical: 'middle' };
          }
        });

        sheet.autoFilter = {
          from: { row: headerRow.number, column: 1 },
          to: { row: headerRow.number + rows.length, column: headers.length },
        };

        headers.forEach((h, i) => {
          let maxLen = h.length;
          rows.forEach((r) => {
            maxLen = Math.max(maxLen, String(r[i] ?? '').length);
          });
          sheet.getColumn(i + 1).width = Math.min(60, Math.max(12, Math.ceil(maxLen * 1.15) + 4));
        });

        if (isDetail) {
          const ttCol = sheet.getColumn(headers.length);
          ttCol.width = Math.max(ttCol.width || 24, 28);
          const totRow = sheet.addRow([`Total catatan kehadiran: ${rows.length}`]);
          totRow.getCell(1).font = { bold: true };
          const startSignCol = Math.max(1, headers.length - 2);
          sheet.addRow([]);
          const signLines: [string, number][] = [
            ['Sukabumi, ................................', 17],
            ['Penanggung Jawab Pelatihan', 17],
            ['', 43],
            ['(................................................)', 17],
          ];
          signLines.forEach(([txt, h]) => {
            const sr = sheet.addRow([]);
            sr.height = h;
            if (headers.length > startSignCol) {
              sheet.mergeCells(sr.number, startSignCol, sr.number, headers.length);
            }
            const c = sr.getCell(startSignCol);
            c.value = txt;
            c.alignment = { horizontal: 'right', vertical: 'middle' };
          });
          sheet.pageSetup = {
            paperSize: 9,
            orientation: 'landscape',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            printArea: `A1:${ttCol.letter}${sheet.rowCount}`,
            printTitlesRow: `${headerRow.number}:${headerRow.number}`,
          };
        }
      };

      buildSheet('Peserta', cols.peserta, KOLOM_PELATIHAN.peserta, allPesertaRows);
      buildSheet('Detail Kehadiran', cols.kehadiran, KOLOM_PELATIHAN.kehadiran, allKehadiranRows);
      buildSheet('Rekap per Sesi', cols.rekap, KOLOM_PELATIHAN.rekap, allRekapRows);

      const safeTitle = judul.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 80) || 'Pelatihan';
      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(new Blob([buffer], { type: EXCEL_MIME }), `TARAPTI_${safeTitle}.xlsx`);
      showToast('success', 'Laporan Pelatihan Diunduh', `File Excel program "${prog.nama_pelatihan || 'Pelatihan'}" siap.`);
    } catch (err) {
      showToast('error', 'Laporan Gagal Dibuat', safeErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Laporan Program Pelatihan</h2>
        <p className="text-sm text-slate-500">
          Ekspor daftar peserta, daftar hadir resmi ber-Kop Surat Kabupaten Sukabumi, dan rekap sesi per program pelatihan.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[260px]">
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Pilih Program Pelatihan
          </label>
          <select
            value={selectedProgramId}
            onChange={(e) => setSelectedProgramId(e.target.value)}
            disabled={loadingPrograms}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">
              {loadingPrograms ? 'Memuat daftar program...' : 'Pilih program pelatihan...'}
            </option>
            {programs.map((p) => (
              <option key={p.id_pelatihan} value={p.id_pelatihan}>
                {[p.kode_pelatihan, p.nama_pelatihan, formatTanggalID(p.tanggal_mulai)]
                  .filter(Boolean)
                  .join(' · ')}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!selectedProgramId || exporting}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B3B66] disabled:opacity-50 transition"
        >
          {exporting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          {exporting ? 'Menyiapkan Excel...' : 'Unduh Laporan Pelatihan'}
        </button>
      </div>

      <PresetManagerBar
        presets={preset.presets}
        selectedPresetId={preset.selectedPresetId}
        onSelectPresetId={preset.setSelectedPresetId}
        presetName={preset.presetName}
        onPresetNameChange={preset.setPresetName}
        onApply={handleApplyPreset}
        onSave={handleSavePreset}
        onDelete={preset.deletePreset}
        loading={preset.presetLoading}
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            setCols({
              peserta: KOLOM_PELATIHAN.peserta.map((c) => c.key),
              kehadiran: KOLOM_PELATIHAN.kehadiran.map((c) => c.key),
              rekap: KOLOM_PELATIHAN.rekap.map((c) => c.key),
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Pilih Semua Kolom (3 Sheet)
        </button>
        <button
          type="button"
          onClick={() =>
            setCols({
              peserta: [],
              kehadiran: ['tanda_tangan'],
              rekap: [],
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          Kosongkan (Kecuali Tanda Tangan)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {(['peserta', 'kehadiran', 'rekap'] as const).map((group) => {
          const title =
            group === 'peserta'
              ? 'Sheet 1: Peserta'
              : group === 'kehadiran'
                ? 'Sheet 2: Detail Kehadiran'
                : 'Sheet 3: Rekap per Sesi';
          return (
            <div key={group} className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40">
              <div className="text-xs font-bold uppercase tracking-wider text-[#0F4C81]">{title}</div>
              <div className="space-y-1.5">
                {KOLOM_PELATIHAN[group].map((col) => {
                  const checked = cols[group].includes(col.key);
                  return (
                    <label
                      key={col.key}
                      className={`flex items-center gap-2 rounded-lg border p-2 text-xs cursor-pointer ${
                        checked
                          ? 'border-[#0F766E]/40 bg-white text-slate-900 font-medium'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={col.locked}
                        onChange={() => toggleCol(group, col.key)}
                        className="rounded border-slate-300 text-[#0F766E]"
                      />
                      <span>
                        {col.label}
                        {col.locked && (
                          <span className="ml-1 text-[10px] font-bold text-[#0F766E]">(Wajib akhir)</span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500 mb-1">
                  Urutan ({cols[group].length}):
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {cols[group]
                    .map((k) => KOLOM_PELATIHAN[group].find((c) => c.key === k)?.label || k)
                    .join(' → ') || 'Kosong'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// SUB-MODUL 6: LAPORAN KEMITRAAN UMKM
// ============================================================================
interface KemitraanLaporanRow {
  id_kemitraan: string;
  nama_kerja_sama: string;
  nama_mitra: string;
  bidang_kerja_sama: string;
  tanggal_mulai: string | null;
  tanggal_berakhir: string | null;
  status_kemitraan: string;
  jumlah_umkm: number;
}

function LaporanKemitraanPanel() {
  const { showToast } = useToast();
  const [rows, setRows] = useState<KemitraanLaporanRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [kata, setKata] = useState('');
  const [status, setStatus] = useState('');
  const [masa, setMasa] = useState('');
  const [selectedCols, setSelectedCols] = useState<string[]>(() =>
    KOLOM_KEMITRAAN.map((c) => c.key)
  );
  const [exporting, setExporting] = useState(false);

  const preset = useModulePresets('kemitraan');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [resK, resU] = await Promise.all([
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('master_kemitraan')
            .select(
              'id_kemitraan,nama_kerja_sama,bidang_kerja_sama,tanggal_mulai,tanggal_berakhir,status_kemitraan,master_mitra(nama_mitra)'
            )
            .order('tanggal_mulai', { ascending: false })
        ),
        tpSemua<{ id_kemitraan: string }>(() =>
          supabaseClient.from('kemitraan_umkm').select('id_kemitraan')
        ),
      ]);
      if (resK.error) throw resK.error;
      if (resU.error) throw resU.error;

      const countMap = new Map<string, number>();
      (resU.data || []).forEach((u) => {
        countMap.set(u.id_kemitraan, (countMap.get(u.id_kemitraan) || 0) + 1);
      });

      const list: KemitraanLaporanRow[] = (resK.data || []).map((r) => {
        const m = Array.isArray(r.master_mitra)
          ? (r.master_mitra[0] as Record<string, unknown>)
          : (r.master_mitra as Record<string, unknown> | null);
        return {
          id_kemitraan: String(r.id_kemitraan),
          nama_kerja_sama: String(r.nama_kerja_sama || ''),
          nama_mitra: String(m?.nama_mitra || '-'),
          bidang_kerja_sama: String(r.bidang_kerja_sama || ''),
          tanggal_mulai: r.tanggal_mulai ? String(r.tanggal_mulai) : null,
          tanggal_berakhir: r.tanggal_berakhir ? String(r.tanggal_berakhir) : null,
          status_kemitraan: String(r.status_kemitraan || ''),
          jumlah_umkm: countMap.get(String(r.id_kemitraan)) || 0,
        };
      });
      setRows(list);
    } catch (err) {
      showToast('error', 'Gagal Memuat Data Kemitraan', safeErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredRows = useMemo(() => {
    const q = kata.trim().toLowerCase();
    const today = todayWIB();
    const limit30 = shiftDate(today, 30);

    return rows.filter((item) => {
      if (status && item.status_kemitraan !== status) return false;
      if (masa) {
        const end = item.tanggal_berakhir;
        if (!end || item.status_kemitraan !== 'Berjalan') return false;
        if (masa === 'lewat' ? end >= today : end < today || end > limit30) return false;
      }
      if (!q) return true;
      return [item.nama_kerja_sama, item.nama_mitra, item.bidang_kerja_sama, item.status_kemitraan]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [rows, kata, status, masa]);

  const toggleCol = (key: string) => {
    setSelectedCols((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleApplyPreset = () => {
    const p = preset.presets.find((x) => x.id_preset === preset.selectedPresetId);
    if (!p) return;
    const valid = new Set(KOLOM_KEMITRAAN.map((c) => c.key));
    const arr = Array.isArray(p.kolom_urut) ? p.kolom_urut.filter((k) => valid.has(k)) : [];
    setSelectedCols(arr);
    showToast('info', 'Preset Diterapkan', `Memuat ${arr.length} kolom dari "${p.nama_preset}".`);
  };

  const handleSavePreset = () => {
    if (selectedCols.length === 0) {
      showToast('warning', 'Kolom Kosong', 'Pilih minimal satu kolom untuk disimpan.');
      return;
    }
    preset.savePreset(selectedCols);
  };

  const handleDownload = async () => {
    if (filteredRows.length === 0) {
      showToast('info', 'Data Kosong', 'Tidak ada kerja sama yang sesuai filter.');
      return;
    }
    if (selectedCols.length === 0) {
      showToast('warning', 'Pilih Kolom', 'Pilih minimal satu kolom laporan Kemitraan.');
      return;
    }

    setExporting(true);
    try {
      const defs = [
        { key: 'no', label: 'No.', width: 13, get: (_: KemitraanLaporanRow, i: number) => i + 1 },
        { key: 'nama_kerja_sama', label: 'Nama Kerja Sama', width: 43, get: (r: KemitraanLaporanRow) => r.nama_kerja_sama },
        { key: 'mitra', label: 'Mitra', width: 31, get: (r: KemitraanLaporanRow) => r.nama_mitra },
        { key: 'bidang', label: 'Bidang', width: 30, get: (r: KemitraanLaporanRow) => r.bidang_kerja_sama },
        { key: 'tanggal_mulai', label: 'Tanggal Mulai', width: 17, get: (r: KemitraanLaporanRow) => formatTanggalID(r.tanggal_mulai) },
        { key: 'tanggal_berakhir', label: 'Tanggal Berakhir', width: 18, get: (r: KemitraanLaporanRow) => formatTanggalID(r.tanggal_berakhir) },
        { key: 'status', label: 'Status', width: 20, get: (r: KemitraanLaporanRow) => r.status_kemitraan },
        { key: 'jumlah_umkm', label: 'Jumlah UMKM', width: 16, get: (r: KemitraanLaporanRow) => r.jumlah_umkm },
      ];
      const chosen = selectedCols
        .map((k) => defs.find((d) => d.key === k))
        .filter((d): d is typeof defs[number] => Boolean(d));

      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Rekap Kemitraan', {
        pageSetup: {
          paperSize: 9,
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
          printTitlesRow: '11:11',
        },
      });

      sheet.columns = chosen.map((col, idx) => {
        let w = idx === 0 ? Math.min(col.width, 20) : col.label.length + 4;
        filteredRows.forEach((item, n) => {
          w = Math.max(w, Math.min(col.width, String(col.get(item, n) ?? '').length + 3));
        });
        return { width: w };
      });

      const kriteria = [
        `Pencarian: ${kata.trim() || 'Semua'}`,
        `Status: ${status || 'Semua Status'}`,
        `Masa berlaku: ${masa === 'segera' ? 'Berakhir <= 30 Hari' : masa === 'lewat' ? 'Sudah Lewat' : 'Semua Masa Berlaku'}`,
      ].join(' | ');

      applyKopSuratExcel(workbook, sheet, chosen.length, 'REKAP KEMITRAAN UMKM', [
        kriteria,
        `Jumlah kerja sama: ${filteredRows.length}`,
      ]);

      const headerRow = sheet.addRow(chosen.map((c) => c.label));
      headerRow.height = 24;
      const hBorder: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FF64748B' } };
      headerRow.eachCell({ includeEmpty: true }, (c) => {
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
        c.alignment = { vertical: 'middle', wrapText: true };
        c.border = { top: hBorder, right: hBorder, bottom: hBorder, left: hBorder };
      });

      const cBorder: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFCBD5E1' } };
      filteredRows.forEach((item, idx) => {
        const r = sheet.addRow(chosen.map((c) => c.get(item, idx)));
        r.eachCell({ includeEmpty: true }, (sel) => {
          sel.alignment = { vertical: 'top', wrapText: true };
          sel.border = { top: cBorder, right: cBorder, bottom: cBorder, left: cBorder };
        });
      });

      const lastLetter = sheet.getColumn(chosen.length).letter;
      sheet.autoFilter = {
        from: { row: headerRow.number, column: 1 },
        to: { row: sheet.rowCount, column: chosen.length },
      };
      sheet.views = [{ state: 'frozen', ySplit: headerRow.number }];
      sheet.pageSetup.printArea = `A1:${lastLetter}${sheet.rowCount}`;

      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(new Blob([buffer], { type: EXCEL_MIME }), 'TARAPTI_Rekap_Kemitraan_UMKM.xlsx');
      showToast('success', 'Rekap Kemitraan Diunduh', `${filteredRows.length} kerja sama diekspor ber-Kop Surat.`);
    } catch (err) {
      showToast('error', 'Gagal Membuat Rekap', safeErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Laporan Rekap Kemitraan UMKM</h2>
          <p className="text-sm text-slate-500">
            Ekspor kerja sama mitra dengan Kop Surat resmi Pemerintah Kabupaten Sukabumi.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-bold text-teal-800">
          {loading ? 'Memuat...' : `${filteredRows.length} kerja sama siap ekspor`}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Cari Kerja Sama / Mitra
          </label>
          <input
            type="search"
            value={kata}
            onChange={(e) => setKata(e.target.value)}
            placeholder="Nama kerja sama atau mitra..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Status Kemitraan
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Status</option>
            <option value="Direncanakan">Direncanakan</option>
            <option value="Berjalan">Berjalan</option>
            <option value="Selesai">Selesai</option>
            <option value="Dihentikan">Dihentikan</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Masa Berlaku
          </label>
          <select
            value={masa}
            onChange={(e) => setMasa(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Masa Berlaku</option>
            <option value="segera">Berakhir dalam 30 Hari</option>
            <option value="lewat">Sudah Melewati Tanggal Berakhir</option>
          </select>
        </div>
        <div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={exporting || loading || filteredRows.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B5E58] disabled:opacity-50 transition"
          >
            {exporting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? 'Menyiapkan Excel...' : 'Unduh Rekap Kop Surat'}
          </button>
        </div>
      </div>

      <PresetManagerBar
        presets={preset.presets}
        selectedPresetId={preset.selectedPresetId}
        onSelectPresetId={preset.setSelectedPresetId}
        presetName={preset.presetName}
        onPresetNameChange={preset.setPresetName}
        onApply={handleApplyPreset}
        onSave={handleSavePreset}
        onDelete={preset.deletePreset}
        loading={preset.presetLoading}
      />

      <ColumnSelectorCard
        options={KOLOM_KEMITRAAN}
        selectedKeys={selectedCols}
        onToggleKey={toggleCol}
        onSelectAll={() => setSelectedCols(KOLOM_KEMITRAAN.map((c) => c.key))}
        onClearAll={() => setSelectedCols([])}
      />
    </div>
  );
}

// ============================================================================
// SUB-MODUL 7: LAPORAN REKAP KOPERASI
// ============================================================================
function LaporanKoperasiPanel() {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [kecFilter, setKecFilter] = useState('');
  const [exporting, setExporting] = useState(false);

  const handleDownload = async () => {
    setExporting(true);
    try {
      const [resM, resP, resA, resU] = await Promise.all([
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('master_koperasi')
            .select('id_koperasi,nama_koperasi,kecamatan,desa_kelurahan,status')
        ),
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('koperasi_profil')
            .select('id_koperasi,jenis_koperasi,bentuk_koperasi,tahun_berdiri')
        ),
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('koperasi_keanggotaan')
            .select('id_koperasi,tahun,tanggal_pendataan,jumlah_anggota,anggota_aktif')
        ),
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('koperasi_permodalan_keuangan')
            .select('id_koperasi,tahun,tanggal_pencatatan,total_aset,omzet,shu')
        ),
      ]);
      if (resM.error) throw resM.error;
      if (resP.error) throw resP.error;
      if (resA.error) throw resA.error;
      if (resU.error) throw resU.error;

      const pProfil = new Map((resP.data || []).map((r) => [r.id_koperasi, r]));
      const terbaru = (
        arr: Record<string, unknown>[],
        cmp: (a: Record<string, unknown>, b: Record<string, unknown>) => number
      ) => {
        const m = new Map<unknown, Record<string, unknown>>();
        [...arr].sort(cmp).forEach((r) => {
          if (!m.has(r.id_koperasi)) m.set(r.id_koperasi, r);
        });
        return m;
      };
      const pAngg = terbaru(
        resA.data || [],
        (a, b) =>
          Number(b.tahun || 0) - Number(a.tahun || 0) ||
          String(b.tanggal_pendataan || '').localeCompare(String(a.tanggal_pendataan || ''))
      );
      const pUang = terbaru(
        resU.data || [],
        (a, b) =>
          Number(b.tahun || 0) - Number(a.tahun || 0) ||
          String(b.tanggal_pencatatan || '').localeCompare(String(a.tanggal_pencatatan || ''))
      );

      const kecQ = kecFilter.trim().toLowerCase();
      const daftar = (resM.data || [])
        .filter(
          (m) =>
            (!statusFilter ||
              String(m.status || '').trim().replace(/\s+/g, ' ').toUpperCase() === statusFilter) &&
            (!kecQ || String(m.kecamatan || '').toLowerCase().includes(kecQ))
        )
        .sort((a, b) =>
          String(a.nama_koperasi || '').localeCompare(String(b.nama_koperasi || ''), 'id')
        );

      if (daftar.length === 0) {
        showToast('info', 'Data Kosong', 'Tidak ada koperasi yang sesuai filter.');
        return;
      }

      const KOL: [string, number, (m: Record<string, unknown>, i: number) => unknown][] = [
        ['No.', 7, (_, i) => i + 1],
        ['ID Koperasi', 14, (m) => m.id_koperasi],
        ['Nama Koperasi', 38, (m) => m.nama_koperasi],
        ['Kecamatan', 20, (m) => m.kecamatan],
        ['Desa/Kelurahan', 22, (m) => m.desa_kelurahan],
        ['Status', 13, (m) => m.status],
        ['Jenis Koperasi', 24, (m) => pProfil.get(m.id_koperasi)?.jenis_koperasi],
        ['Bentuk', 16, (m) => pProfil.get(m.id_koperasi)?.bentuk_koperasi],
        ['Tahun Berdiri', 13, (m) => pProfil.get(m.id_koperasi)?.tahun_berdiri],
        ['Anggota (data terbaru)', 18, (m) => pAngg.get(m.id_koperasi)?.jumlah_anggota],
        ['Anggota Aktif', 14, (m) => pAngg.get(m.id_koperasi)?.anggota_aktif],
        ['Tahun Data Keuangan', 16, (m) => pUang.get(m.id_koperasi)?.tahun],
        ['Total Aset (Rp)', 18, (m) => pUang.get(m.id_koperasi)?.total_aset],
        ['Omzet (Rp)', 18, (m) => pUang.get(m.id_koperasi)?.omzet],
        ['SHU (Rp)', 16, (m) => pUang.get(m.id_koperasi)?.shu],
      ];

      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet('Rekap Koperasi', {
        pageSetup: {
          paperSize: 9,
          orientation: 'landscape',
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      });
      KOL.forEach(([, w], i) => {
        ws.getColumn(i + 1).width = w;
      });

      const penuh = (baris: number, teks: string, font: Partial<ExcelJS.Font>, tinggi: number) => {
        ws.mergeCells(baris, 1, baris, KOL.length);
        const sel = ws.getCell(baris, 1);
        sel.value = teks;
        sel.font = font;
        sel.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        ws.getRow(baris).height = tinggi;
      };
      blokKop.forEach(([teks, ukuran, tebal], i) =>
        penuh(i + 1, teks, { name: 'Arial', size: ukuran, bold: tebal }, ukuran + 6)
      );
      ws.getRow(6).eachCell({ includeEmpty: true }, (c) => {
        c.border = { bottom: { style: 'double' } };
      });
      ws.addImage(workbook.addImage({ base64: logoKopSukabumi, extension: 'png' }), {
        tl: { col: 0.15, row: 0.15 },
        ext: { width: 72, height: 90 },
      });
      penuh(8, 'REKAP DATA KOPERASI', { bold: true, size: 14 }, 24);
      penuh(
        9,
        `Status: ${statusFilter || 'Semua'} | Kecamatan: ${kecFilter.trim() || 'Semua'}`,
        { size: 10 },
        20
      );
      penuh(10, `Jumlah koperasi: ${daftar.length}`, { size: 10 }, 20);

      const kepala = ws.getRow(11);
      KOL.forEach(([judul], i) => {
        kepala.getCell(i + 1).value = judul;
      });
      kepala.height = 26;
      kepala.eachCell((c) => {
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
        c.alignment = { vertical: 'middle', wrapText: true };
      });

      const cBorder: Partial<ExcelJS.Border> = { style: 'thin', color: { argb: 'FFCBD5E1' } };
      daftar.forEach((m, i) => {
        const r = ws.addRow(
          KOL.map((k) => {
            const v = k[2](m, i);
            return v == null ? '' : v;
          })
        );
        r.eachCell({ includeEmpty: true }, (c, n) => {
          c.alignment = { vertical: 'top', wrapText: true };
          c.border = { top: cBorder, bottom: cBorder, left: cBorder, right: cBorder };
          if ([13, 14, 15].includes(n)) c.numFmt = '#,##0';
        });
      });

      ws.autoFilter = {
        from: { row: 11, column: 1 },
        to: { row: 11 + daftar.length, column: KOL.length },
      };
      ws.views = [{ state: 'frozen', ySplit: 11 }];

      const buffer = await workbook.xlsx.writeBuffer();
      downloadBlob(new Blob([buffer], { type: EXCEL_MIME }), 'TARAPTI_Rekap_Koperasi.xlsx');
      showToast('success', 'Rekap Koperasi Diunduh', `Rekap ${daftar.length} koperasi berhasil diunduh.`);
    } catch (err) {
      showToast('error', 'Laporan Gagal Dibuat', safeErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Laporan Rekap Koperasi</h2>
        <p className="text-sm text-slate-500">
          Ekspor daftar koperasi ber-Kop Surat resmi lengkap dengan profil, data keanggotaan terbaru, dan keuangan (aset, omzet, SHU) terbaru.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Status Koperasi
          </label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-[#0F4C81] focus:outline-none"
          >
            <option value="">Semua Status</option>
            <option value="AKTIF">AKTIF</option>
            <option value="TIDAK AKTIF">TIDAK AKTIF</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1">
            Filter Kecamatan (opsional)
          </label>
          <input
            type="search"
            value={kecFilter}
            onChange={(e) => setKecFilter(e.target.value)}
            placeholder="Ketik nama kecamatan..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-[#0F4C81] focus:outline-none"
          />
        </div>
        <div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={exporting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#0B3B66] disabled:opacity-50 transition"
          >
            {exporting ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? 'Menyiapkan Rekap Excel...' : 'Unduh Rekap Koperasi'}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 flex items-start gap-2.5">
        <Filter className="h-4 w-4 text-[#0F4C81] mt-0.5 shrink-0" />
        <p>
          File Excel mencakup 15 kolom standar resmi (ID, Nama Koperasi, Kecamatan, Desa/Kelurahan, Status, Jenis, Bentuk, Tahun Berdiri, Anggota, Anggota Aktif, Tahun Keuangan, Total Aset, Omzet, SHU) dengan format cetak A4 Landscape.
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// KOMPONEN UTAMA LAPORAN VIEW
// ============================================================================
const REPORT_TABS: { id: LaporanMode; viewId: ViewId; label: string }[] = [
  { id: 'rekap', viewId: 'laporan-rekap', label: 'Rekap Bulanan' },
  { id: 'pelayanan', viewId: 'laporan-pelayanan', label: 'Pelayanan' },
  { id: 'legalitas', viewId: 'laporan-legalitas', label: 'Legalitas' },
  { id: 'kegiatan', viewId: 'laporan-kegiatan', label: 'Kegiatan' },
  { id: 'pelatihan', viewId: 'laporan-pelatihan', label: 'Pelatihan' },
  { id: 'kemitraan', viewId: 'laporan-kemitraan', label: 'Kemitraan' },
  { id: 'koperasi', viewId: 'laporan-koperasi', label: 'Koperasi' },
];

export function LaporanView({
  mode,
  onNavigate,
}: {
  mode: LaporanMode;
  onNavigate: (view: ViewId) => void;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pusat Laporan & Ekspor Excel"
        subtitle="Susun filter laporan, simpan preset kolom kustom, dan unduh berkas Excel resmi ber-Kop Surat Kabupaten Sukabumi."
        badge="ExcelJS Export"
      />

      {/* Quick Switcher Pill-less Tab Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {REPORT_TABS.map((t) => {
          const active = mode === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.viewId)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-[#0F4C81] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {mode === 'rekap' && <RekapBulananPanel onNavigate={onNavigate} />}
      {mode === 'pelayanan' && <LaporanPelayananPanel />}
      {mode === 'legalitas' && <LaporanLegalitasPanel />}
      {mode === 'kegiatan' && <LaporanKegiatanPanel />}
      {mode === 'pelatihan' && <LaporanPelatihanPanel />}
      {mode === 'kemitraan' && <LaporanKemitraanPanel />}
      {mode === 'koperasi' && <LaporanKoperasiPanel />}
    </div>
  );
}
