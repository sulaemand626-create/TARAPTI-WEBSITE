import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardPlus,
  Edit3,
  Eye,
  FilePlus2,
  RefreshCw,
  Store,
  Trash2,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import { ViewId } from '../lib/constants';
import {
  buildPelayananId,
  formatAngkaID,
  formatRupiahDisplay,
  formatTanggalID,
  todayWIB,
} from '../lib/formatters';
import { UserRole } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

export interface UmkmRecord {
  id_umkm: string;
  nama_pelaku_usaha: string | null;
  nama_usaha: string | null;
  nama_merek_usaha: string | null;
  nik: string | null;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  jenis_kelamin: string | null;
  no_hp_wa: string | null;
  email_pemilik: string | null;
  alamat_ktp: string | null;
  rt_ktp: string | null;
  rw_ktp: string | null;
  provinsi_ktp: string | null;
  kabupaten_kota_ktp: string | null;
  kecamatan_ktp: string | null;
  desa_kelurahan_ktp: string | null;
  provinsi: string | null;
  kabupaten_kota: string | null;
  kecamatan: string | null;
  desa_kelurahan: string | null;
  alamat_usaha: string | null;
  jenis_lokasi_usaha: string | null;
  rt_usaha: string | null;
  rw_usaha: string | null;
  wilayah_operasi: string | null;
  sektor_usaha_id: string | null;
  jenis_usaha_id: string | null;
  jenis_usaha_lainnya: string | null;
  kategori_usaha_id: string | null;
  bentuk_usaha: string | null;
  tahun_mulai_usaha: number | null;
  status_umkm: string | null;
  status_binaan: string | null;
  tanggal_mulai_binaan: string | null;
  petugas_pendamping: string | null;
  jenis_produk: string | null;
  bahan_baku_utama: string | null;
  kegiatan_usaha: string | null;
  pelatihan_pernah_diikuti: string | null;
  pelatihan_diharapkan: string | null;
  modal_sendiri: number | null;
  modal_utang: number | null;
  aset_usaha: number | null;
  omzet_bulanan: number | null;
  omzet_tahunan: number | null;
  tenaga_kerja: number | null;
  tenaga_kerja_laki_laki: number | null;
  tenaga_kerja_perempuan: number | null;
  pemasaran: string | null;
  metode_penjualan: string | null;
  jangkauan_pemasaran: string | null;
  media_sosial: string[] | null;
  marketplace: string[] | null;
  sumber_data: string | null;
  tanggal_pendataan: string | null;
  petugas_pendata: string | null;
  instansi_perujuk: string | null;
  keterangan_sumber_data: string | null;
  keterangan: string | null;
  created_at?: string;
}

interface PelayananHistoryRow {
  id_pelayanan: string;
  tanggal_pelayanan: string | null;
  nib: string | null;
  p_irt: string | null;
  halal: string | null;
  pendampingan: string | null;
  keterangan: string | null;
  no: string | null;
}

const HISTORY_PAGE_SIZE = 15;

export function ProfilUmkmView({
  role,
  onNavigate,
  onEditUmkm,
}: {
  role: UserRole;
  onNavigate: (view: ViewId) => void;
  onEditUmkm: (idUmkm: string) => void;
}) {
  const { showToast } = useToast();
  const { showAlert, confirmAction } = useDialog();

  const [rows, setRows] = useState<UmkmRecord[]>([]);
  const [sektorMap, setSektorMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  // Detail modal state
  const [detailRow, setDetailRow] = useState<UmkmRecord | null>(null);
  const [detailKbli, setDetailKbli] = useState<
    Array<{ kode_kbli: string; nama_kbli: string; versi_kbli: string }>
  >([]);
  const [detailRefs, setDetailRefs] = useState<{
    sektor: string;
    jenis: string;
    kategori: string;
  }>({ sektor: '-', jenis: '-', kategori: '-' });
  const [detailLoading, setDetailLoading] = useState(false);

  // Embedded pelayanan history inside Detail Modal
  const [historyRows, setHistoryRows] = useState<PelayananHistoryRow[]>([]);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyHasNext, setHistoryHasNext] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Inline tambah pelayanan inside Detail Modal
  const [addSvcOpen, setAddSvcOpen] = useState(false);
  const [addSvcDate, setAddSvcDate] = useState(() => todayWIB());
  const [addSvcTypes, setAddSvcTypes] = useState({
    nib: false,
    pirt: false,
    halal: false,
    pendampingan: false,
  });
  const [addSvcKet, setAddSvcKet] = useState('');
  const [addSvcSaving, setAddSvcSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: sekData, error: sekErr }, { data, error }] = await Promise.all([
        supabaseClient.from('ref_sektor_usaha').select('id_sektor, nama_sektor'),
        tpSemua<UmkmRecord>((from, to) =>
          supabaseClient
            .from('master_umkm')
            .select('*')
            .order('created_at', { ascending: false })
            .range(from, to)
        ),
      ]);
      if (sekErr) throw sekErr;
      if (error) throw error;

      const sMap: Record<string, string> = {};
      (sekData || []).forEach((s) => {
        sMap[String(s.id_sektor)] = String(s.nama_sektor);
      });
      setSektorMap(sMap);
      setRows(data || []);
    } catch (err) {
      showToast('Gagal memuat Profil UMKM: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const loadHistory = useCallback(async (idUmkm: string, pageIdx: number) => {
    setHistoryLoading(true);
    try {
      const start = pageIdx * HISTORY_PAGE_SIZE;
      const { data, error } = await supabaseClient
        .from('master_pelayanan')
        .select('id_pelayanan, tanggal_pelayanan, nib, p_irt, halal, pendampingan, keterangan, no')
        .eq('id_umkm', idUmkm)
        .order('tanggal_pelayanan', { ascending: false })
        .order('no', { ascending: false })
        .range(start, start + HISTORY_PAGE_SIZE);

      if (error) throw error;
      const list = (data as PelayananHistoryRow[]) || [];
      setHistoryHasNext(list.length > HISTORY_PAGE_SIZE);
      setHistoryRows(list.slice(0, HISTORY_PAGE_SIZE));
      setHistoryPage(pageIdx);
    } catch (err) {
      showToast('Gagal memuat riwayat pelayanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setHistoryLoading(false);
    }
  }, [showToast]);

  const openDetail = async (row: UmkmRecord) => {
    setDetailRow(row);
    setDetailLoading(true);
    setAddSvcOpen(false);
    setAddSvcDate(todayWIB());
    setAddSvcTypes({ nib: false, pirt: false, halal: false, pendampingan: false });
    setAddSvcKet('');
    setDetailKbli([]);
    setDetailRefs({
      sektor: (row.sektor_usaha_id && sektorMap[row.sektor_usaha_id]) || '-',
      jenis: row.jenis_usaha_lainnya || '-',
      kategori: '-',
    });

    try {
      const [jenisRes, katRes, relKbliRes] = await Promise.all([
        row.jenis_usaha_id
          ? supabaseClient
              .from('ref_jenis_usaha')
              .select('nama_jenis')
              .eq('id_jenis', row.jenis_usaha_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        row.kategori_usaha_id
          ? supabaseClient
              .from('ref_kategori_usaha')
              .select('nama_kategori')
              .eq('id_kategori', row.kategori_usaha_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabaseClient.from('umkm_kbli').select('id_kbli').eq('id_umkm', row.id_umkm),
      ]);

      setDetailRefs({
        sektor: (row.sektor_usaha_id && sektorMap[row.sektor_usaha_id]) || '-',
        jenis:
          (jenisRes.data as { nama_jenis?: string } | null)?.nama_jenis ||
          row.jenis_usaha_lainnya ||
          '-',
        kategori:
          (katRes.data as { nama_kategori?: string } | null)?.nama_kategori || '-',
      });

      const ids = (relKbliRes.data || []).map((k) => k.id_kbli);
      if (ids.length > 0) {
        const { data: refs } = await supabaseClient
          .from('ref_kbli')
          .select('kode_kbli, nama_kbli, versi_kbli')
          .in('id_kbli', ids);
        setDetailKbli(
          (refs as Array<{ kode_kbli: string; nama_kbli: string; versi_kbli: string }>) || []
        );
      }

      await loadHistory(row.id_umkm, 0);
    } catch (err) {
      showToast('Gagal memuat detail UMKM: ' + safeErrorMessage(err), 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveInlineService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailRow || addSvcSaving) return;
    if (!Object.values(addSvcTypes).some(Boolean)) {
      showToast('Pilih minimal satu jenis layanan.', 'warning');
      return;
    }
    if (!addSvcDate) {
      showToast('Tanggal pelayanan wajib diisi.', 'warning');
      return;
    }

    setAddSvcSaving(true);
    try {
      const idMeta = buildPelayananId(addSvcDate);
      const payload = {
        ...idMeta,
        tanggal_pelayanan: addSvcDate,
        provinsi: detailRow.provinsi || null,
        kabupaten_kota: detailRow.kabupaten_kota || null,
        kecamatan: detailRow.kecamatan || null,
        desa_kelurahan: detailRow.desa_kelurahan || null,
        nama_pelaku_usaha: detailRow.nama_pelaku_usaha || null,
        nama_usaha: detailRow.nama_usaha || null,
        nib: addSvcTypes.nib ? 'Ya' : null,
        p_irt: addSvcTypes.pirt ? 'Ya' : null,
        halal: addSvcTypes.halal ? 'Ya' : null,
        pendampingan: addSvcTypes.pendampingan ? 'Ya' : null,
        keterangan: addSvcKet.trim() || null,
        id_umkm: detailRow.id_umkm,
      };
      const { error } = await supabaseClient.from('master_pelayanan').insert(payload);
      if (error) throw error;

      showToast('Pelayanan baru berhasil dicatat untuk UMKM ini.', 'success');
      setAddSvcOpen(false);
      setAddSvcTypes({ nib: false, pirt: false, halal: false, pendampingan: false });
      setAddSvcKet('');
      await loadHistory(detailRow.id_umkm, 0);
    } catch (err) {
      showToast('Gagal mencatat pelayanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setAddSvcSaving(false);
    }
  };

  const handleDelete = async (row: UmkmRecord) => {
    try {
      const { count, error: countErr } = await supabaseClient
        .from('master_pelayanan')
        .select('id_umkm', { count: 'exact', head: true })
        .eq('id_umkm', row.id_umkm);
      if (countErr) throw countErr;

      if ((count || 0) > 0) {
        await showAlert(
          `Profil UMKM "${row.nama_usaha || row.nama_pelaku_usaha}" tidak dapat dihapus karena masih memiliki ${formatAngkaID.format(
            count || 0
          )} riwayat pelayanan.\n\nUntuk menjaga riwayat pelayanan tetap terhubung, silakan ubah Status UMKM menjadi Tidak Aktif melalui menu Edit.`,
          'Penghapusan Ditolak'
        );
        return;
      }

      const ok = await confirmAction({
        title: 'Hapus Profil UMKM',
        message: `ID UMKM: ${row.id_umkm}\nNama Pelaku Usaha: ${row.nama_pelaku_usaha || '-'}\nNama Usaha: ${row.nama_usaha || '-'}\n\nApakah Anda yakin ingin menghapus profil ini secara permanen?`,
        confirmLabel: 'Hapus Permanen',
        danger: true,
      });
      if (!ok) return;

      const { error } = await supabaseClient
        .from('master_umkm')
        .delete()
        .eq('id_umkm', row.id_umkm);
      if (error) throw error;

      showToast('Profil UMKM berhasil dihapus.', 'success');
      await loadData();
    } catch (err) {
      showToast('Gagal menghapus profil UMKM: ' + safeErrorMessage(err), 'error');
    }
  };

  const isPetugas = role === 'petugas';

  const columns: ColumnDef<UmkmRecord>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_, idx) => <span className="font-mono text-xs text-slate-500">{idx + 1}</span>,
      },
      {
        key: 'id_umkm',
        header: 'ID UMKM',
        searchableText: (r) => r.id_umkm,
        render: (r) => (
          <span className="font-mono text-xs font-semibold text-slate-700">{r.id_umkm}</span>
        ),
      },
      {
        key: 'nama_pelaku_usaha',
        header: 'Pelaku Usaha',
        searchableText: (r) => r.nama_pelaku_usaha || '',
        render: (r) => <span className="font-semibold text-slate-900">{r.nama_pelaku_usaha || '-'}</span>,
      },
      {
        key: 'nama_usaha',
        header: 'Nama Usaha',
        searchableText: (r) => r.nama_usaha || '',
        render: (r) => <span className="text-slate-800">{r.nama_usaha || '-'}</span>,
      },
      {
        key: 'kecamatan',
        header: 'Kecamatan',
        filterLabel: 'Kecamatan',
        filterValue: (r) => r.kecamatan || '',
        searchableText: (r) => `${r.kecamatan || ''} ${r.desa_kelurahan || ''}`,
        render: (r) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{r.kecamatan || '-'}</p>
            <p className="text-slate-500">{r.desa_kelurahan || '-'}</p>
          </div>
        ),
      },
      {
        key: 'sektor',
        header: 'Sektor',
        filterLabel: 'Sektor',
        filterValue: (r) => (r.sektor_usaha_id ? sektorMap[r.sektor_usaha_id] || '' : ''),
        searchableText: (r) => (r.sektor_usaha_id ? sektorMap[r.sektor_usaha_id] || '' : ''),
        render: (r) => (
          <span className="text-xs text-slate-700">
            {(r.sektor_usaha_id && sektorMap[r.sektor_usaha_id]) || '-'}
          </span>
        ),
      },
      {
        key: 'status_umkm',
        header: 'Status',
        filterLabel: 'Status UMKM',
        filterValue: (r) => r.status_umkm || '',
        render: (r) => (
          <div className="flex flex-col gap-1 items-start">
            <StatusBadge value={r.status_umkm} />
            <StatusBadge value={r.status_binaan} />
          </div>
        ),
      },
      {
        key: 'no_hp_wa',
        header: 'Kontak',
        searchableText: (r) => r.no_hp_wa || '',
        render: (r) => <span className="text-xs font-mono text-slate-600">{r.no_hp_wa || '-'}</span>,
      },
      {
        key: 'aksi',
        header: 'Aksi',
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openDetail(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
            >
              <Eye className="h-3.5 w-3.5" />
              Detail
            </button>
            {!isPetugas && (
              <>
                <button
                  type="button"
                  onClick={() => onEditUmkm(r.id_umkm)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81]/10 px-2.5 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-[#0F4C81]/20 transition"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(r)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </>
            )}
          </div>
        ),
      },
    ],
    [sektorMap, isPetugas, onEditUmkm]
  );

  const DetailGroup = ({
    title,
    items,
  }: {
    title: string;
    items: Array<[string, React.ReactNode]>;
  }) => (
    <div className="rounded-xl border border-slate-200 overflow-hidden">
      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-600">
        {title}
      </div>
      <div className="divide-y divide-slate-100 bg-white">
        {items.map(([label, val]) => (
          <div key={label} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5 text-sm">
            <span className="text-slate-500 font-medium">{label}</span>
            <span className="sm:col-span-2 text-slate-800 break-words">
              {val === null || val === undefined || val === '' ? '-' : val}
            </span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profil UMKM Terpadu"
        description="Daftar induk profil pelaku usaha dan UMKM yang tercatat dalam database TARAPTI."
        icon={<Store className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => onNavigate('input-profil-umkm')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0B3860] transition shadow-xs"
            >
              <FilePlus2 className="h-4 w-4" />
              Tambah Profil UMKM
            </button>
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Profil Terdaftar</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatAngkaID.format(rows.length)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">UMKM Status Aktif</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {formatAngkaID.format(rows.filter((r) => r.status_umkm === 'Aktif').length)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">UMKM Binaan</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F4C81]">
            {formatAngkaID.format(rows.filter((r) => r.status_binaan === 'Binaan').length)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <DataTable
          data={rows}
          columns={columns}
          keyField={(r) => r.id_umkm}
          loading={loading}
          searchPlaceholder="Cari ID UMKM, nama pelaku, nama usaha, kecamatan, atau HP..."
          emptyMessage="Belum ada profil UMKM dalam database."
        />
      </div>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={detailRow?.nama_usaha || detailRow?.nama_pelaku_usaha || 'Detail Profil UMKM'}
        subtitle={
          detailRow ? `ID UMKM: ${detailRow.id_umkm} · ${detailRow.nama_pelaku_usaha || '-'}` : ''
        }
        maxWidthClass="max-w-4xl"
        footer={
          detailRow && (
            <>
              {!isPetugas && (
                <button
                  type="button"
                  onClick={() => {
                    const id = detailRow.id_umkm;
                    setDetailRow(null);
                    onEditUmkm(id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3860]"
                >
                  <Edit3 className="h-4 w-4" />
                  Edit Profil
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailRow(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup
              </button>
            </>
          )
        }
      >
        {detailRow && (
          <div className="space-y-5">
            <DetailGroup
              title="1. Identitas Pelaku Usaha"
              items={[
                ['Nama Pelaku Usaha', detailRow.nama_pelaku_usaha],
                ['NIK', detailRow.nik],
                [
                  'Tempat, Tanggal Lahir',
                  [detailRow.tempat_lahir, formatTanggalID(detailRow.tanggal_lahir)]
                    .filter((v) => v && v !== '-')
                    .join(', ') || '-',
                ],
                ['Jenis Kelamin', detailRow.jenis_kelamin],
                ['No. HP / WhatsApp', detailRow.no_hp_wa],
                ['Email Pemilik', detailRow.email_pemilik],
                [
                  'Alamat KTP',
                  [
                    detailRow.alamat_ktp,
                    detailRow.rt_ktp ? `RT ${detailRow.rt_ktp}` : null,
                    detailRow.rw_ktp ? `RW ${detailRow.rw_ktp}` : null,
                    detailRow.desa_kelurahan_ktp,
                    detailRow.kecamatan_ktp,
                    detailRow.kabupaten_kota_ktp,
                    detailRow.provinsi_ktp,
                  ]
                    .filter(Boolean)
                    .join(', ') || '-',
                ],
              ]}
            />

            <DetailGroup
              title="2. Identitas dan Lokasi Usaha"
              items={[
                ['Nama Usaha', detailRow.nama_usaha],
                ['Nama Merek Usaha', detailRow.nama_merek_usaha],
                ['Jenis Lokasi Usaha', detailRow.jenis_lokasi_usaha],
                [
                  'Alamat Usaha',
                  [
                    detailRow.alamat_usaha,
                    detailRow.rt_usaha ? `RT ${detailRow.rt_usaha}` : null,
                    detailRow.rw_usaha ? `RW ${detailRow.rw_usaha}` : null,
                    detailRow.desa_kelurahan,
                    detailRow.kecamatan,
                    detailRow.kabupaten_kota,
                    detailRow.provinsi,
                  ]
                    .filter(Boolean)
                    .join(', ') || '-',
                ],
                ['Wilayah Operasi', detailRow.wilayah_operasi],
              ]}
            />

            <DetailGroup
              title="3. Klasifikasi Usaha & KBLI"
              items={[
                ['Sektor Usaha', detailLoading ? 'Memuat...' : detailRefs.sektor],
                ['Jenis Usaha', detailLoading ? 'Memuat...' : detailRefs.jenis],
                ['Kategori Usaha', detailLoading ? 'Memuat...' : detailRefs.kategori],
                ['Bentuk Usaha', detailRow.bentuk_usaha],
                ['Tahun Mulai Usaha', detailRow.tahun_mulai_usaha],
                [
                  'Kode KBLI',
                  detailKbli.length > 0 ? (
                    <ul className="space-y-1">
                      {detailKbli.map((k) => (
                        <li key={k.kode_kbli} className="text-xs">
                          <span className="font-mono font-bold text-[#0F4C81]">
                            {k.kode_kbli}
                          </span>{' '}
                          — {k.nama_kbli} ({k.versi_kbli})
                        </li>
                      ))}
                    </ul>
                  ) : (
                    'Belum ada kode KBLI'
                  ),
                ],
              ]}
            />

            <DetailGroup
              title="4. Status dan Pembinaan"
              items={[
                ['Status UMKM', <StatusBadge key="su" value={detailRow.status_umkm} />],
                ['Status Binaan', <StatusBadge key="sb" value={detailRow.status_binaan} />],
                ['Tanggal Mulai Binaan', formatTanggalID(detailRow.tanggal_mulai_binaan)],
                ['Petugas Pendamping', detailRow.petugas_pendamping],
              ]}
            />

            <DetailGroup
              title="5. Produk, Kegiatan & Pelatihan"
              items={[
                ['Produk Dihasilkan/Dijual', detailRow.jenis_produk],
                ['Bahan Baku Utama', detailRow.bahan_baku_utama],
                ['Kegiatan Usaha', detailRow.kegiatan_usaha],
                ['Pelatihan Pernah Diikuti', detailRow.pelatihan_pernah_diikuti],
                ['Pelatihan Diharapkan', detailRow.pelatihan_diharapkan],
              ]}
            />

            <DetailGroup
              title="6. Modal, Aset, Omzet, dan Tenaga Kerja"
              items={[
                ['Modal Sendiri', formatRupiahDisplay(detailRow.modal_sendiri)],
                ['Modal Utang', formatRupiahDisplay(detailRow.modal_utang)],
                ['Aset Usaha', formatRupiahDisplay(detailRow.aset_usaha)],
                ['Omzet Bulanan', formatRupiahDisplay(detailRow.omzet_bulanan)],
                ['Omzet Tahunan', formatRupiahDisplay(detailRow.omzet_tahunan)],
                [
                  'Tenaga Kerja',
                  `${detailRow.tenaga_kerja ?? '-'} orang (L: ${
                    detailRow.tenaga_kerja_laki_laki ?? 0
                  }, P: ${detailRow.tenaga_kerja_perempuan ?? 0})`,
                ],
              ]}
            />

            <DetailGroup
              title="7. Pemasaran dan Media Penjualan"
              items={[
                ['Pemasaran', detailRow.pemasaran],
                ['Metode Penjualan', detailRow.metode_penjualan],
                ['Jangkauan Pemasaran', detailRow.jangkauan_pemasaran],
                [
                  'Media Sosial',
                  Array.isArray(detailRow.media_sosial) && detailRow.media_sosial.length > 0
                    ? detailRow.media_sosial.join(', ')
                    : '-',
                ],
                [
                  'Marketplace',
                  Array.isArray(detailRow.marketplace) && detailRow.marketplace.length > 0
                    ? detailRow.marketplace.join(', ')
                    : '-',
                ],
              ]}
            />

            <DetailGroup
              title="8. Sumber Pendataan dan Petugas"
              items={[
                ['Sumber Data', detailRow.sumber_data],
                ['Tanggal Pendataan', formatTanggalID(detailRow.tanggal_pendataan)],
                ['Petugas Pendata', detailRow.petugas_pendata],
                ['Instansi Perujuk', detailRow.instansi_perujuk],
                ['Keterangan Sumber Data', detailRow.keterangan_sumber_data],
                ['Keterangan Tambahan', detailRow.keterangan],
              ]}
            />

            {/* 9. Embedded Riwayat Pelayanan */}
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    9. Riwayat Pelayanan
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Catatan layanan yang pernah diterima oleh UMKM ini
                  </p>
                </div>
                {!isPetugas && role !== 'tanpa' && (
                  <button
                    type="button"
                    onClick={() => setAddSvcOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5A54] transition"
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" />
                    {addSvcOpen ? 'Tutup Form Pelayanan' : 'Tambah Pelayanan'}
                  </button>
                )}
              </div>

              {addSvcOpen && !isPetugas && (
                <form
                  onSubmit={handleSaveInlineService}
                  className="bg-teal-50/50 border-b border-teal-200 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="text-xs font-semibold text-slate-700">
                      Tanggal Pelayanan
                      <input
                        type="date"
                        required
                        value={addSvcDate}
                        onChange={(e) => setAddSvcDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </label>
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-1.5">Jenis Layanan</p>
                      <div className="flex flex-wrap gap-3 text-xs">
                        {(
                          [
                            ['nib', 'NIB'],
                            ['pirt', 'P-IRT'],
                            ['halal', 'Halal'],
                            ['pendampingan', 'Pendampingan'],
                          ] as const
                        ).map(([k, lbl]) => (
                          <label key={k} className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={addSvcTypes[k]}
                              onChange={(e) =>
                                setAddSvcTypes((prev) => ({
                                  ...prev,
                                  [k]: e.target.checked,
                                }))
                              }
                            />
                            <span>{lbl}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Keterangan
                    <textarea
                      rows={2}
                      value={addSvcKet}
                      onChange={(e) => setAddSvcKet(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={addSvcSaving}
                      className="rounded-lg bg-[#0F766E] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#0B5A54] disabled:opacity-50"
                    >
                      {addSvcSaving ? 'Menyimpan...' : 'Simpan Pelayanan'}
                    </button>
                  </div>
                </form>
              )}

              <div className="p-4 bg-white">
                {historyLoading ? (
                  <p className="text-xs text-slate-500">Memuat riwayat pelayanan...</p>
                ) : historyRows.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada riwayat pelayanan tercatat.</p>
                ) : (
                  <div className="space-y-3">
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="min-w-full text-xs">
                        <thead className="bg-slate-50 text-left text-slate-600">
                          <tr>
                            <th className="px-3 py-2 font-bold">Tanggal</th>
                            <th className="px-3 py-2 font-bold">ID Pelayanan</th>
                            <th className="px-3 py-2 font-bold">Layanan</th>
                            <th className="px-3 py-2 font-bold">Keterangan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {historyRows.map((h) => {
                            const layanan = [
                              h.nib === 'Ya' ? 'NIB' : null,
                              h.p_irt === 'Ya' ? 'P-IRT' : null,
                              h.halal === 'Ya' ? 'Halal' : null,
                              h.pendampingan === 'Ya' ? 'Pendampingan' : null,
                            ]
                              .filter(Boolean)
                              .join(', ');
                            return (
                              <tr key={h.id_pelayanan}>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {formatTanggalID(h.tanggal_pelayanan)}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px]">{h.id_pelayanan}</td>
                                <td className="px-3 py-2 font-semibold text-[#0F4C81]">
                                  {layanan || '-'}
                                </td>
                                <td className="px-3 py-2 text-slate-600">{h.keterangan || '-'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Halaman {historyPage + 1}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={historyPage === 0 || historyLoading}
                          onClick={() => loadHistory(detailRow.id_umkm, historyPage - 1)}
                          className="rounded-lg border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
                        >
                          Sebelumnya
                        </button>
                        <button
                          type="button"
                          disabled={!historyHasNext || historyLoading}
                          onClick={() => loadHistory(detailRow.id_umkm, historyPage + 1)}
                          className="rounded-lg border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
                        >
                          Berikutnya
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
