import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  Eye,
  FileArchive,
  FileSpreadsheet,
  Handshake,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import {
  applyKopSuratExcel,
  buildKopSuratHtml,
  downloadBlob,
  escapeHtml,
  formatAngkaID,
  formatFileSize,
  formatTanggalID,
  formatTanggalInput,
  printHtmlA4,
  shiftDate,
  todayWIB,
} from '../lib/formatters';
import { DeepLinkFilter } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { DocumentPreviewModal, PreviewDocState } from '../components/ui/DocumentPreviewModal';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

interface MitraRow {
  id_mitra: string;
  nama_mitra: string;
  jenis_mitra: string | null;
  bidang_mitra: string | null;
  kontak_person: string | null;
  no_hp: string | null;
  email: string | null;
  alamat: string | null;
  status_mitra: string | null;
  keterangan: string | null;
}

interface KemitraanRow {
  id_kemitraan: string;
  id_mitra: string | null;
  nama_kerja_sama: string;
  nama_mitra?: string | null;
  bentuk_kerja_sama: string | null;
  bidang_kerja_sama: string | null;
  tanggal_mulai: string | null;
  tanggal_berakhir: string | null;
  status_kemitraan: string | null;
  hasil_kerja_sama: string | null;
  keterangan: string | null;
  created_at?: string;
}

interface KemitraanUmkmRel {
  id_umkm: string;
  peran_umkm: string | null;
  hasil_umkm: string | null;
  keterangan?: string | null;
}

interface KemitraanDokRow {
  id_dokumen: string;
  id_kemitraan: string;
  nama_dokumen: string | null;
  jenis_dokumen: string | null;
  nomor_dokumen: string | null;
  tanggal_dokumen: string | null;
  deskripsi: string | null;
  nama_file: string | null;
  path_file: string;
  ukuran_file: number | null;
  tipe_file: string | null;
}

interface UmkmShort {
  id_umkm: string;
  nama_usaha: string | null;
  nama_pelaku_usaha: string | null;
  kecamatan: string | null;
}

const BUCKET = 'dokumen-kemitraan';
const STATUS_KEMITRAAN = ['Direncanakan', 'Berjalan', 'Selesai', 'Dihentikan'];
const BENTUK_KERJA_SAMA = ['MoU', 'PKS / Perjanjian Kerja Sama', 'Program Pembinaan', 'Akses Pembiayaan', 'Pemasaran & Ritel', 'Lainnya'];

export function KemitraanView({
  deepLinkFilter,
  onNotificationChanged,
}: {
  deepLinkFilter?: DeepLinkFilter | null;
  onNotificationChanged?: () => void;
}) {
  const { showToast } = useToast();
  const { confirmAction, promptInput } = useDialog();

  const [subTab, setSubTab] = useState<'kerjasama' | 'form' | 'mitra' | 'arsip'>('kerjasama');
  const [loading, setLoading] = useState(true);

  const [mitraList, setMitraList] = useState<MitraRow[]>([]);
  const [kemitraanList, setKemitraanList] = useState<KemitraanRow[]>([]);
  const [umkmList, setUmkmList] = useState<UmkmShort[]>([]);
  const [counts, setCounts] = useState({ mitra: 0, kerjaSama: 0, berjalan: 0 });
  const [masaFilter, setMasaFilter] = useState('');

  // Form Kerja Sama (Create & Edit)
  const [editingKsId, setEditingKsId] = useState<string | null>(null);
  const [ksForm, setKsForm] = useState({
    id_mitra: '',
    nama_kerja_sama: '',
    bentuk_kerja_sama: '',
    bidang_kerja_sama: '',
    tanggal_mulai: '',
    tanggal_berakhir: '',
    status_kemitraan: 'Berjalan',
    hasil_kerja_sama: '',
    keterangan: '',
  });
  const [ksUmkmRows, setKsUmkmRows] = useState<KemitraanUmkmRel[]>([]);
  const [savingKs, setSavingKs] = useState(false);

  // Mitra Form Modal
  const [mitraModalOpen, setMitraModalOpen] = useState(false);
  const [editingMitraId, setEditingMitraId] = useState<string | null>(null);
  const [mitraForm, setMitraForm] = useState({
    nama_mitra: '',
    jenis_mitra: '',
    bidang_mitra: '',
    kontak_person: '',
    no_hp: '',
    email: '',
    alamat: '',
    status_mitra: 'Aktif',
    keterangan: '',
  });
  const [savingMitra, setSavingMitra] = useState(false);

  // Detail Modal
  const [detailKs, setDetailKs] = useState<KemitraanRow | null>(null);
  const [detailRel, setDetailRel] = useState<KemitraanUmkmRel[]>([]);
  const [detailDocs, setDetailDocs] = useState<KemitraanDokRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  // Arsip tab state
  const [selectedArsipKsId, setSelectedArsipKsId] = useState('');
  const [arsipList, setArsipList] = useState<KemitraanDokRow[]>([]);
  const [loadingArsip, setLoadingArsip] = useState(false);
  const [arsipMeta, setArsipMeta] = useState({
    nama_dokumen: '',
    jenis_dokumen: '',
    nomor_dokumen: '',
    tanggal_dokumen: '',
    deskripsi: '',
  });
  const [arsipFiles, setArsipFiles] = useState<File[]>([]);
  const [uploadingArsip, setUploadingArsip] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  const umkmMap = useMemo(() => {
    const m = new Map<string, UmkmShort>();
    umkmList.forEach((u) => m.set(u.id_umkm, u));
    return m;
  }, [umkmList]);

  const mitraMap = useMemo(() => {
    const m = new Map<string, MitraRow>();
    mitraList.forEach((mt) => m.set(mt.id_mitra, mt));
    return m;
  }, [mitraList]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, kRes, uRes, cMitra, cKs, cBerjalan] = await Promise.all([
        tpSemua<MitraRow>((f, t) =>
          supabaseClient.from('master_mitra').select('*').order('nama_mitra').range(f, t)
        ),
        tpSemua<KemitraanRow>((f, t) =>
          supabaseClient
            .from('master_kemitraan')
            .select('*')
            .order('created_at', { ascending: false })
            .range(f, t)
        ),
        tpSemua<UmkmShort>((f, t) =>
          supabaseClient
            .from('master_umkm')
            .select('id_umkm, nama_usaha, nama_pelaku_usaha, kecamatan')
            .order('nama_usaha')
            .range(f, t)
        ),
        supabaseClient.from('master_mitra').select('*', { count: 'exact', head: true }),
        supabaseClient.from('master_kemitraan').select('*', { count: 'exact', head: true }),
        supabaseClient
          .from('master_kemitraan')
          .select('*', { count: 'exact', head: true })
          .eq('status_kemitraan', 'Berjalan'),
      ]);
      if (mRes.error) throw mRes.error;
      if (kRes.error) throw kRes.error;
      if (uRes.error) throw uRes.error;

      setMitraList(mRes.data || []);
      setKemitraanList(kRes.data || []);
      setUmkmList(uRes.data || []);
      setCounts({
        mitra: cMitra.count ?? 0,
        kerjaSama: cKs.count ?? 0,
        berjalan: cBerjalan.count ?? 0,
      });
    } catch (err) {
      showToast('Gagal memuat data kemitraan: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (deepLinkFilter?.key === 'kemitraan-masa') {
      setSubTab('kerjasama');
      setMasaFilter(deepLinkFilter.value);
    }
  }, [deepLinkFilter]);

  const loadArsipDocs = useCallback(
    async (idKemitraan: string) => {
      if (!idKemitraan) {
        setArsipList([]);
        return;
      }
      setLoadingArsip(true);
      try {
        const { data, error } = await supabaseClient
          .from('kemitraan_dokumen')
          .select(
            'id_dokumen, id_kemitraan, nama_dokumen, jenis_dokumen, nomor_dokumen, tanggal_dokumen, deskripsi, nama_file, path_file, ukuran_file, tipe_file'
          )
          .eq('id_kemitraan', idKemitraan)
          .order('created_at', { ascending: false });
        if (error) throw error;
        setArsipList((data as KemitraanDokRow[]) || []);
      } catch (err) {
        showToast('Gagal memuat arsip dokumen: ' + safeErrorMessage(err), 'error');
      } finally {
        setLoadingArsip(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadArsipDocs(selectedArsipKsId);
  }, [selectedArsipKsId, loadArsipDocs]);

  const today = useMemo(() => todayWIB(), []);
  const limit30 = useMemo(() => shiftDate(today, 30), [today]);

  const filteredKemitraan = useMemo(() => {
    if (!masaFilter) return kemitraanList;
    return kemitraanList.filter((item) => {
      if (item.status_kemitraan !== 'Berjalan') return false;
      const end = String(item.tanggal_berakhir || '').slice(0, 10);
      if (!end) return false;
      return masaFilter === 'lewat' ? end < today : end >= today && end <= limit30;
    });
  }, [kemitraanList, masaFilter, today, limit30]);

  const umkmSelectOptions = useMemo(
    () =>
      umkmList.map((u) => ({
        value: u.id_umkm,
        label: `${u.nama_usaha || 'Tanpa Nama Usaha'} — ${u.nama_pelaku_usaha || '-'}`,
        sublabel: `${u.id_umkm} · ${u.kecamatan || '-'}`,
      })),
    [umkmList]
  );

  const resetKsForm = () => {
    setEditingKsId(null);
    setKsForm({
      id_mitra: '',
      nama_kerja_sama: '',
      bentuk_kerja_sama: '',
      bidang_kerja_sama: '',
      tanggal_mulai: '',
      tanggal_berakhir: '',
      status_kemitraan: 'Berjalan',
      hasil_kerja_sama: '',
      keterangan: '',
    });
    setKsUmkmRows([]);
  };

  const openEditKs = async (item: KemitraanRow) => {
    setEditingKsId(item.id_kemitraan);
    setKsForm({
      id_mitra: item.id_mitra || '',
      nama_kerja_sama: item.nama_kerja_sama || '',
      bentuk_kerja_sama: item.bentuk_kerja_sama || '',
      bidang_kerja_sama: item.bidang_kerja_sama || '',
      tanggal_mulai: formatTanggalInput(item.tanggal_mulai),
      tanggal_berakhir: formatTanggalInput(item.tanggal_berakhir),
      status_kemitraan: item.status_kemitraan || 'Berjalan',
      hasil_kerja_sama: item.hasil_kerja_sama || '',
      keterangan: item.keterangan || '',
    });

    const { data } = await supabaseClient
      .from('kemitraan_umkm')
      .select('id_umkm, peran_umkm, hasil_umkm')
      .eq('id_kemitraan', item.id_kemitraan);
    setKsUmkmRows((data as KemitraanUmkmRel[]) || []);
    setSubTab('form');
  };

  const handleSaveKs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingKs) return;
    if (!ksForm.nama_kerja_sama.trim()) {
      showToast('Nama kerja sama wajib diisi.', 'warning');
      return;
    }

    setSavingKs(true);
    try {
      const selectedMitra = mitraMap.get(ksForm.id_mitra);
      const payload = {
        id_mitra: ksForm.id_mitra || null,
        nama_mitra: selectedMitra?.nama_mitra || null,
        nama_kerja_sama: ksForm.nama_kerja_sama.trim(),
        bentuk_kerja_sama: ksForm.bentuk_kerja_sama.trim() || null,
        bidang_kerja_sama: ksForm.bidang_kerja_sama.trim() || null,
        tanggal_mulai: ksForm.tanggal_mulai || null,
        tanggal_berakhir: ksForm.tanggal_berakhir || null,
        status_kemitraan: ksForm.status_kemitraan || 'Berjalan',
        hasil_kerja_sama: ksForm.hasil_kerja_sama.trim() || null,
        keterangan: ksForm.keterangan.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { data: saved, error } = editingKsId
        ? await supabaseClient
            .from('master_kemitraan')
            .update(payload)
            .eq('id_kemitraan', editingKsId)
            .select('id_kemitraan')
            .single()
        : await supabaseClient
            .from('master_kemitraan')
            .insert(payload)
            .select('id_kemitraan')
            .single();

      if (error) throw error;

      // Sync kemitraan_umkm
      await supabaseClient.from('kemitraan_umkm').delete().eq('id_kemitraan', saved.id_kemitraan);
      const validUmkm = ksUmkmRows.filter((u) => u.id_umkm);
      if (validUmkm.length > 0) {
        const relPayload = validUmkm.map((u) => ({
          id_kemitraan: saved.id_kemitraan,
          id_umkm: u.id_umkm,
          peran_umkm: u.peran_umkm?.trim() || null,
          hasil_umkm: u.hasil_umkm?.trim() || null,
        }));
        const { error: relErr } = await supabaseClient.from('kemitraan_umkm').insert(relPayload);
        if (relErr) throw relErr;
      }

      showToast(
        editingKsId ? 'Kerja sama berhasil diperbarui.' : 'Kerja sama baru berhasil disimpan.',
        'success'
      );
      resetKsForm();
      setSubTab('kerjasama');
      onNotificationChanged?.();
      await loadAll();
    } catch (err) {
      showToast('Gagal menyimpan kerja sama: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingKs(false);
    }
  };

  const handleDeleteKs = async (item: KemitraanRow) => {
    const ok = await confirmAction({
      title: 'Hapus Kerja Sama',
      message: `Hapus kerja sama "${item.nama_kerja_sama}" beserta relasi UMKM-nya?`,
      confirmLabel: 'Hapus Kerja Sama',
      danger: true,
    });
    if (!ok) return;

    try {
      const { error } = await supabaseClient
        .from('master_kemitraan')
        .delete()
        .eq('id_kemitraan', item.id_kemitraan);
      if (error) throw error;
      showToast('Kerja sama berhasil dihapus.', 'success');
      onNotificationChanged?.();
      await loadAll();
    } catch (err) {
      showToast('Gagal menghapus kerja sama: ' + safeErrorMessage(err), 'error');
    }
  };

  const openDetailKs = async (item: KemitraanRow) => {
    setDetailKs(item);
    setDetailRel([]);
    setDetailDocs([]);
    setDetailLoading(true);
    try {
      const [rRes, dRes] = await Promise.all([
        supabaseClient
          .from('kemitraan_umkm')
          .select('id_umkm, peran_umkm, hasil_umkm, keterangan')
          .eq('id_kemitraan', item.id_kemitraan),
        supabaseClient
          .from('kemitraan_dokumen')
          .select('*')
          .eq('id_kemitraan', item.id_kemitraan)
          .order('created_at', { ascending: false }),
      ]);
      if (rRes.error) throw rRes.error;
      if (dRes.error) throw dRes.error;
      setDetailRel((rRes.data as KemitraanUmkmRel[]) || []);
      setDetailDocs((dRes.data as KemitraanDokRow[]) || []);
    } catch (err) {
      showToast('Gagal memuat detail kemitraan: ' + safeErrorMessage(err), 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handlePrintKs = () => {
    if (!detailKs) return;
    const mitraNama =
      detailKs.nama_mitra ||
      (detailKs.id_mitra && mitraMap.get(detailKs.id_mitra)?.nama_mitra) ||
      '-';
    const identitas = [
      ['Nama Kerja Sama', detailKs.nama_kerja_sama],
      ['Mitra', mitraNama],
      ['Bentuk', detailKs.bentuk_kerja_sama],
      ['Bidang', detailKs.bidang_kerja_sama],
      ['Tanggal Mulai', formatTanggalID(detailKs.tanggal_mulai)],
      ['Tanggal Berakhir', formatTanggalID(detailKs.tanggal_berakhir)],
      ['Status', detailKs.status_kemitraan],
      ['Jumlah UMKM', String(detailRel.length)],
      ['Hasil Kerja Sama', detailKs.hasil_kerja_sama],
      ['Keterangan', detailKs.keterangan],
    ]
      .map(
        ([l, v]) =>
          `<tr><th style="width:28%;text-align:left;padding:6px 8px;border:1px solid #94a3b8;background:#f8fafc;">${escapeHtml(
            l
          )}</th><td style="padding:6px 8px;border:1px solid #94a3b8;">${escapeHtml(v || '-')}</td></tr>`
      )
      .join('');

    const pesertaRows = detailRel
      .map((rel, idx) => {
        const u = umkmMap.get(rel.id_umkm);
        return `<tr>
          <td style="padding:6px;border:1px solid #94a3b8;text-align:center;">${idx + 1}</td>
          <td style="padding:6px;border:1px solid #94a3b8;">${escapeHtml(u?.nama_usaha || rel.id_umkm)}</td>
          <td style="padding:6px;border:1px solid #94a3b8;">${escapeHtml(u?.nama_pelaku_usaha || '-')}</td>
          <td style="padding:6px;border:1px solid #94a3b8;">${escapeHtml(rel.peran_umkm || '-')}</td>
          <td style="padding:6px;border:1px solid #94a3b8;">${escapeHtml(rel.hasil_umkm || '-')}</td>
        </tr>`;
      })
      .join('');

    const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Detail Kerja Sama UMKM</title>
    <style>@page{size:A4 portrait;margin:15mm;}body{font-family:Arial,sans-serif;font-size:10pt;color:#0f172a;}table{width:100%;border-collapse:collapse;margin-bottom:16px;}h1{text-align:center;font-size:14pt;margin:14px 0;}h2{font-size:11pt;margin:12px 0 6px;}</style>
    </head><body>
      ${buildKopSuratHtml()}
      <h1>DETAIL KERJA SAMA UMKM</h1>
      <table><tbody>${identitas}</tbody></table>
      <h2>UMKM yang Terlibat (${detailRel.length})</h2>
      ${
        detailRel.length > 0
          ? `<table><thead><tr style="background:#f1f5f9;"><th style="padding:6px;border:1px solid #94a3b8;">No</th><th style="padding:6px;border:1px solid #94a3b8;">Nama Usaha</th><th style="padding:6px;border:1px solid #94a3b8;">Pelaku Usaha</th><th style="padding:6px;border:1px solid #94a3b8;">Peran</th><th style="padding:6px;border:1px solid #94a3b8;">Hasil</th></tr></thead><tbody>${pesertaRows}</tbody></table>`
          : `<p>Belum ada UMKM yang terhubung.</p>`
      }
      <div style="width:240px;margin-left:auto;margin-top:28px;text-align:center;">
        <p>Sukabumi, ................................</p>
        <p>Penanggung Jawab Kerja Sama</p>
        <div style="height:64px;"></div>
        <p>(................................................)</p>
      </div>
    </body></html>`;
    printHtmlA4(html);
  };

  // Mitra Save / Delete
  const openMitraModal = (m?: MitraRow) => {
    if (m) {
      setEditingMitraId(m.id_mitra);
      setMitraForm({
        nama_mitra: m.nama_mitra || '',
        jenis_mitra: m.jenis_mitra || '',
        bidang_mitra: m.bidang_mitra || '',
        kontak_person: m.kontak_person || '',
        no_hp: m.no_hp || '',
        email: m.email || '',
        alamat: m.alamat || '',
        status_mitra: m.status_mitra || 'Aktif',
        keterangan: m.keterangan || '',
      });
    } else {
      setEditingMitraId(null);
      setMitraForm({
        nama_mitra: '',
        jenis_mitra: '',
        bidang_mitra: '',
        kontak_person: '',
        no_hp: '',
        email: '',
        alamat: '',
        status_mitra: 'Aktif',
        keterangan: '',
      });
    }
    setMitraModalOpen(true);
  };

  const handleSaveMitra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMitra) return;
    if (!mitraForm.nama_mitra.trim()) {
      showToast('Nama mitra wajib diisi.', 'warning');
      return;
    }
    setSavingMitra(true);
    try {
      const payload = {
        nama_mitra: mitraForm.nama_mitra.trim(),
        jenis_mitra: mitraForm.jenis_mitra.trim() || null,
        bidang_mitra: mitraForm.bidang_mitra.trim() || null,
        kontak_person: mitraForm.kontak_person.trim() || null,
        no_hp: mitraForm.no_hp.trim() || null,
        email: mitraForm.email.trim() || null,
        alamat: mitraForm.alamat.trim() || null,
        status_mitra: mitraForm.status_mitra || 'Aktif',
        keterangan: mitraForm.keterangan.trim() || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = editingMitraId
        ? await supabaseClient
            .from('master_mitra')
            .update(payload)
            .eq('id_mitra', editingMitraId)
        : await supabaseClient.from('master_mitra').insert(payload);
      if (error) throw error;
      showToast(editingMitraId ? 'Data mitra diperbarui.' : 'Mitra baru ditambahkan.', 'success');
      setMitraModalOpen(false);
      await loadAll();
    } catch (err) {
      showToast('Gagal menyimpan mitra: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingMitra(false);
    }
  };

  const handleDeleteMitra = async (m: MitraRow) => {
    const ok = await confirmAction({
      title: 'Hapus Mitra',
      message: `Hapus data mitra "${m.nama_mitra}"? Pastikan tidak sedang dipakai pada kerja sama aktif.`,
      confirmLabel: 'Hapus Mitra',
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await supabaseClient
        .from('master_mitra')
        .delete()
        .eq('id_mitra', m.id_mitra);
      if (error) throw error;
      showToast('Mitra berhasil dihapus.', 'success');
      await loadAll();
    } catch (err) {
      showToast('Gagal menghapus mitra: ' + safeErrorMessage(err), 'error');
    }
  };

  // Arsip Dokumen Actions
  const handleUploadArsip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedArsipKsId || arsipFiles.length === 0 || uploadingArsip) {
      showToast('Pilih kerja sama dan minimal satu file.', 'warning');
      return;
    }
    setUploadingArsip(true);
    let successCount = 0;
    const failed: string[] = [];

    try {
      for (let i = 0; i < arsipFiles.length; i++) {
        const file = arsipFiles[i];
        if (file.size > 10 * 1024 * 1024) {
          failed.push(`${file.name}: melebihi 10 MB`);
          continue;
        }
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const pathFile = `${selectedArsipKsId}/${Date.now()}_${i}_${safeName}`;
        const { error: upErr } = await supabaseClient.storage
          .from(BUCKET)
          .upload(pathFile, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type || undefined,
          });
        if (upErr) {
          failed.push(`${file.name}: ${upErr.message}`);
          continue;
        }

        const { error: metaErr } = await supabaseClient.from('kemitraan_dokumen').insert([
          {
            id_kemitraan: selectedArsipKsId,
            nama_dokumen: arsipMeta.nama_dokumen.trim() || file.name.replace(/\.[^/.]+$/, ''),
            jenis_dokumen: arsipMeta.jenis_dokumen.trim() || null,
            nomor_dokumen: arsipMeta.nomor_dokumen.trim() || null,
            tanggal_dokumen: arsipMeta.tanggal_dokumen || null,
            deskripsi: arsipMeta.deskripsi.trim() || null,
            nama_file: file.name,
            path_file: pathFile,
            ukuran_file: file.size,
            tipe_file: file.type || null,
          },
        ]);

        if (metaErr) {
          await supabaseClient.storage.from(BUCKET).remove([pathFile]);
          failed.push(`${file.name}: ${metaErr.message}`);
          continue;
        }
        successCount++;
      }

      if (successCount > 0) {
        showToast(
          `${successCount} file arsip berhasil diunggah.${
            failed.length ? ` (${failed.length} gagal)` : ''
          }`,
          failed.length ? 'warning' : 'success'
        );
        setArsipFiles([]);
        setArsipMeta({
          nama_dokumen: '',
          jenis_dokumen: '',
          nomor_dokumen: '',
          tanggal_dokumen: '',
          deskripsi: '',
        });
        await loadArsipDocs(selectedArsipKsId);
      } else {
        showToast('Gagal mengunggah: ' + failed.join(' | '), 'error');
      }
    } finally {
      setUploadingArsip(false);
    }
  };

  const handleOpenArsipDoc = async (dok: KemitraanDokRow) => {
    try {
      const { data, error } = await supabaseClient.storage
        .from(BUCKET)
        .createSignedUrl(dok.path_file, 3600);
      if (error) throw error;
      setPreviewDoc({
        title: dok.nama_dokumen || dok.nama_file || 'Dokumen Kemitraan',
        url: data.signedUrl,
        mimeType: dok.tipe_file || undefined,
        fileName: dok.nama_file || 'dokumen-kemitraan',
      });
    } catch (err) {
      showToast('Gagal membuka dokumen: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleEditArsipTitle = async (dok: KemitraanDokRow) => {
    const nextTitle = await promptInput({
      title: 'Edit Nama Dokumen Arsip',
      message: 'Masukkan nama dokumen yang baru:',
      defaultValue: dok.nama_dokumen || dok.nama_file || '',
    });
    if (nextTitle === null) return;
    try {
      const { error } = await supabaseClient
        .from('kemitraan_dokumen')
        .update({ nama_dokumen: nextTitle.trim() || dok.nama_file })
        .eq('id_dokumen', dok.id_dokumen);
      if (error) throw error;
      showToast('Metadata arsip diperbarui.', 'success');
      await loadArsipDocs(dok.id_kemitraan);
    } catch (err) {
      showToast('Gagal memperbarui arsip: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleReplaceArsipFile = (dok: KemitraanDokRow) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx';
    input.onchange = async () => {
      const fileBaru = input.files?.[0];
      if (!fileBaru) return;
      if (fileBaru.size > 10 * 1024 * 1024) {
        showToast('Ukuran file pengganti maksimal 10 MB.', 'warning');
        return;
      }
      const safeName = fileBaru.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const pathBaru = `${dok.id_kemitraan}/${Date.now()}_ganti_${safeName}`;
      let uploaded = false;
      try {
        const { error: upErr } = await supabaseClient.storage
          .from(BUCKET)
          .upload(pathBaru, fileBaru, {
            cacheControl: '3600',
            upsert: false,
            contentType: fileBaru.type || undefined,
          });
        if (upErr) throw upErr;
        uploaded = true;

        const { error: dbErr } = await supabaseClient
          .from('kemitraan_dokumen')
          .update({
            nama_file: fileBaru.name,
            path_file: pathBaru,
            ukuran_file: fileBaru.size,
            tipe_file: fileBaru.type || null,
          })
          .eq('id_dokumen', dok.id_dokumen);
        if (dbErr) throw dbErr;

        if (dok.path_file) {
          await supabaseClient.storage.from(BUCKET).remove([dok.path_file]);
        }
        showToast('File arsip berhasil diganti.', 'success');
        await loadArsipDocs(dok.id_kemitraan);
      } catch (err) {
        if (uploaded) {
          await supabaseClient.storage.from(BUCKET).remove([pathBaru]);
        }
        showToast('Gagal mengganti file arsip: ' + safeErrorMessage(err), 'error');
      }
    };
    input.click();
  };

  const handleDeleteArsip = async (dok: KemitraanDokRow) => {
    const ok = await confirmAction({
      title: 'Hapus Arsip Dokumen',
      message: `Hapus permanen arsip "${dok.nama_file || dok.nama_dokumen || 'Dokumen'}"?`,
      confirmLabel: 'Hapus Arsip',
      danger: true,
    });
    if (!ok) return;
    try {
      let query = supabaseClient
        .from('kemitraan_dokumen')
        .delete()
        .eq('id_dokumen', dok.id_dokumen)
        .eq('id_kemitraan', dok.id_kemitraan);
      query = dok.path_file == null ? query.is('path_file', null) : query.eq('path_file', dok.path_file);
      const { data, error } = await query.select('id_dokumen, path_file').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Arsip sudah berubah atau izin hapus tidak tersedia.');
      if (data.path_file) {
        await supabaseClient.storage.from(BUCKET).remove([data.path_file]);
      }
      showToast('Arsip berhasil dihapus.', 'success');
      await loadArsipDocs(dok.id_kemitraan);
      if (detailKs?.id_kemitraan === dok.id_kemitraan) {
        setDetailDocs((prev) => prev.filter((x) => x.id_dokumen !== dok.id_dokumen));
      }
    } catch (err) {
      showToast('Gagal menghapus arsip: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleExportRekapExcel = async () => {
    setExportingExcel(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Rekap Kemitraan');
      const startRow = applyKopSuratExcel(
        wb,
        ws,
        8,
        'REKAPITULASI KEMITRAAN UMKM TARAPTI',
        [`Dicetak tanggal: ${formatTanggalID(todayWIB())}`]
      );

      const headers = [
        'No',
        'Nama Kerja Sama',
        'Mitra',
        'Bentuk',
        'Bidang',
        'Tanggal Mulai',
        'Tanggal Berakhir',
        'Status',
      ];
      const hdrRow = ws.getRow(startRow);
      headers.forEach((h, i) => {
        const c = hdrRow.getCell(i + 1);
        c.value = h;
        c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C81' } };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      });
      hdrRow.height = 24;

      filteredKemitraan.forEach((item, idx) => {
        const row = ws.getRow(startRow + 1 + idx);
        const mitraNm =
          item.nama_mitra || (item.id_mitra && mitraMap.get(item.id_mitra)?.nama_mitra) || '-';
        [
          idx + 1,
          item.nama_kerja_sama,
          mitraNm,
          item.bentuk_kerja_sama || '-',
          item.bidang_kerja_sama || '-',
          formatTanggalID(item.tanggal_mulai),
          formatTanggalID(item.tanggal_berakhir),
          item.status_kemitraan || '-',
        ].forEach((val, i) => {
          row.getCell(i + 1).value = val;
        });
      });

      ws.columns.forEach((col, i) => {
        col.width = i === 0 ? 6 : i === 1 || i === 2 ? 28 : 18;
      });

      const buf = await wb.xlsx.writeBuffer();
      downloadBlob(
        new Blob([buf], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        'TARAPTI_Rekap_Kemitraan_UMKM.xlsx'
      );
      showToast('Rekap Excel kemitraan berhasil diunduh.', 'success');
    } catch (err) {
      showToast('Gagal mengekspor Excel: ' + safeErrorMessage(err), 'error');
    } finally {
      setExportingExcel(false);
    }
  };

  const ksColumns: ColumnDef<KemitraanRow>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_, idx) => <span className="font-mono text-xs text-slate-500">{idx + 1}</span>,
      },
      {
        key: 'nama_kerja_sama',
        header: 'Kerja Sama & Mitra',
        searchableText: (r) => {
          const m = r.nama_mitra || (r.id_mitra && mitraMap.get(r.id_mitra)?.nama_mitra) || '';
          return `${r.nama_kerja_sama} ${m}`;
        },
        render: (r) => {
          const m = r.nama_mitra || (r.id_mitra && mitraMap.get(r.id_mitra)?.nama_mitra) || '-';
          return (
            <div>
              <p className="font-semibold text-slate-900">{r.nama_kerja_sama}</p>
              <p className="text-xs text-slate-500">{m}</p>
            </div>
          );
        },
      },
      {
        key: 'bentuk',
        header: 'Bentuk / Bidang',
        searchableText: (r) => `${r.bentuk_kerja_sama || ''} ${r.bidang_kerja_sama || ''}`,
        render: (r) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{r.bentuk_kerja_sama || '-'}</p>
            <p className="text-slate-500">{r.bidang_kerja_sama || '-'}</p>
          </div>
        ),
      },
      {
        key: 'periode',
        header: 'Periode',
        render: (r) => (
          <div className="text-xs whitespace-nowrap">
            <p>Mulai: {formatTanggalID(r.tanggal_mulai)}</p>
            <p className="text-slate-500">Akhir: {formatTanggalID(r.tanggal_berakhir)}</p>
          </div>
        ),
      },
      {
        key: 'status_kemitraan',
        header: 'Status',
        filterLabel: 'Status',
        filterValue: (r) => r.status_kemitraan || '',
        render: (r) => <StatusBadge value={r.status_kemitraan} />,
      },
      {
        key: 'aksi',
        header: 'Aksi',
        render: (r) => (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => openDetailKs(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <Eye className="h-3.5 w-3.5" />
              Detail
            </button>
            <button
              type="button"
              onClick={() => openEditKs(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDeleteKs(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        ),
      },
    ],
    [mitraMap]
  );

  const mitraColumns: ColumnDef<MitraRow>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_, idx) => <span className="font-mono text-xs text-slate-500">{idx + 1}</span>,
      },
      {
        key: 'nama_mitra',
        header: 'Nama Mitra',
        searchableText: (r) => `${r.nama_mitra} ${r.bidang_mitra || ''}`,
        render: (r) => (
          <div>
            <p className="font-semibold text-slate-900">{r.nama_mitra}</p>
            <p className="text-xs text-slate-500">{r.jenis_mitra || '-'}</p>
          </div>
        ),
      },
      {
        key: 'kontak',
        header: 'Kontak',
        searchableText: (r) => `${r.kontak_person || ''} ${r.no_hp || ''}`,
        render: (r) => (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{r.kontak_person || '-'}</p>
            <p className="text-slate-500">{r.no_hp || r.email || '-'}</p>
          </div>
        ),
      },
      {
        key: 'status_mitra',
        header: 'Status',
        render: (r) => <StatusBadge value={r.status_mitra} />,
      },
      {
        key: 'aksi',
        header: 'Aksi',
        render: (r) => (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => openMitraModal(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDeleteMitra(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kemitraan UMKM"
        description="Pendataan mitra, pencatatan kerja sama, keterlibatan UMKM, dan arsip dokumentasi kemitraan."
        icon={<Handshake className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={handleExportRekapExcel}
              disabled={exportingExcel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              {exportingExcel ? 'Menyiapkan...' : 'Unduh Rekap Excel'}
            </button>
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Mitra</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatAngkaID.format(counts.mitra)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total Kerja Sama</p>
          <p className="mt-1 text-2xl font-extrabold text-[#0F4C81]">
            {formatAngkaID.format(counts.kerjaSama)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Kerja Sama Berjalan</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {formatAngkaID.format(counts.berjalan)}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['kerjasama', 'Daftar Kerja Sama'],
            ['form', editingKsId ? 'Edit Kerja Sama' : 'Catat Kerja Sama'],
            ['mitra', 'Data Mitra'],
            ['arsip', 'Arsip Dokumentasi'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              if (key === 'form' && subTab !== 'form' && !editingKsId) resetKsForm();
              setSubTab(key);
            }}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
              subTab === key
                ? 'bg-[#0F4C81] text-white shadow-xs'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'kerjasama' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <DataTable
            data={filteredKemitraan}
            columns={ksColumns}
            keyField={(r) => r.id_kemitraan}
            loading={loading}
            searchPlaceholder="Cari nama kerja sama, mitra, atau bidang..."
            extraFilters={
              <label className="text-xs font-semibold text-slate-600">
                Masa Berlaku
                <select
                  value={masaFilter}
                  onChange={(e) => setMasaFilter(e.target.value)}
                  className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  <option value="">Semua</option>
                  <option value="segera">Berakhir ≤ 30 Hari</option>
                  <option value="lewat">Sudah Lewat Tanggal Berakhir</option>
                </select>
              </label>
            }
          />
        </div>
      )}

      {subTab === 'form' && (
        <form
          onSubmit={handleSaveKs}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">
              {editingKsId ? 'Edit Kerja Sama UMKM' : 'Catat Kerja Sama Baru'}
            </h2>
            {editingKsId && (
              <button
                type="button"
                onClick={resetKsForm}
                className="text-xs font-semibold text-slate-600 hover:underline"
              >
                Batal Edit & Buat Baru
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Mitra Kerja Sama
              <select
                value={ksForm.id_mitra}
                onChange={(e) => setKsForm((p) => ({ ...p, id_mitra: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Pilih mitra</option>
                {mitraList.map((m) => (
                  <option key={m.id_mitra} value={m.id_mitra}>
                    {m.nama_mitra}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Nama Kerja Sama <span className="text-rose-500">*</span>
              <input
                type="text"
                required
                value={ksForm.nama_kerja_sama}
                onChange={(e) => setKsForm((p) => ({ ...p, nama_kerja_sama: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Bentuk Kerja Sama
              <select
                value={ksForm.bentuk_kerja_sama}
                onChange={(e) => setKsForm((p) => ({ ...p, bentuk_kerja_sama: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Pilih bentuk</option>
                {BENTUK_KERJA_SAMA.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Bidang Kerja Sama
              <input
                type="text"
                value={ksForm.bidang_kerja_sama}
                onChange={(e) => setKsForm((p) => ({ ...p, bidang_kerja_sama: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Mulai
              <input
                type="date"
                value={ksForm.tanggal_mulai}
                onChange={(e) => setKsForm((p) => ({ ...p, tanggal_mulai: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Berakhir
              <input
                type="date"
                value={ksForm.tanggal_berakhir}
                onChange={(e) => setKsForm((p) => ({ ...p, tanggal_berakhir: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Status Kerja Sama
              <select
                value={ksForm.status_kemitraan}
                onChange={(e) => setKsForm((p) => ({ ...p, status_kemitraan: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {STATUS_KEMITRAAN.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Hasil Kerja Sama
              <input
                type="text"
                value={ksForm.hasil_kerja_sama}
                onChange={(e) => setKsForm((p) => ({ ...p, hasil_kerja_sama: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Keterangan
              <textarea
                rows={2}
                value={ksForm.keterangan}
                onChange={(e) => setKsForm((p) => ({ ...p, keterangan: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-800">UMKM yang Terlibat</p>
              <button
                type="button"
                onClick={() =>
                  setKsUmkmRows((prev) => [
                    ...prev,
                    { id_umkm: '', peran_umkm: '', hasil_umkm: '' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0B5A54]"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Baris UMKM
              </button>
            </div>
            {ksUmkmRows.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada UMKM yang ditambahkan.</p>
            ) : (
              <div className="space-y-2.5">
                {ksUmkmRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2.5 rounded-xl border border-slate-200 bg-white p-3 items-end"
                  >
                    <div className="md:col-span-5">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        UMKM
                      </label>
                      <SearchableSelect
                        options={umkmSelectOptions}
                        value={row.id_umkm}
                        onChange={(val) =>
                          setKsUmkmRows((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, id_umkm: val } : r))
                          )
                        }
                        placeholder="Pilih UMKM..."
                      />
                    </div>
                    <label className="md:col-span-3 text-[11px] font-semibold text-slate-600">
                      Peran UMKM
                      <input
                        type="text"
                        value={row.peran_umkm || ''}
                        onChange={(e) =>
                          setKsUmkmRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, peran_umkm: e.target.value } : r
                            )
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-normal"
                      />
                    </label>
                    <label className="md:col-span-3 text-[11px] font-semibold text-slate-600">
                      Hasil UMKM
                      <input
                        type="text"
                        value={row.hasil_umkm || ''}
                        onChange={(e) =>
                          setKsUmkmRows((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, hasil_umkm: e.target.value } : r
                            )
                          )
                        }
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-normal"
                      />
                    </label>
                    <div className="md:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setKsUmkmRows((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded-lg bg-rose-50 p-2 text-rose-700 hover:bg-rose-100"
                        title="Hapus baris"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetKsForm}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={savingKs}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingKs ? 'Menyimpan...' : 'Simpan Kerja Sama'}
            </button>
          </div>
        </form>
      )}

      {subTab === 'mitra' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#0F4C81]" />
              <h2 className="text-base font-bold text-slate-900">Daftar Master Mitra</h2>
            </div>
            <button
              type="button"
              onClick={() => openMitraModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B3860]"
            >
              <Plus className="h-4 w-4" />
              Tambah Mitra
            </button>
          </div>
          <DataTable
            data={mitraList}
            columns={mitraColumns}
            keyField={(r) => r.id_mitra}
            loading={loading}
            searchPlaceholder="Cari nama mitra, kontak, atau bidang..."
          />
        </div>
      )}

      {subTab === 'arsip' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleUploadArsip}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <FileArchive className="h-4 w-4 text-[#0F4C81]" />
              <h2 className="text-sm font-bold text-slate-900">Unggah Arsip Dokumen Kerja Sama</h2>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Pilih Kerja Sama *
              <select
                required
                value={selectedArsipKsId}
                onChange={(e) => setSelectedArsipKsId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              >
                <option value="">Pilih kerja sama...</option>
                {kemitraanList.map((k) => (
                  <option key={k.id_kemitraan} value={k.id_kemitraan}>
                    {k.nama_kerja_sama}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Judul / Nama Dokumen
              <input
                type="text"
                value={arsipMeta.nama_dokumen}
                onChange={(e) => setArsipMeta((p) => ({ ...p, nama_dokumen: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Jenis Dokumen
                <input
                  type="text"
                  placeholder="MoU / PKS / Foto"
                  value={arsipMeta.jenis_dokumen}
                  onChange={(e) => setArsipMeta((p) => ({ ...p, jenis_dokumen: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Nomor Dokumen
                <input
                  type="text"
                  value={arsipMeta.nomor_dokumen}
                  onChange={(e) => setArsipMeta((p) => ({ ...p, nomor_dokumen: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Tanggal Dokumen
              <input
                type="date"
                value={arsipMeta.tanggal_dokumen}
                onChange={(e) => setArsipMeta((p) => ({ ...p, tanggal_dokumen: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Deskripsi
              <textarea
                rows={2}
                value={arsipMeta.deskripsi}
                onChange={(e) => setArsipMeta((p) => ({ ...p, deskripsi: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Pilih File (Maks 10 MB/file) *
              <input
                type="file"
                multiple
                onChange={(e) => setArsipFiles(Array.from(e.target.files || []))}
                className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
              />
            </label>

            <button
              type="submit"
              disabled={uploadingArsip}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {uploadingArsip ? 'Mengunggah...' : 'Unggah Dokumentasi'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Daftar Arsip Tersimpan</h3>
            {!selectedArsipKsId ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                Pilih kerja sama di sebelah kiri untuk melihat arsip dokumentasinya.
              </p>
            ) : loadingArsip ? (
              <p className="text-xs text-slate-500 py-6 text-center">Memuat arsip dokumen...</p>
            ) : arsipList.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada dokumentasi untuk kerja sama ini.
              </p>
            ) : (
              <div className="space-y-3">
                {arsipList.map((d) => (
                  <div
                    key={d.id_dokumen}
                    className="rounded-xl border border-slate-200 p-4 space-y-1.5"
                  >
                    <p className="font-bold text-slate-900 text-sm">
                      {d.nama_dokumen || d.nama_file || 'Dokumen'}
                    </p>
                    <p className="text-xs text-slate-600">
                      {[
                        d.jenis_dokumen || 'Dokumen',
                        d.nomor_dokumen ? `No. ${d.nomor_dokumen}` : null,
                        formatTanggalID(d.tanggal_dokumen),
                        formatFileSize(d.ukuran_file),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {d.deskripsi && <p className="text-xs text-slate-500">{d.deskripsi}</p>}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenArsipDoc(d)}
                        className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-[#0F4C81] hover:bg-sky-100"
                      >
                        Lihat / Unduh
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditArsipTitle(d)}
                        className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        Edit Judul
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReplaceArsipFile(d)}
                        className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        Ganti File
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteArsip(d)}
                        className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Hapus Arsip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mitra Form Modal */}
      <Modal
        open={mitraModalOpen}
        onClose={() => setMitraModalOpen(false)}
        title={editingMitraId ? 'Edit Data Mitra' : 'Tambah Mitra Baru'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveMitra} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Nama Mitra *
              <input
                type="text"
                required
                value={mitraForm.nama_mitra}
                onChange={(e) => setMitraForm((p) => ({ ...p, nama_mitra: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Jenis Mitra
              <input
                type="text"
                placeholder="Perusahaan / Perbankan / Kampus / Komunitas"
                value={mitraForm.jenis_mitra}
                onChange={(e) => setMitraForm((p) => ({ ...p, jenis_mitra: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Bidang Mitra
              <input
                type="text"
                value={mitraForm.bidang_mitra}
                onChange={(e) => setMitraForm((p) => ({ ...p, bidang_mitra: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Kontak Person
              <input
                type="text"
                value={mitraForm.kontak_person}
                onChange={(e) => setMitraForm((p) => ({ ...p, kontak_person: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              No. HP
              <input
                type="tel"
                value={mitraForm.no_hp}
                onChange={(e) => setMitraForm((p) => ({ ...p, no_hp: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Email
              <input
                type="email"
                value={mitraForm.email}
                onChange={(e) => setMitraForm((p) => ({ ...p, email: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Status
              <select
                value={mitraForm.status_mitra}
                onChange={(e) => setMitraForm((p) => ({ ...p, status_mitra: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Alamat
              <textarea
                rows={2}
                value={mitraForm.alamat}
                onChange={(e) => setMitraForm((p) => ({ ...p, alamat: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Keterangan
              <textarea
                rows={2}
                value={mitraForm.keterangan}
                onChange={(e) => setMitraForm((p) => ({ ...p, keterangan: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setMitraModalOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingMitra}
              className="rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
            >
              {savingMitra ? 'Menyimpan...' : 'Simpan Mitra'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Kerja Sama Modal */}
      <Modal
        open={Boolean(detailKs)}
        onClose={() => setDetailKs(null)}
        title="Detail Kerja Sama UMKM"
        subtitle={detailKs?.nama_kerja_sama}
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              disabled={detailLoading}
              onClick={handlePrintKs}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5A54] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" />
              Cetak Detail A4
            </button>
            <button
              type="button"
              onClick={() => setDetailKs(null)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Tutup
            </button>
          </>
        }
      >
        {detailKs && (
          <div className="space-y-5">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {[
                ['Nama Kerja Sama', detailKs.nama_kerja_sama],
                [
                  'Mitra',
                  detailKs.nama_mitra ||
                    (detailKs.id_mitra && mitraMap.get(detailKs.id_mitra)?.nama_mitra) ||
                    '-',
                ],
                ['Bentuk Kerja Sama', detailKs.bentuk_kerja_sama || '-'],
                ['Bidang Kerja Sama', detailKs.bidang_kerja_sama || '-'],
                ['Tanggal Mulai', formatTanggalID(detailKs.tanggal_mulai)],
                ['Tanggal Berakhir', formatTanggalID(detailKs.tanggal_berakhir)],
                ['Status', <StatusBadge key="s" value={detailKs.status_kemitraan} />],
                ['Hasil Kerja Sama', detailKs.hasil_kerja_sama || '-'],
                ['Keterangan', detailKs.keterangan || '-'],
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-500">{lbl}</span>
                  <span className="sm:col-span-2 text-slate-800">{val}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                UMKM Terlibat ({detailRel.length})
              </h4>
              {detailLoading ? (
                <p className="text-xs text-slate-500">Memuat UMKM...</p>
              ) : detailRel.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada UMKM yang terhubung.</p>
              ) : (
                <div className="space-y-2">
                  {detailRel.map((rel, i) => {
                    const u = umkmMap.get(rel.id_umkm);
                    return (
                      <div key={i} className="rounded-xl border border-slate-200 p-3 text-sm">
                        <p className="font-bold text-slate-900">
                          {u?.nama_usaha || rel.id_umkm} — {u?.nama_pelaku_usaha || '-'}
                        </p>
                        {rel.peran_umkm && (
                          <p className="text-xs text-slate-600 mt-0.5">Peran: {rel.peran_umkm}</p>
                        )}
                        {rel.hasil_umkm && (
                          <p className="text-xs text-slate-600">Hasil: {rel.hasil_umkm}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Dokumentasi & Arsip ({detailDocs.length})
              </h4>
              {detailDocs.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada dokumentasi arsip.</p>
              ) : (
                <div className="space-y-2">
                  {detailDocs.map((d) => (
                    <div
                      key={d.id_dokumen}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold text-slate-800">
                        {d.nama_dokumen || d.nama_file}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenArsipDoc(d)}
                        className="rounded-lg bg-sky-50 px-3 py-1 text-xs font-semibold text-[#0F4C81] hover:bg-sky-100"
                      >
                        Lihat Dokumen
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
