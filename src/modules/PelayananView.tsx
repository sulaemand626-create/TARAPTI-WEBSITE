import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Edit3,
  Eye,
  FilePlus2,
  RefreshCw,
  Save,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import { ViewId } from '../lib/constants';
import {
  buildPelayananId,
  formatAngkaID,
  formatTanggalID,
  formatTanggalInput,
  parseTanggalPelayanan,
  todayWIB,
} from '../lib/formatters';
import { UserRole } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { useToast } from '../components/ui/ToastProvider';

interface PelayananRow {
  no: string | number | null;
  id_pelayanan: string;
  tanggal_pelayanan: string | null;
  tahun: string | number | null;
  bulan: string | number | null;
  provinsi: string | null;
  kabupaten_kota: string | null;
  kecamatan: string | null;
  desa_kelurahan: string | null;
  nama_pelaku_usaha: string | null;
  nama_usaha: string | null;
  nib: string | null;
  p_irt: string | null;
  halal: string | null;
  pendampingan: string | null;
  keterangan: string | null;
  update_terakhir: string | null;
  id_umkm: string | null;
}

interface UmkmLookup {
  id_umkm: string;
  nama_pelaku_usaha: string | null;
  nama_usaha: string | null;
  provinsi: string | null;
  kabupaten_kota: string | null;
  kecamatan: string | null;
  desa_kelurahan: string | null;
}

export function PelayananView({
  mode,
  role,
  onNavigate,
}: {
  mode: 'data' | 'input';
  role: UserRole;
  onNavigate: (view: ViewId) => void;
}) {
  const { showToast } = useToast();
  const isPetugas = role === 'petugas';

  // Data state
  const [rows, setRows] = useState<PelayananRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Detail & Edit modal state
  const [detailRow, setDetailRow] = useState<PelayananRow | null>(null);
  const [detailWilayahExtra, setDetailWilayahExtra] = useState<{
    provinsi: string;
    kabupaten_kota: string;
  } | null>(null);
  const [editRow, setEditRow] = useState<PelayananRow | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editServices, setEditServices] = useState({
    nib: false,
    pirt: false,
    halal: false,
    pendampingan: false,
  });
  const [editKet, setEditKet] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Input mode state
  const [umkmList, setUmkmList] = useState<UmkmLookup[]>([]);
  const [loadingUmkm, setLoadingUmkm] = useState(false);
  const [selectedUmkmId, setSelectedUmkmId] = useState('');
  const [inputDate, setInputDate] = useState(() => todayWIB());
  const [inputServices, setInputServices] = useState({
    nib: false,
    pirt: false,
    halal: false,
    pendampingan: false,
  });
  const [inputKet, setInputKet] = useState('');
  const [inputSaving, setInputSaving] = useState(false);

  const loadPelayanan = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await tpSemua<PelayananRow>((from, to) =>
        supabaseClient
          .from('master_pelayanan')
          .select(
            'no, id_pelayanan, tanggal_pelayanan, tahun, bulan, provinsi, kabupaten_kota, kecamatan, desa_kelurahan, nama_pelaku_usaha, nama_usaha, nib, p_irt, halal, pendampingan, keterangan, update_terakhir, id_umkm'
          )
          .order('no', { ascending: false })
          .range(from, to)
      );
      if (error) throw error;
      setRows(data || []);
    } catch (err) {
      showToast('Gagal memuat data pelayanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadUmkmOptions = useCallback(async () => {
    setLoadingUmkm(true);
    try {
      const { data, error } = await tpSemua<UmkmLookup>((from, to) =>
        supabaseClient
          .from('master_umkm')
          .select(
            'id_umkm, nama_pelaku_usaha, nama_usaha, provinsi, kabupaten_kota, kecamatan, desa_kelurahan'
          )
          .order('nama_usaha', { ascending: true })
          .range(from, to)
      );
      if (error) throw error;
      setUmkmList(data || []);
    } catch (err) {
      showToast('Gagal memuat daftar UMKM: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoadingUmkm(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (mode === 'data') {
      loadPelayanan();
    } else if (!isPetugas) {
      loadUmkmOptions();
    }
  }, [mode, isPetugas, loadPelayanan, loadUmkmOptions]);

  const openDetail = async (r: PelayananRow) => {
    setDetailRow(r);
    setDetailWilayahExtra(null);
    if ((!r.provinsi || !r.kabupaten_kota) && r.id_umkm) {
      const { data } = await supabaseClient
        .from('master_umkm')
        .select('provinsi, kabupaten_kota')
        .eq('id_umkm', r.id_umkm)
        .maybeSingle();
      if (data) {
        setDetailWilayahExtra({
          provinsi: data.provinsi || '-',
          kabupaten_kota: data.kabupaten_kota || '-',
        });
      }
    }
  };

  const openEdit = (r: PelayananRow) => {
    setEditRow(r);
    setEditDate(formatTanggalInput(r.tanggal_pelayanan) || todayWIB());
    setEditServices({
      nib: r.nib === 'Ya',
      pirt: r.p_irt === 'Ya',
      halal: r.halal === 'Ya',
      pendampingan: r.pendampingan === 'Ya',
    });
    setEditKet(r.keterangan || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow || editSaving) return;
    if (!Object.values(editServices).some(Boolean)) {
      showToast('Pilih minimal satu jenis layanan.', 'warning');
      return;
    }
    const parsed = parseTanggalPelayanan(editDate);
    if (!editDate || !parsed) {
      showToast('Tanggal pelayanan tidak valid.', 'warning');
      return;
    }

    setEditSaving(true);
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const updateStamp = `${pad(now.getDate())}/${pad(
        now.getMonth() + 1
      )}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(
        now.getSeconds()
      )}`;

      let query = supabaseClient
        .from('master_pelayanan')
        .update({
          tanggal_pelayanan: editDate,
          tahun: String(parsed.tahun),
          bulan: pad(parsed.bulan),
          nib: editServices.nib ? 'Ya' : null,
          p_irt: editServices.pirt ? 'Ya' : null,
          halal: editServices.halal ? 'Ya' : null,
          pendampingan: editServices.pendampingan ? 'Ya' : null,
          keterangan: editKet.trim() || null,
          update_terakhir: updateStamp,
        })
        .eq('id_pelayanan', editRow.id_pelayanan);

      if (editRow.no !== null && editRow.no !== undefined && String(editRow.no).trim() !== '') {
        query = query.eq('no', editRow.no);
      }

      const { error } = await query;
      if (error) throw error;

      showToast('Catatan pelayanan berhasil diperbarui.', 'success');
      setEditRow(null);
      await loadPelayanan();
    } catch (err) {
      showToast('Gagal memperbarui pelayanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const selectedUmkm = useMemo(
    () => umkmList.find((u) => u.id_umkm === selectedUmkmId) || null,
    [umkmList, selectedUmkmId]
  );

  const umkmSelectOptions = useMemo(
    () =>
      umkmList.map((u) => ({
        value: u.id_umkm,
        label: `${u.nama_usaha || 'Tanpa Nama Usaha'} — ${u.nama_pelaku_usaha || '-'}`,
        sublabel: `${u.id_umkm} · ${u.kecamatan || '-'}, ${u.desa_kelurahan || '-'}`,
      })),
    [umkmList]
  );

  const handleCreatePelayanan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inputSaving || isPetugas || role === 'tanpa') return;
    if (!selectedUmkm) {
      showToast('Pilih UMKM terlebih dahulu.', 'warning');
      return;
    }
    if (!Object.values(inputServices).some(Boolean)) {
      showToast('Pilih minimal satu layanan yang diberikan.', 'warning');
      return;
    }
    if (!inputDate) {
      showToast('Tanggal pelayanan wajib diisi.', 'warning');
      return;
    }

    setInputSaving(true);
    try {
      const idMeta = buildPelayananId(inputDate);
      const { error } = await supabaseClient.from('master_pelayanan').insert({
        ...idMeta,
        tanggal_pelayanan: inputDate,
        provinsi: selectedUmkm.provinsi || null,
        kabupaten_kota: selectedUmkm.kabupaten_kota || null,
        kecamatan: selectedUmkm.kecamatan || null,
        desa_kelurahan: selectedUmkm.desa_kelurahan || null,
        nama_pelaku_usaha: selectedUmkm.nama_pelaku_usaha || null,
        nama_usaha: selectedUmkm.nama_usaha || null,
        nib: inputServices.nib ? 'Ya' : null,
        p_irt: inputServices.pirt ? 'Ya' : null,
        halal: inputServices.halal ? 'Ya' : null,
        pendampingan: inputServices.pendampingan ? 'Ya' : null,
        keterangan: inputKet.trim() || null,
        id_umkm: selectedUmkm.id_umkm,
      });
      if (error) throw error;

      showToast(`Pelayanan ${idMeta.id_pelayanan} berhasil disimpan.`, 'success');
      setSelectedUmkmId('');
      setInputDate(todayWIB());
      setInputServices({ nib: false, pirt: false, halal: false, pendampingan: false });
      setInputKet('');
    } catch (err) {
      showToast('Gagal menyimpan pelayanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setInputSaving(false);
    }
  };

  const columns: ColumnDef<PelayananRow>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_, idx) => <span className="font-mono text-xs text-slate-500">{idx + 1}</span>,
      },
      {
        key: 'id_pelayanan',
        header: 'ID Pelayanan',
        searchableText: (r) => r.id_pelayanan,
        render: (r) => (
          <span className="font-mono text-xs font-semibold text-slate-700">{r.id_pelayanan}</span>
        ),
      },
      {
        key: 'tanggal_pelayanan',
        header: 'Tanggal',
        searchableText: (r) => r.tanggal_pelayanan || '',
        render: (r) => (
          <span className="text-xs whitespace-nowrap">{formatTanggalID(r.tanggal_pelayanan)}</span>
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
        render: (r) => <span>{r.nama_usaha || '-'}</span>,
      },
      {
        key: 'kecamatan',
        header: 'Wilayah',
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
        key: 'layanan',
        header: 'Layanan',
        searchableText: (r) =>
          [
            r.nib === 'Ya' ? 'NIB' : '',
            r.p_irt === 'Ya' ? 'P-IRT' : '',
            r.halal === 'Ya' ? 'Halal' : '',
            r.pendampingan === 'Ya' ? 'Pendampingan' : '',
          ].join(' '),
        render: (r) => (
          <div className="flex flex-wrap gap-1">
            {r.nib === 'Ya' && <StatusBadge value="NIB" />}
            {r.p_irt === 'Ya' && <StatusBadge value="P-IRT" />}
            {r.halal === 'Ya' && <StatusBadge value="Halal" />}
            {r.pendampingan === 'Ya' && <StatusBadge value="Pendampingan" />}
            {r.nib !== 'Ya' &&
              r.p_irt !== 'Ya' &&
              r.halal !== 'Ya' &&
              r.pendampingan !== 'Ya' && <span className="text-slate-400">-</span>}
          </div>
        ),
      },
      {
        key: 'keterangan',
        header: 'Keterangan',
        searchableText: (r) => r.keterangan || '',
        render: (r) => (
          <span className="text-xs text-slate-600 line-clamp-2 max-w-[220px]">
            {r.keterangan || '-'}
          </span>
        ),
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
              <button
                type="button"
                onClick={() => openEdit(r)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81]/10 px-2.5 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-[#0F4C81]/20 transition"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Ubah
              </button>
            )}
          </div>
        ),
      },
    ],
    [isPetugas]
  );

  if (mode === 'input') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Input Pelayanan UMKM"
          description="Catat layanan baru (NIB, P-IRT, Halal, Pendampingan) untuk UMKM yang sudah terdaftar pada Profil UMKM."
          icon={<FilePlus2 className="h-5 w-5" />}
          actions={
            <button
              type="button"
              onClick={() => onNavigate('data-umkm')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Lihat Data Pelayanan
            </button>
          }
        />

        <form
          onSubmit={handleCreatePelayanan}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5 max-w-3xl"
        >
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Pilih Profil UMKM <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              options={umkmSelectOptions}
              value={selectedUmkmId}
              onChange={setSelectedUmkmId}
              disabled={loadingUmkm}
              placeholder={
                loadingUmkm ? 'Memuat daftar UMKM...' : 'Cari nama usaha, pelaku, atau ID UMKM...'
              }
            />
          </div>

          {selectedUmkm && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-sky-200 bg-sky-50/50 p-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Pelaku Usaha</p>
                <p className="font-bold text-slate-900">{selectedUmkm.nama_pelaku_usaha || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Nama Usaha</p>
                <p className="font-bold text-slate-900">{selectedUmkm.nama_usaha || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Kecamatan</p>
                <p className="font-medium text-slate-800">{selectedUmkm.kecamatan || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Desa/Kelurahan</p>
                <p className="font-medium text-slate-800">{selectedUmkm.desa_kelurahan || '-'}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-sm font-semibold text-slate-800">
              Tanggal Pelayanan <span className="text-rose-500">*</span>
              <input
                type="date"
                required
                value={inputDate}
                onChange={(e) => setInputDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
              />
            </label>

            <div>
              <p className="text-sm font-semibold text-slate-800 mb-2">
                Jenis Layanan Diberikan <span className="text-rose-500">*</span>
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-sm">
                {(
                  [
                    ['nib', 'NIB'],
                    ['pirt', 'P-IRT'],
                    ['halal', 'Sertifikat Halal'],
                    ['pendampingan', 'Pendampingan'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label
                    key={k}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 cursor-pointer transition ${
                      inputServices[k]
                        ? 'border-[#0F4C81] bg-[#0F4C81]/5 font-semibold text-[#0F4C81]'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={inputServices[k]}
                      onChange={(e) =>
                        setInputServices((prev) => ({ ...prev, [k]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#0F4C81]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <label className="block text-sm font-semibold text-slate-800">
            Keterangan Pelayanan
            <textarea
              rows={3}
              value={inputKet}
              onChange={(e) => setInputKet(e.target.value)}
              placeholder="Catatan tambahan terkait layanan..."
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="submit"
              disabled={inputSaving || isPetugas}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F4C81] to-[#0F766E] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              <Save className="h-4 w-4" />
              {inputSaving ? 'Menyimpan...' : 'Simpan Pelayanan'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Pelayanan UMKM"
        description="Seluruh catatan pelayanan NIB, P-IRT, Sertifikat Halal, dan Pendampingan yang tercatat di TARAPTI."
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadPelayanan}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            {!isPetugas && (
              <button
                type="button"
                onClick={() => onNavigate('input-umkm')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0B3860] transition"
              >
                <FilePlus2 className="h-4 w-4" />
                Input Pelayanan Baru
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Pelayanan</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {formatAngkaID.format(rows.length)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">NIB</p>
          <p className="mt-1 text-xl font-extrabold text-[#0F4C81]">
            {formatAngkaID.format(rows.filter((r) => r.nib === 'Ya').length)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">P-IRT</p>
          <p className="mt-1 text-xl font-extrabold text-teal-700">
            {formatAngkaID.format(rows.filter((r) => r.p_irt === 'Ya').length)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Halal</p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700">
            {formatAngkaID.format(rows.filter((r) => r.halal === 'Ya').length)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Pendampingan</p>
          <p className="mt-1 text-xl font-extrabold text-amber-700">
            {formatAngkaID.format(rows.filter((r) => r.pendampingan === 'Ya').length)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <DataTable
          data={rows}
          columns={columns}
          keyField={(r, i) => `${r.id_pelayanan}-${r.no ?? i}`}
          loading={loading}
          searchPlaceholder="Cari ID pelayanan, nama pelaku, nama usaha, kecamatan..."
          emptyMessage="Belum ada data pelayanan UMKM."
        />
      </div>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title="Detail Pelayanan UMKM"
        subtitle={detailRow ? `ID: ${detailRow.id_pelayanan}` : ''}
        maxWidthClass="max-w-2xl"
        footer={
          detailRow && (
            <>
              {!isPetugas && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailRow;
                    setDetailRow(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3860]"
                >
                  <Edit3 className="h-4 w-4" />
                  Ubah Catatan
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
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {[
              ['ID Pelayanan', detailRow.id_pelayanan],
              ['ID UMKM', detailRow.id_umkm || '-'],
              ['Tanggal Pelayanan', formatTanggalID(detailRow.tanggal_pelayanan)],
              ['Nama Pelaku Usaha', detailRow.nama_pelaku_usaha || '-'],
              ['Nama Usaha', detailRow.nama_usaha || '-'],
              ['Provinsi', detailRow.provinsi || detailWilayahExtra?.provinsi || '-'],
              [
                'Kabupaten/Kota',
                detailRow.kabupaten_kota || detailWilayahExtra?.kabupaten_kota || '-',
              ],
              ['Kecamatan', detailRow.kecamatan || '-'],
              ['Desa/Kelurahan', detailRow.desa_kelurahan || '-'],
              [
                'Jenis Layanan',
                [
                  detailRow.nib === 'Ya' ? 'NIB' : null,
                  detailRow.p_irt === 'Ya' ? 'P-IRT' : null,
                  detailRow.halal === 'Ya' ? 'Halal' : null,
                  detailRow.pendampingan === 'Ya' ? 'Pendampingan' : null,
                ]
                  .filter(Boolean)
                  .join(', ') || '-',
              ],
              ['Keterangan', detailRow.keterangan || '-'],
              ['Pembaruan Terakhir', detailRow.update_terakhir || '-'],
            ].map(([lbl, val]) => (
              <div key={String(lbl)} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5 text-sm">
                <span className="font-medium text-slate-500">{lbl}</span>
                <span className="sm:col-span-2 text-slate-800 break-words">{val}</span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editRow)}
        onClose={() => setEditRow(null)}
        title="Ubah Catatan Pelayanan"
        subtitle={
          editRow
            ? `${editRow.nama_usaha || editRow.nama_pelaku_usaha || '-'} (${editRow.id_pelayanan})`
            : ''
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            Tanggal Pelayanan
            <input
              type="date"
              required
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </label>

          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Jenis Layanan</p>
            <div className="grid grid-cols-2 gap-2.5 text-sm">
              {(
                [
                  ['nib', 'NIB'],
                  ['pirt', 'P-IRT'],
                  ['halal', 'Halal'],
                  ['pendampingan', 'Pendampingan'],
                ] as const
              ).map(([k, lbl]) => (
                <label
                  key={k}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={editServices[k]}
                    onChange={(e) =>
                      setEditServices((prev) => ({ ...prev, [k]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#0F4C81]"
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            Keterangan
            <textarea
              rows={3}
              value={editKet}
              onChange={(e) => setEditKet(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditRow(null)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={editSaving}
              className="rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
            >
              {editSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
