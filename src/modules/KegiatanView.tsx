import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  FileText,
  Image as ImageIcon,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import {
  buildKopSuratHtml,
  escapeHtml,
  formatAngkaID,
  formatFileSize,
  formatInputRibuan,
  formatRupiahDisplay,
  formatTanggalID,
  formatTanggalInput,
  parseInputRibuan,
  printHtmlA4,
  terbilang,
} from '../lib/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { DocumentPreviewModal, PreviewDocState } from '../components/ui/DocumentPreviewModal';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

interface KegiatanRow {
  id: string;
  kode_kegiatan: string | null;
  nama_kegiatan: string;
  jenis_kegiatan: string;
  tanggal_kegiatan: string;
  lokasi: string | null;
  penyelenggara: string | null;
  status_kegiatan: string | null;
  keterangan: string | null;
  dibuat?: string;
}

interface KegiatanPesertaRow {
  id: string;
  id_kegiatan: string;
  id_umkm: string;
  produk: string | null;
  master_umkm?: {
    nama_usaha: string | null;
    nama_pelaku_usaha: string | null;
    kecamatan: string | null;
  } | null;
}

interface KegiatanHasilRow {
  id?: string;
  id_kegiatan: string;
  ringkasan: string | null;
  total_penjualan: number | null;
  calon_mitra: string | null;
  tindak_lanjut: string | null;
}

interface KegiatanDokRow {
  id: string;
  id_kegiatan: string;
  nama_file: string;
  mime: string;
  ukuran: number;
  isi_base64: string;
  keterangan: string | null;
  dibuat?: string;
}

interface UmkmChoice {
  id_umkm: string;
  nama_usaha: string | null;
  nama_pelaku_usaha: string | null;
  kecamatan: string | null;
}

const JENIS_KEGIATAN = ['Bazar', 'Pameran', 'Temu Usaha', 'Promosi', 'Lainnya'];
const STATUS_KEGIATAN = ['Direncanakan', 'Berjalan', 'Selesai', 'Dibatalkan'];
const PAGE_SIZE = 25;

export function KegiatanView() {
  const { showToast } = useToast();
  const { confirmAction, promptInput } = useDialog();

  const [rows, setRows] = useState<KegiatanRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [umkmList, setUmkmList] = useState<UmkmChoice[]>([]);

  // Filter state
  const [filterKata, setFilterKata] = useState('');
  const [filterMulai, setFilterMulai] = useState('');
  const [filterAkhir, setFilterAkhir] = useState('');
  const [filterJenis, setFilterJenis] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Form Create/Edit Kegiatan
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    kode_kegiatan: '',
    nama_kegiatan: '',
    jenis_kegiatan: '',
    tanggal_kegiatan: '',
    lokasi: '',
    penyelenggara: '',
    status_kegiatan: 'Direncanakan',
    keterangan: '',
  });
  const [savingForm, setSavingForm] = useState(false);

  // Selected Kegiatan for Detail / Peserta / Hasil / Dokumentasi
  const [activeRow, setActiveRow] = useState<KegiatanRow | null>(null);
  const [modalTab, setModalTab] = useState<'peserta' | 'hasil' | 'dok'>('peserta');

  const [pesertaList, setPesertaList] = useState<KegiatanPesertaRow[]>([]);
  const [addUmkmId, setAddUmkmId] = useState('');
  const [addProduk, setAddProduk] = useState('');
  const [savingPeserta, setSavingPeserta] = useState(false);

  const [hasilForm, setHasilForm] = useState({
    ringkasan: '',
    total_penjualan: '',
    calon_mitra: '',
    tindak_lanjut: '',
  });
  const [hasilEditing, setHasilEditing] = useState(false);
  const [hasilDirty, setHasilDirty] = useState(false);
  const [savingHasil, setSavingHasil] = useState(false);

  const [dokList, setDokList] = useState<KegiatanDokRow[]>([]);
  const [dokFile, setDokFile] = useState<File | null>(null);
  const [dokKet, setDokKet] = useState('');
  const [uploadingDok, setUploadingDok] = useState(false);
  const [loadingPanel, setLoadingPanel] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);

  const loadList = useCallback(
    async (pageIdx: number) => {
      setLoading(true);
      try {
        const start = pageIdx * PAGE_SIZE;
        let q = supabaseClient
          .from('kegiatan_umkm')
          .select('*', { count: 'exact' })
          .order('tanggal_kegiatan', { ascending: false })
          .order('dibuat', { ascending: false })
          .range(start, start + PAGE_SIZE - 1);

        const k = filterKata.trim().replace(/[,%()]/g, ' ');
        if (k) q = q.or(`nama_kegiatan.ilike.%${k}%,kode_kegiatan.ilike.%${k}%`);
        if (filterMulai) q = q.gte('tanggal_kegiatan', filterMulai);
        if (filterAkhir) q = q.lte('tanggal_kegiatan', filterAkhir);
        if (filterJenis) q = q.eq('jenis_kegiatan', filterJenis);
        if (filterStatus === 'tanpa-status') q = q.is('status_kegiatan', null);
        else if (filterStatus) q = q.eq('status_kegiatan', filterStatus);

        const { data, count, error } = await q;
        if (error) throw error;
        setRows((data as KegiatanRow[]) || []);
        setTotalCount(count ?? 0);
        setPage(pageIdx);
      } catch (err) {
        showToast('Gagal memuat daftar kegiatan: ' + safeErrorMessage(err), 'error');
      } finally {
        setLoading(false);
      }
    },
    [filterKata, filterMulai, filterAkhir, filterJenis, filterStatus, showToast]
  );

  useEffect(() => {
    loadList(0);
    tpSemua<UmkmChoice>((f, t) =>
      supabaseClient
        .from('master_umkm')
        .select('id_umkm, nama_usaha, nama_pelaku_usaha, kecamatan')
        .order('nama_usaha')
        .range(f, t)
    ).then(({ data }) => {
      if (data) setUmkmList(data);
    });
  }, [loadList]);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      kode_kegiatan: '',
      nama_kegiatan: '',
      jenis_kegiatan: '',
      tanggal_kegiatan: '',
      lokasi: '',
      penyelenggara: '',
      status_kegiatan: 'Direncanakan',
      keterangan: '',
    });
  };

  const handleSaveKegiatan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingForm) return;
    if (!form.nama_kegiatan.trim() || !form.jenis_kegiatan || !form.tanggal_kegiatan) {
      showToast('Nama, jenis, dan tanggal kegiatan wajib diisi.', 'warning');
      return;
    }

    setSavingForm(true);
    try {
      const payload = {
        kode_kegiatan: form.kode_kegiatan.trim() || null,
        nama_kegiatan: form.nama_kegiatan.trim(),
        jenis_kegiatan: form.jenis_kegiatan,
        tanggal_kegiatan: form.tanggal_kegiatan,
        lokasi: form.lokasi.trim() || null,
        penyelenggara: form.penyelenggara.trim() || null,
        status_kegiatan: form.status_kegiatan || null,
        keterangan: form.keterangan.trim() || null,
      };

      const { error } = editingId
        ? await supabaseClient.from('kegiatan_umkm').update(payload).eq('id', editingId)
        : await supabaseClient.from('kegiatan_umkm').insert(payload);

      if (error) {
        if (error.code === '23505') {
          throw new Error('Kode kegiatan tersebut sudah digunakan. Gunakan kode lain.');
        }
        throw error;
      }

      showToast(editingId ? 'Kegiatan diperbarui.' : 'Kegiatan baru disimpan.', 'success');
      resetForm();
      await loadList(0);
    } catch (err) {
      showToast('Gagal menyimpan kegiatan: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const openPanel = async (row: KegiatanRow, targetTab: 'peserta' | 'hasil' | 'dok') => {
    setActiveRow(row);
    setModalTab(targetTab);
    setLoadingPanel(true);
    setHasilDirty(false);
    setHasilEditing(false);
    try {
      const [pRes, hRes, dRes] = await Promise.all([
        supabaseClient
          .from('kegiatan_umkm_peserta')
          .select('id, id_kegiatan, id_umkm, produk, master_umkm (nama_usaha, nama_pelaku_usaha, kecamatan)')
          .eq('id_kegiatan', row.id),
        supabaseClient
          .from('kegiatan_umkm_hasil')
          .select('*')
          .eq('id_kegiatan', row.id)
          .maybeSingle(),
        supabaseClient
          .from('kegiatan_umkm_dokumentasi')
          .select('*')
          .eq('id_kegiatan', row.id)
          .order('dibuat', { ascending: false }),
      ]);

      if (pRes.error) throw pRes.error;
      if (hRes.error) throw hRes.error;
      if (dRes.error) throw dRes.error;

      setPesertaList((pRes.data as unknown as KegiatanPesertaRow[]) || []);
      const hasil = hRes.data as KegiatanHasilRow | null;
      setHasilForm({
        ringkasan: hasil?.ringkasan || '',
        total_penjualan:
          hasil?.total_penjualan != null
            ? formatAngkaID.format(Number(hasil.total_penjualan))
            : '',
        calon_mitra: hasil?.calon_mitra || '',
        tindak_lanjut: hasil?.tindak_lanjut || '',
      });
      setHasilEditing(!hasil);
      setDokList((dRes.data as KegiatanDokRow[]) || []);
    } catch (err) {
      showToast('Gagal memuat rincian kegiatan: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoadingPanel(false);
    }
  };

  const handleAddPeserta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow || !addUmkmId || savingPeserta) return;
    if (pesertaList.some((p) => p.id_umkm === addUmkmId)) {
      showToast('UMKM ini sudah terdaftar pada kegiatan.', 'warning');
      return;
    }
    setSavingPeserta(true);
    try {
      const { error } = await supabaseClient.from('kegiatan_umkm_peserta').insert({
        id_kegiatan: activeRow.id,
        id_umkm: addUmkmId,
        produk: addProduk.trim() || null,
      });
      if (error) throw error;
      showToast('Peserta UMKM ditambahkan.', 'success');
      setAddUmkmId('');
      setAddProduk('');
      await openPanel(activeRow, 'peserta');
    } catch (err) {
      showToast('Gagal menambah peserta: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingPeserta(false);
    }
  };

  const handleEditProdukPeserta = async (p: KegiatanPesertaRow) => {
    const val = await promptInput({
      title: 'Ubah Produk / Catatan Peserta',
      message: `Produk yang ditampilkan oleh ${p.master_umkm?.nama_usaha || p.id_umkm}:`,
      defaultValue: p.produk || '',
    });
    if (val === null || !activeRow) return;
    try {
      const { error } = await supabaseClient
        .from('kegiatan_umkm_peserta')
        .update({ produk: val.trim() || null })
        .eq('id', p.id);
      if (error) throw error;
      showToast('Data produk peserta diperbarui.', 'success');
      await openPanel(activeRow, 'peserta');
    } catch (err) {
      showToast('Gagal memperbarui peserta: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleDeletePeserta = async (p: KegiatanPesertaRow) => {
    if (!activeRow) return;
    const ok = await confirmAction({
      title: 'Lepas Peserta UMKM',
      message: `Lepas "${p.master_umkm?.nama_usaha || p.id_umkm}" dari kegiatan ini?`,
      confirmLabel: 'Lepas',
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await supabaseClient
        .from('kegiatan_umkm_peserta')
        .delete()
        .eq('id', p.id);
      if (error) throw error;
      showToast('Peserta dilepas dari kegiatan.', 'success');
      await openPanel(activeRow, 'peserta');
    } catch (err) {
      showToast('Gagal melepas peserta: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleSaveHasil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow || savingHasil) return;
    setSavingHasil(true);
    try {
      const totalNum = parseInputRibuan(hasilForm.total_penjualan);
      const { error } = await supabaseClient.from('kegiatan_umkm_hasil').upsert(
        {
          id_kegiatan: activeRow.id,
          ringkasan: hasilForm.ringkasan.trim() || null,
          total_penjualan: totalNum,
          calon_mitra: hasilForm.calon_mitra.trim() || null,
          tindak_lanjut: hasilForm.tindak_lanjut.trim() || null,
        },
        { onConflict: 'id_kegiatan' }
      );
      if (error) throw error;
      showToast('Hasil kegiatan berhasil disimpan.', 'success');
      setHasilDirty(false);
      setHasilEditing(false);
    } catch (err) {
      showToast('Gagal menyimpan hasil kegiatan: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingHasil(false);
    }
  };

  const handleUploadDok = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRow || !dokFile || uploadingDok) return;
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    if (!allowed.has(dokFile.type.toLowerCase())) {
      showToast('Format dokumentasi harus JPG, PNG, WebP, atau PDF.', 'warning');
      return;
    }
    if (dokFile.size > 5 * 1024 * 1024) {
      showToast('Ukuran file maksimal 5 MB.', 'warning');
      return;
    }

    setUploadingDok(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || '');
          resolve(res.includes(',') ? res.split(',')[1] : res);
        };
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.readAsDataURL(dokFile);
      });

      const { error } = await supabaseClient.from('kegiatan_umkm_dokumentasi').insert({
        id_kegiatan: activeRow.id,
        nama_file: dokFile.name,
        mime: dokFile.type,
        ukuran: dokFile.size,
        isi_base64: base64,
        keterangan: dokKet.trim() || null,
      });
      if (error) throw error;

      showToast('Dokumentasi kegiatan tersimpan.', 'success');
      setDokFile(null);
      setDokKet('');
      await openPanel(activeRow, 'dok');
    } catch (err) {
      showToast('Gagal mengunggah dokumentasi: ' + safeErrorMessage(err), 'error');
    } finally {
      setUploadingDok(false);
    }
  };

  const handleDeleteDok = async (d: KegiatanDokRow) => {
    if (!activeRow) return;
    const ok = await confirmAction({
      title: 'Hapus Dokumentasi',
      message: `Hapus file "${d.nama_file}"?`,
      confirmLabel: 'Hapus',
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await supabaseClient
        .from('kegiatan_umkm_dokumentasi')
        .delete()
        .eq('id', d.id);
      if (error) throw error;
      showToast('Dokumentasi dihapus.', 'success');
      await openPanel(activeRow, 'dok');
    } catch (err) {
      showToast('Gagal menghapus dokumentasi: ' + safeErrorMessage(err), 'error');
    }
  };

  const handlePrintKegiatan = async (row: KegiatanRow) => {
    try {
      const [pRes, hRes] = await Promise.all([
        supabaseClient
          .from('kegiatan_umkm_peserta')
          .select('produk, master_umkm (nama_usaha, nama_pelaku_usaha, kecamatan)')
          .eq('id_kegiatan', row.id),
        supabaseClient
          .from('kegiatan_umkm_hasil')
          .select('*')
          .eq('id_kegiatan', row.id)
          .maybeSingle(),
      ]);
      const peserta = (pRes.data as unknown as KegiatanPesertaRow[]) || [];
      const hasil = hRes.data as KegiatanHasilRow | null;
      const totalPenjualanText =
        hasil?.total_penjualan != null
          ? `${formatRupiahDisplay(hasil.total_penjualan)} (${terbilang(hasil.total_penjualan)} Rupiah)`
          : '-';

      const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Kegiatan UMKM</title>
      <style>@page{size:A4 portrait;margin:15mm;}body{font-family:Arial,sans-serif;font-size:10pt;color:#0f172a;}table{width:100%;border-collapse:collapse;margin-bottom:14px;}th,td{border:1px solid #94a3b8;padding:6px 8px;text-align:left;vertical-align:top;}th{background:#f8fafc;}h1{text-align:center;font-size:13pt;margin:12px 0;}h2{font-size:11pt;margin:12px 0 6px;}</style>
      </head><body>
        ${buildKopSuratHtml()}
        <h1>LAPORAN PELAKSANAAN KEGIATAN UMKM</h1>
        <table><tbody>
          <tr><th style="width:28%;">Kode Kegiatan</th><td>${escapeHtml(row.kode_kegiatan || '-')}</td></tr>
          <tr><th>Nama Kegiatan</th><td>${escapeHtml(row.nama_kegiatan)}</td></tr>
          <tr><th>Jenis / Status</th><td>${escapeHtml(row.jenis_kegiatan)} · ${escapeHtml(row.status_kegiatan || 'Belum ditetapkan')}</td></tr>
          <tr><th>Tanggal</th><td>${escapeHtml(formatTanggalID(row.tanggal_kegiatan))}</td></tr>
          <tr><th>Lokasi</th><td>${escapeHtml(row.lokasi || '-')}</td></tr>
          <tr><th>Penyelenggara</th><td>${escapeHtml(row.penyelenggara || '-')}</td></tr>
          <tr><th>Keterangan</th><td>${escapeHtml(row.keterangan || '-')}</td></tr>
        </tbody></table>
        <h2>Hasil Kegiatan</h2>
        <table><tbody>
          <tr><th style="width:28%;">Ringkasan Hasil</th><td>${escapeHtml(hasil?.ringkasan || '-')}</td></tr>
          <tr><th>Total Penjualan</th><td>${escapeHtml(totalPenjualanText)}</td></tr>
          <tr><th>Calon Mitra</th><td>${escapeHtml(hasil?.calon_mitra || '-')}</td></tr>
          <tr><th>Tindak Lanjut</th><td>${escapeHtml(hasil?.tindak_lanjut || '-')}</td></tr>
        </tbody></table>
        <h2>UMKM Peserta (${peserta.length})</h2>
        ${
          peserta.length > 0
            ? `<table><thead><tr><th>No</th><th>Nama Usaha</th><th>Pelaku Usaha</th><th>Kecamatan</th><th>Produk</th></tr></thead><tbody>${peserta
                .map(
                  (p, i) =>
                    `<tr><td style="text-align:center;">${i + 1}</td><td>${escapeHtml(
                      p.master_umkm?.nama_usaha || '-'
                    )}</td><td>${escapeHtml(p.master_umkm?.nama_pelaku_usaha || '-')}</td><td>${escapeHtml(
                      p.master_umkm?.kecamatan || '-'
                    )}</td><td>${escapeHtml(p.produk || '-')}</td></tr>`
                )
                .join('')}</tbody></table>`
            : `<p>Belum ada UMKM peserta tercatat.</p>`
        }
        <div style="width:240px;margin-left:auto;margin-top:26px;text-align:center;">
          <p>Sukabumi, ................................</p>
          <p>Penanggung Jawab Kegiatan</p>
          <div style="height:60px;"></div>
          <p>(................................................)</p>
        </div>
      </body></html>`;
      printHtmlA4(html);
    } catch (err) {
      showToast('Gagal menyiapkan cetakan: ' + safeErrorMessage(err), 'error');
    }
  };

  const umkmSelectOptions = useMemo(
    () =>
      umkmList.map((u) => ({
        value: u.id_umkm,
        label: `${u.nama_usaha || 'Tanpa Nama Usaha'} — ${u.nama_pelaku_usaha || '-'}`,
        sublabel: `${u.id_umkm} · ${u.kecamatan || '-'}`,
      })),
    [umkmList]
  );

  const parsedPenjualan = parseInputRibuan(hasilForm.total_penjualan);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pencatatan Kegiatan UMKM"
        description="Catat bazar, pameran, temu usaha, peserta UMKM, hasil penjualan, serta dokumentasi kegiatan."
        icon={<CalendarCheck className="h-5 w-5" />}
        actions={
          <button
            type="button"
            onClick={() => loadList(page)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        }
      />

      {/* Form Catat / Edit Kegiatan */}
      <form
        onSubmit={handleSaveKegiatan}
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            {editingId ? 'Ubah Kegiatan UMKM' : 'Catat Kegiatan UMKM Baru'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Batal Ubah
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="text-xs font-semibold text-slate-700">
            Kode Kegiatan
            <input
              type="text"
              maxLength={48}
              value={form.kode_kegiatan}
              onChange={(e) => setForm((p) => ({ ...p, kode_kegiatan: e.target.value }))}
              placeholder="Contoh: KGT-2026-001"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
            Nama Kegiatan <span className="text-rose-500">*</span>
            <input
              type="text"
              required
              maxLength={200}
              value={form.nama_kegiatan}
              onChange={(e) => setForm((p) => ({ ...p, nama_kegiatan: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Jenis Kegiatan <span className="text-rose-500">*</span>
            <select
              required
              value={form.jenis_kegiatan}
              onChange={(e) => setForm((p) => ({ ...p, jenis_kegiatan: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            >
              <option value="">Pilih jenis kegiatan</option>
              {JENIS_KEGIATAN.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-700">
            Tanggal Kegiatan <span className="text-rose-500">*</span>
            <input
              type="date"
              required
              value={form.tanggal_kegiatan}
              onChange={(e) => setForm((p) => ({ ...p, tanggal_kegiatan: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Lokasi
            <input
              type="text"
              maxLength={200}
              value={form.lokasi}
              onChange={(e) => setForm((p) => ({ ...p, lokasi: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Penyelenggara
            <input
              type="text"
              maxLength={200}
              value={form.penyelenggara}
              onChange={(e) => setForm((p) => ({ ...p, penyelenggara: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Status Kegiatan
            <select
              value={form.status_kegiatan}
              onChange={(e) => setForm((p) => ({ ...p, status_kegiatan: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            >
              <option value="">Belum ditetapkan</option>
              {STATUS_KEGIATAN.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-4">
            Keterangan
            <textarea
              rows={2}
              maxLength={2000}
              value={form.keterangan}
              onChange={(e) => setForm((p) => ({ ...p, keterangan: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="submit"
            disabled={savingForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#0B5A54] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {savingForm ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Kegiatan'}
          </button>
        </div>
      </form>

      {/* Filter & List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <label className="text-xs font-semibold text-slate-600 lg:col-span-2">
            Cari Nama atau Kode Kegiatan
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={filterKata}
                onChange={(e) => setFilterKata(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') loadList(0);
                }}
                placeholder="Kata kunci..."
                className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm font-normal"
              />
            </div>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Dari Tanggal
            <input
              type="date"
              value={filterMulai}
              onChange={(e) => setFilterMulai(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Sampai Tanggal
            <input
              type="date"
              value={filterAkhir}
              onChange={(e) => setFilterAkhir(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Jenis
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            >
              <option value="">Semua Jenis</option>
              {JENIS_KEGIATAN.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <label className="flex-1 text-xs font-semibold text-slate-600">
              Status
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
              >
                <option value="">Semua</option>
                {STATUS_KEGIATAN.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                <option value="tanpa-status">Belum ditetapkan</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => loadList(0)}
              className="self-end rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860]"
            >
              Terapkan
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-8 text-center">Memuat daftar kegiatan...</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            Belum ada kegiatan yang sesuai filter.
          </p>
        ) : (
          <div className="space-y-3">
            {rows.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 hover:bg-slate-50/70 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {r.kode_kegiatan && (
                      <span className="font-mono text-xs font-bold text-[#0F4C81] bg-[#0F4C81]/8 px-2 py-0.5 rounded-md">
                        {r.kode_kegiatan}
                      </span>
                    )}
                    <span className="font-bold text-slate-900">{r.nama_kegiatan}</span>
                    <StatusBadge value={r.status_kegiatan || 'Belum ditetapkan'} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {r.jenis_kegiatan} · {formatTanggalID(r.tanggal_kegiatan)} ·{' '}
                    {r.lokasi || 'Lokasi belum diisi'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openPanel(r, 'peserta')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E]/10 px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E]/20"
                  >
                    <Users className="h-3.5 w-3.5" />
                    UMKM
                  </button>
                  <button
                    type="button"
                    onClick={() => openPanel(r, 'hasil')}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0F4C81]/10 px-2.5 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-[#0F4C81]/20"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Hasil
                  </button>
                  <button
                    type="button"
                    onClick={() => openPanel(r, 'dok')}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Dokumentasi
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintKegiatan(r)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(r.id);
                      setForm({
                        kode_kegiatan: r.kode_kegiatan || '',
                        nama_kegiatan: r.nama_kegiatan || '',
                        jenis_kegiatan: r.jenis_kegiatan || '',
                        tanggal_kegiatan: formatTanggalInput(r.tanggal_kegiatan),
                        lokasi: r.lokasi || '',
                        penyelenggara: r.penyelenggara || '',
                        status_kegiatan: r.status_kegiatan || '',
                        keterangan: r.keterangan || '',
                      });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Ubah
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
          <span>
            Total: <b>{formatAngkaID.format(totalCount)}</b> kegiatan · Halaman {page + 1} /{' '}
            {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page === 0 || loading}
              onClick={() => loadList(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages || loading}
              onClick={() => loadList(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1 font-semibold disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal Kelola UMKM / Hasil / Dokumentasi */}
      <Modal
        open={Boolean(activeRow)}
        onClose={async () => {
          if (hasilDirty) {
            const ok = await confirmAction({
              title: 'Buang Perubahan Hasil?',
              message: 'Ada perubahan hasil kegiatan yang belum disimpan. Tutup panel?',
              danger: true,
            });
            if (!ok) return;
          }
          setActiveRow(null);
        }}
        title={activeRow?.nama_kegiatan || 'Detail Kegiatan'}
        subtitle={
          activeRow
            ? `${activeRow.jenis_kegiatan} · ${formatTanggalID(activeRow.tanggal_kegiatan)} · ${
                activeRow.lokasi || '-'
              }`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {activeRow && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              {(
                [
                  ['peserta', `UMKM Peserta (${pesertaList.length})`],
                  ['hasil', 'Hasil Kegiatan'],
                  ['dok', `Dokumentasi (${dokList.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setModalTab(k)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                    modalTab === k
                      ? 'bg-[#0F4C81] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {loadingPanel ? (
              <p className="text-xs text-slate-500 py-8 text-center">Memuat data kegiatan...</p>
            ) : modalTab === 'peserta' ? (
              <div className="space-y-4">
                <form
                  onSubmit={handleAddPeserta}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <p className="text-xs font-bold text-slate-800">Tambah UMKM ke Kegiatan</p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-7">
                      <SearchableSelect
                        options={umkmSelectOptions}
                        value={addUmkmId}
                        onChange={setAddUmkmId}
                        placeholder="Pilih UMKM peserta..."
                      />
                    </div>
                    <input
                      type="text"
                      value={addProduk}
                      onChange={(e) => setAddProduk(e.target.value)}
                      placeholder="Produk yang ditampilkan..."
                      className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={savingPeserta || !addUmkmId}
                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-bold text-white hover:bg-[#0B5A54] disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </button>
                  </div>
                </form>

                {pesertaList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Belum ada UMKM peserta tercatat.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {pesertaList.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {p.master_umkm?.nama_usaha || p.id_umkm}
                          </p>
                          <p className="text-xs text-slate-500">
                            {p.master_umkm?.nama_pelaku_usaha || '-'} · Produk: {p.produk || '-'}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditProdukPeserta(p)}
                            className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            Ubah Produk
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePeserta(p)}
                            className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Lepas
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : modalTab === 'hasil' ? (
              hasilEditing ? (
                <form onSubmit={handleSaveHasil} className="space-y-4">
                  <label className="block text-xs font-semibold text-slate-700">
                    Ringkasan Hasil Kegiatan
                    <textarea
                      rows={3}
                      value={hasilForm.ringkasan}
                      onChange={(e) => {
                        setHasilForm((p) => ({ ...p, ringkasan: e.target.value }));
                        setHasilDirty(true);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Total Penjualan (Rp)
                    <input
                      type="text"
                      inputMode="numeric"
                      value={hasilForm.total_penjualan}
                      onChange={(e) => {
                        setHasilForm((p) => ({
                          ...p,
                          total_penjualan: formatInputRibuan(e.target.value),
                        }));
                        setHasilDirty(true);
                      }}
                      placeholder="0"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                    {parsedPenjualan !== null && (
                      <span className="mt-1 block text-[11px] font-medium text-teal-700">
                        Terbilang: {terbilang(parsedPenjualan)} Rupiah
                      </span>
                    )}
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Calon Mitra / Pembeli Potensial
                    <textarea
                      rows={2}
                      value={hasilForm.calon_mitra}
                      onChange={(e) => {
                        setHasilForm((p) => ({ ...p, calon_mitra: e.target.value }));
                        setHasilDirty(true);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    Rencana Tindak Lanjut
                    <textarea
                      rows={2}
                      value={hasilForm.tindak_lanjut}
                      onChange={(e) => {
                        setHasilForm((p) => ({ ...p, tindak_lanjut: e.target.value }));
                        setHasilDirty(true);
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setHasilEditing(false)}
                      className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                    >
                      Lihat Ringkasan
                    </button>
                    <button
                      type="submit"
                      disabled={savingHasil}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingHasil ? 'Menyimpan...' : 'Simpan Hasil'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {[
                      ['Ringkasan', hasilForm.ringkasan || '-'],
                      [
                        'Total Penjualan',
                        parsedPenjualan !== null
                          ? `${formatRupiahDisplay(parsedPenjualan)} (${terbilang(
                              parsedPenjualan
                            )} Rupiah)`
                          : '-',
                      ],
                      ['Calon Mitra', hasilForm.calon_mitra || '-'],
                      ['Tindak Lanjut', hasilForm.tindak_lanjut || '-'],
                    ].map(([l, v]) => (
                      <div key={String(l)} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5 text-sm">
                        <span className="font-medium text-slate-500">{l}</span>
                        <span className="sm:col-span-2 text-slate-800 whitespace-pre-wrap">{v}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setHasilEditing(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Ubah Hasil Kegiatan
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="space-y-4">
                <form
                  onSubmit={handleUploadDok}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                >
                  <p className="text-xs font-bold text-slate-800">
                    Unggah Foto atau PDF (JPG, PNG, WebP, PDF · Maks 5 MB)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.pdf"
                      onChange={(e) => setDokFile(e.target.files?.[0] || null)}
                      className="text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                    />
                    <input
                      type="text"
                      value={dokKet}
                      onChange={(e) => setDokKet(e.target.value)}
                      placeholder="Keterangan singkat..."
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={uploadingDok || !dokFile}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingDok ? 'Mengunggah...' : 'Simpan Dokumentasi'}
                  </button>
                </form>

                {dokList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    Belum ada dokumentasi diunggah.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {dokList.map((d) => {
                      const dataUrl = `data:${d.mime};base64,${d.isi_base64}`;
                      return (
                        <div
                          key={d.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">{d.nama_file}</p>
                            <p className="text-xs text-slate-500">
                              {formatFileSize(d.ukuran)} {d.keterangan ? `· ${d.keterangan}` : ''}
                            </p>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: d.nama_file,
                                  url: dataUrl,
                                  mimeType: d.mime,
                                  fileName: d.nama_file,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-[#0F4C81] hover:bg-sky-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Lihat
                            </button>
                            <a
                              href={dataUrl}
                              download={d.nama_file}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Unduh
                            </a>
                            <button
                              type="button"
                              onClick={() => handleDeleteDok(d)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Hapus
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
