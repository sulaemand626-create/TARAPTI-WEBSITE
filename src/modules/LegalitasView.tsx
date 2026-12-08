import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Edit3,
  Eye,
  FileCheck2,
  FilePlus2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import { LEGALITAS_JENIS_OPTIONS, LEGALITAS_STATUS_OPTIONS } from '../lib/constants';
import {
  formatAngkaID,
  formatTanggalID,
  formatTanggalInput,
  generateUUID,
  shiftDate,
  todayWIB,
} from '../lib/formatters';
import { DeepLinkFilter, UserRole } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { DocumentPreviewModal, PreviewDocState } from '../components/ui/DocumentPreviewModal';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

interface UmkmOptionRow {
  id_umkm: string;
  nama_usaha: string | null;
  nama_pelaku_usaha: string | null;
  kecamatan: string | null;
}

interface LegalitasDokRow {
  id_dokumen?: string;
  id_legalitas?: string;
  nama_file: string | null;
  path_file: string;
  tipe_file?: string | null;
  ukuran_file?: number | null;
}

interface LegalitasRow {
  id_legalitas: string;
  id_umkm: string;
  jenis_legalitas: string | null;
  status_legalitas: string | null;
  nama_dokumen: string | null;
  nomor_dokumen: string | null;
  instansi_penerbit: string | null;
  tanggal_pengajuan: string | null;
  tanggal_terbit: string | null;
  tanggal_berakhir: string | null;
  url_dokumen: string | null;
  keterangan: string | null;
  created_at?: string;
  umkm_legalitas_dokumen?: LegalitasDokRow[];
  master_umkm?: UmkmOptionRow | UmkmOptionRow[] | null;
}

interface DraftCard {
  uid: string;
  jenis: string;
  status: string;
  nama: string;
  nomor: string;
  instansi: string;
  pengajuan: string;
  terbit: string;
  berakhir: string;
  keterangan: string;
  files: File[];
}

const ALLOWED_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const EXT_MAP: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const createEmptyCard = (): DraftCard => ({
  uid: generateUUID(),
  jenis: '',
  status: '',
  nama: '',
  nomor: '',
  instansi: '',
  pengajuan: '',
  terbit: '',
  berakhir: '',
  keterangan: '',
  files: [],
});

export function LegalitasView({
  role,
  deepLinkFilter,
  onNotificationChanged,
}: {
  role: UserRole;
  deepLinkFilter?: DeepLinkFilter | null;
  onNotificationChanged?: () => void;
}) {
  const { showToast } = useToast();
  const { confirmAction } = useDialog();
  const isPetugas = role === 'petugas';

  const [tab, setTab] = useState<'daftar' | 'tambah'>('daftar');
  const [rows, setRows] = useState<LegalitasRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [umkmList, setUmkmList] = useState<UmkmOptionRow[]>([]);

  // Filters
  const [statusFilter, setStatusFilter] = useState('');
  const [masaFilter, setMasaFilter] = useState('');

  // Form batch create
  const [selectedUmkmId, setSelectedUmkmId] = useState('');
  const [cards, setCards] = useState<DraftCard[]>(() => [createEmptyCard()]);
  const [savingBatch, setSavingBatch] = useState(false);

  // Detail modal
  const [detailRow, setDetailRow] = useState<LegalitasRow | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const [openingPath, setOpeningPath] = useState<string | null>(null);

  // Edit modal
  const [editRow, setEditRow] = useState<LegalitasRow | null>(null);
  const [editForm, setEditForm] = useState({
    jenis_legalitas: '',
    status_legalitas: '',
    nama_dokumen: '',
    nomor_dokumen: '',
    instansi_penerbit: '',
    tanggal_pengajuan: '',
    tanggal_terbit: '',
    tanggal_berakhir: '',
    keterangan: '',
  });
  const [editNewFiles, setEditNewFiles] = useState<File[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data, error }, { data: umkmData, error: umkmErr }] = await Promise.all([
        tpSemua<LegalitasRow>((from, to) =>
          supabaseClient
            .from('umkm_legalitas')
            .select('*, umkm_legalitas_dokumen (*), master_umkm (*)')
            .order('created_at', { ascending: false })
            .range(from, to)
        ),
        tpSemua<UmkmOptionRow>((from, to) =>
          supabaseClient
            .from('master_umkm')
            .select('id_umkm, nama_usaha, nama_pelaku_usaha, kecamatan')
            .order('nama_usaha', { ascending: true })
            .range(from, to)
        ),
      ]);
      if (error) throw error;
      if (umkmErr) throw umkmErr;
      setRows(data || []);
      setUmkmList(umkmData || []);
    } catch (err) {
      showToast('Gagal memuat data legalitas: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (deepLinkFilter?.key === 'legalitas-masa') {
      setTab('daftar');
      setMasaFilter(deepLinkFilter.value);
    }
  }, [deepLinkFilter]);

  const getProfil = (item: LegalitasRow): UmkmOptionRow | null => {
    if (!item.master_umkm) return null;
    return Array.isArray(item.master_umkm) ? item.master_umkm[0] || null : item.master_umkm;
  };

  const getDokList = (item: LegalitasRow): LegalitasDokRow[] => {
    const list = Array.isArray(item.umkm_legalitas_dokumen)
      ? [...item.umkm_legalitas_dokumen]
      : [];
    if (list.length === 0 && item.url_dokumen) {
      list.push({
        nama_file: item.nama_dokumen || 'Dokumen pendukung',
        path_file: item.url_dokumen,
      });
    }
    return list;
  };

  const today = useMemo(() => todayWIB(), []);
  const limit60 = useMemo(() => shiftDate(today, 60), [today]);

  const filteredRows = useMemo(() => {
    return rows.filter((item) => {
      if (statusFilter && item.status_legalitas !== statusFilter) return false;
      if (masaFilter) {
        if (item.status_legalitas !== 'Terbit') return false;
        const akhir = String(item.tanggal_berakhir || '').slice(0, 10);
        if (!akhir) return false;
        if (masaFilter === 'lewat' && !(akhir < today)) return false;
        if (masaFilter === 'segera' && !(akhir >= today && akhir <= limit60)) return false;
      }
      return true;
    });
  }, [rows, statusFilter, masaFilter, today, limit60]);

  const umkmSelectOptions = useMemo(
    () =>
      umkmList.map((u) => ({
        value: u.id_umkm,
        label: `${u.nama_usaha || 'Tanpa Nama Usaha'} — ${u.nama_pelaku_usaha || '-'}`,
        sublabel: `${u.id_umkm} · ${u.kecamatan || '-'}`,
      })),
    [umkmList]
  );

  const openDocument = async (dok: LegalitasDokRow, title: string) => {
    setOpeningPath(dok.path_file);
    try {
      const { data, error } = await supabaseClient.storage
        .from('dokumen-umkm')
        .createSignedUrl(dok.path_file, 300);
      if (error) throw error;
      setPreviewDoc({
        title,
        url: data.signedUrl,
        mimeType: dok.tipe_file || undefined,
        fileName: dok.nama_file || 'dokumen-legalitas',
      });
    } catch (err) {
      showToast('Dokumen tidak dapat dibuka: ' + safeErrorMessage(err), 'error');
    } finally {
      setOpeningPath(null);
    }
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBatch || isPetugas) return;
    if (!selectedUmkmId) {
      showToast('Pilih UMKM terlebih dahulu.', 'warning');
      return;
    }
    if (cards.length === 0) {
      showToast('Tambahkan minimal satu kartu legalitas.', 'warning');
      return;
    }

    const prepared: Array<{
      id_legalitas: string;
      card: DraftCard;
      validFiles: Array<{ file: File; tipe: string; ext: string }>;
    }> = [];

    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      if (!c.jenis || !c.status) {
        showToast(`Pilih jenis dan status pada kartu legalitas ke-${i + 1}.`, 'warning');
        return;
      }
      const validFiles: Array<{ file: File; tipe: string; ext: string }> = [];
      for (const f of c.files) {
        const tipe = f.type.toLowerCase();
        if (!ALLOWED_MIME.has(tipe)) {
          showToast(`Format "${f.name}" tidak didukung. Gunakan PDF, JPG, atau PNG.`, 'error');
          return;
        }
        if (f.size > 10 * 1024 * 1024) {
          showToast(`Ukuran "${f.name}" melebihi batas 10 MB per file.`, 'error');
          return;
        }
        validFiles.push({ file: f, tipe, ext: EXT_MAP[tipe] || 'pdf' });
      }
      prepared.push({ id_legalitas: generateUUID(), card: c, validFiles });
    }

    setSavingBatch(true);
    const uploadedPaths: string[] = [];
    const insertedIds: string[] = [];

    try {
      for (const entry of prepared) {
        const docsToSave: Array<{
          id_legalitas: string;
          nama_file: string;
          path_file: string;
          tipe_file: string;
          ukuran_file: number;
        }> = [];

        for (const { file, tipe, ext } of entry.validFiles) {
          const pathFile = `legalitas/${selectedUmkmId}/${entry.id_legalitas}/${generateUUID()}.${ext}`;
          const { error: upErr } = await supabaseClient.storage
            .from('dokumen-umkm')
            .upload(pathFile, file, { cacheControl: '3600', upsert: false, contentType: tipe });
          if (upErr) throw upErr;
          uploadedPaths.push(pathFile);
          docsToSave.push({
            id_legalitas: entry.id_legalitas,
            nama_file: file.name,
            path_file: pathFile,
            tipe_file: tipe,
            ukuran_file: file.size,
          });
        }

        const now = new Date().toISOString();
        const { error: insErr } = await supabaseClient.from('umkm_legalitas').insert({
          id_legalitas: entry.id_legalitas,
          created_at: now,
          updated_at: now,
          id_umkm: selectedUmkmId,
          jenis_legalitas: entry.card.jenis,
          status_legalitas: entry.card.status,
          nama_dokumen: entry.card.nama.trim() || docsToSave[0]?.nama_file || null,
          nomor_dokumen: entry.card.nomor.trim() || null,
          instansi_penerbit: entry.card.instansi.trim() || null,
          tanggal_pengajuan: entry.card.pengajuan || null,
          tanggal_terbit: entry.card.terbit || null,
          tanggal_berakhir: entry.card.berakhir || null,
          url_dokumen: docsToSave[0]?.path_file || null,
          keterangan: entry.card.keterangan.trim() || null,
        });
        if (insErr) throw insErr;
        insertedIds.push(entry.id_legalitas);

        if (docsToSave.length > 0) {
          const { error: docErr } = await supabaseClient
            .from('umkm_legalitas_dokumen')
            .insert(docsToSave);
          if (docErr) throw docErr;
        }
      }

      showToast(
        `Berhasil menyimpan ${prepared.length} catatan legalitas untuk UMKM ini.`,
        'success'
      );
      setCards([createEmptyCard()]);
      setTab('daftar');
      onNotificationChanged?.();
      await loadData();
    } catch (err) {
      if (insertedIds.length > 0) {
        await supabaseClient.from('umkm_legalitas').delete().in('id_legalitas', insertedIds);
      }
      if (uploadedPaths.length > 0) {
        await supabaseClient.storage.from('dokumen-umkm').remove(uploadedPaths);
      }
      showToast('Gagal menyimpan legalitas: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingBatch(false);
    }
  };

  const openEditModal = (item: LegalitasRow) => {
    setEditRow(item);
    setEditNewFiles([]);
    setEditForm({
      jenis_legalitas: item.jenis_legalitas || '',
      status_legalitas: item.status_legalitas || '',
      nama_dokumen: item.nama_dokumen || '',
      nomor_dokumen: item.nomor_dokumen || '',
      instansi_penerbit: item.instansi_penerbit || '',
      tanggal_pengajuan: formatTanggalInput(item.tanggal_pengajuan),
      tanggal_terbit: formatTanggalInput(item.tanggal_terbit),
      tanggal_berakhir: formatTanggalInput(item.tanggal_berakhir),
      keterangan: item.keterangan || '',
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow || savingEdit || isPetugas) return;
    if (!editForm.jenis_legalitas || !editForm.status_legalitas) {
      showToast('Jenis dan status legalitas wajib diisi.', 'warning');
      return;
    }

    const validFiles: Array<{ file: File; tipe: string; ext: string }> = [];
    for (const f of editNewFiles) {
      const tipe = f.type.toLowerCase();
      if (!ALLOWED_MIME.has(tipe)) {
        showToast(`Format "${f.name}" tidak didukung. Gunakan PDF, JPG, atau PNG.`, 'error');
        return;
      }
      if (f.size > 10 * 1024 * 1024) {
        showToast(`Ukuran "${f.name}" melebihi batas 10 MB per file.`, 'error');
        return;
      }
      validFiles.push({ file: f, tipe, ext: EXT_MAP[tipe] || 'pdf' });
    }

    setSavingEdit(true);
    const uploadedDocs: Array<{
      id_dokumen: string;
      id_legalitas: string;
      nama_file: string;
      path_file: string;
      tipe_file: string;
      ukuran_file: number;
    }> = [];
    let docsInserted = false;

    try {
      for (const { file, tipe, ext } of validFiles) {
        const pathFile = `legalitas/${editRow.id_umkm}/${editRow.id_legalitas}/${generateUUID()}.${ext}`;
        const { error: upErr } = await supabaseClient.storage
          .from('dokumen-umkm')
          .upload(pathFile, file, { cacheControl: '3600', upsert: false, contentType: tipe });
        if (upErr) throw upErr;

        uploadedDocs.push({
          id_dokumen: generateUUID(),
          id_legalitas: editRow.id_legalitas,
          nama_file: file.name,
          path_file: pathFile,
          tipe_file: tipe,
          ukuran_file: file.size,
        });
      }

      if (uploadedDocs.length > 0) {
        const { error: docErr } = await supabaseClient
          .from('umkm_legalitas_dokumen')
          .insert(uploadedDocs);
        if (docErr) throw docErr;
        docsInserted = true;
      }

      const updatePayload: Record<string, unknown> = {
        jenis_legalitas: editForm.jenis_legalitas,
        status_legalitas: editForm.status_legalitas,
        nama_dokumen: editForm.nama_dokumen.trim() || null,
        nomor_dokumen: editForm.nomor_dokumen.trim() || null,
        instansi_penerbit: editForm.instansi_penerbit.trim() || null,
        tanggal_pengajuan: editForm.tanggal_pengajuan || null,
        tanggal_terbit: editForm.tanggal_terbit || null,
        tanggal_berakhir: editForm.tanggal_berakhir || null,
        keterangan: editForm.keterangan.trim() || null,
        updated_at: new Date().toISOString(),
      };
      if (!editRow.url_dokumen && uploadedDocs.length > 0) {
        updatePayload.url_dokumen = uploadedDocs[0].path_file;
      }

      const { data, error } = await supabaseClient
        .from('umkm_legalitas')
        .update(updatePayload)
        .eq('id_legalitas', editRow.id_legalitas)
        .select('id_legalitas');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Tidak ada data yang diperbarui. Periksa izin update.');
      }

      showToast('Perubahan legalitas UMKM berhasil disimpan.', 'success');
      setEditRow(null);
      onNotificationChanged?.();
      await loadData();
    } catch (err) {
      if (docsInserted && uploadedDocs.length > 0) {
        await supabaseClient
          .from('umkm_legalitas_dokumen')
          .delete()
          .in(
            'id_dokumen',
            uploadedDocs.map((d) => d.id_dokumen)
          );
      }
      if (uploadedDocs.length > 0) {
        await supabaseClient.storage
          .from('dokumen-umkm')
          .remove(uploadedDocs.map((d) => d.path_file));
      }
      showToast('Gagal menyimpan perubahan: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteLegalitas = async (item: LegalitasRow) => {
    const profil = getProfil(item);
    const ok = await confirmAction({
      title: 'Hapus Legalitas UMKM',
      message: `Nama Usaha: ${profil?.nama_usaha || '-'}\nPelaku Usaha: ${profil?.nama_pelaku_usaha || '-'}\nJenis: ${item.jenis_legalitas || '-'}\nNomor: ${item.nomor_dokumen || '-'}\n\nCatatan legalitas dan semua dokumen buktinya akan dihapus permanen.`,
      confirmLabel: 'Hapus Legalitas',
      danger: true,
    });
    if (!ok) return;

    try {
      const paths = new Set<string>(
        (item.umkm_legalitas_dokumen || []).map((d) => d.path_file).filter(Boolean)
      );
      if (item.url_dokumen) paths.add(item.url_dokumen);
      const pathArr = Array.from(paths);

      if (pathArr.length > 0) {
        const { error: stErr } = await supabaseClient.storage
          .from('dokumen-umkm')
          .remove(pathArr);
        if (stErr) throw new Error('Dokumen gagal dihapus dari penyimpanan: ' + stErr.message);
      }

      const { data, error } = await supabaseClient
        .from('umkm_legalitas')
        .delete()
        .eq('id_legalitas', item.id_legalitas)
        .select('id_legalitas');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Catatan tidak terhapus. Periksa izin hapus di Supabase.');
      }

      showToast('Catatan legalitas dan dokumennya berhasil dihapus.', 'success');
      if (detailRow?.id_legalitas === item.id_legalitas) setDetailRow(null);
      onNotificationChanged?.();
      await loadData();
    } catch (err) {
      showToast('Penghapusan legalitas gagal: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleDeleteSingleDoc = async (item: LegalitasRow, dok: LegalitasDokRow) => {
    const ok = await confirmAction({
      title: 'Hapus Dokumen Pendukung',
      message: `Hapus hanya dokumen "${dok.nama_file || 'ini'}"?\nCatatan legalitas dan dokumen lain tetap disimpan.`,
      confirmLabel: 'Hapus Dokumen',
      danger: true,
    });
    if (!ok) return;

    try {
      const remaining = (item.umkm_legalitas_dokumen || []).filter(
        (d) => d.id_dokumen !== dok.id_dokumen && d.path_file !== dok.path_file
      );
      if (item.url_dokumen === dok.path_file) {
        const { error: upErr } = await supabaseClient
          .from('umkm_legalitas')
          .update({
            url_dokumen: remaining[0]?.path_file || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id_legalitas', item.id_legalitas);
        if (upErr) throw upErr;
      }

      if (dok.id_dokumen) {
        const { data, error } = await supabaseClient
          .from('umkm_legalitas_dokumen')
          .delete()
          .eq('id_dokumen', dok.id_dokumen)
          .eq('id_legalitas', item.id_legalitas)
          .select('id_dokumen');
        if (error) throw error;
        if (!data || data.length === 0) throw new Error('Baris dokumen tidak dapat dihapus.');
      }

      const { error: stErr } = await supabaseClient.storage
        .from('dokumen-umkm')
        .remove([dok.path_file]);
      if (stErr) {
        showToast(
          'Metadata dokumen terhapus, tetapi file di storage gagal dihapus: ' + stErr.message,
          'warning'
        );
      } else {
        showToast(`Dokumen "${dok.nama_file || 'pendukung'}" berhasil dihapus.`, 'success');
      }

      await loadData();
      setDetailRow((prev) => {
        if (!prev || prev.id_legalitas !== item.id_legalitas) return prev;
        return {
          ...prev,
          url_dokumen:
            prev.url_dokumen === dok.path_file ? remaining[0]?.path_file || null : prev.url_dokumen,
          umkm_legalitas_dokumen: remaining,
        };
      });
    } catch (err) {
      showToast('Gagal menghapus dokumen: ' + safeErrorMessage(err), 'error');
    }
  };

  const columns: ColumnDef<LegalitasRow>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_, idx) => <span className="font-mono text-xs text-slate-500">{idx + 1}</span>,
      },
      {
        key: 'usaha',
        header: 'UMKM',
        searchableText: (r) => {
          const p = getProfil(r);
          return `${p?.nama_usaha || ''} ${p?.nama_pelaku_usaha || ''}`;
        },
        render: (r) => {
          const p = getProfil(r);
          return (
            <div>
              <p className="font-semibold text-slate-900">{p?.nama_usaha || '-'}</p>
              <p className="text-xs text-slate-500">{p?.nama_pelaku_usaha || '-'}</p>
            </div>
          );
        },
      },
      {
        key: 'jenis_legalitas',
        header: 'Jenis & Nomor',
        searchableText: (r) => `${r.jenis_legalitas || ''} ${r.nomor_dokumen || ''}`,
        render: (r) => (
          <div>
            <p className="font-semibold text-[#0F4C81]">{r.jenis_legalitas || '-'}</p>
            <p className="font-mono text-xs text-slate-500">{r.nomor_dokumen || '-'}</p>
          </div>
        ),
      },
      {
        key: 'masa',
        header: 'Terbit / Berakhir',
        render: (r) => (
          <div className="text-xs space-y-0.5 whitespace-nowrap">
            <p className="text-slate-700">Terbit: {formatTanggalID(r.tanggal_terbit)}</p>
            <p className="text-slate-500">Akhir: {formatTanggalID(r.tanggal_berakhir)}</p>
          </div>
        ),
      },
      {
        key: 'status_legalitas',
        header: 'Status',
        render: (r) => <StatusBadge value={r.status_legalitas} />,
      },
      {
        key: 'dokumen',
        header: 'Dokumen',
        render: (r) => {
          const docs = getDokList(r);
          if (docs.length === 0) {
            return <span className="text-xs text-slate-400">Tidak ada</span>;
          }
          return (
            <div className="flex flex-col gap-1 max-w-[200px]">
              {docs.map((d, i) => (
                <button
                  key={`${d.path_file}-${i}`}
                  type="button"
                  disabled={openingPath === d.path_file}
                  onClick={() => openDocument(d, `${r.jenis_legalitas || 'Legalitas'} — ${d.nama_file || ''}`)}
                  className="truncate rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-left text-xs font-semibold text-[#0F4C81] hover:bg-sky-100 transition"
                >
                  {openingPath === d.path_file ? 'Membuka...' : d.nama_file || 'Lihat Dokumen'}
                </button>
              ))}
            </div>
          );
        },
      },
      {
        key: 'aksi',
        header: 'Aksi',
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDetailRow(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
            >
              <Eye className="h-3.5 w-3.5" />
              Detail
            </button>
            {!isPetugas && (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(r)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteLegalitas(r)}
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
    [isPetugas, openingPath]
  );

  const editJenisOptions = useMemo(() => {
    const base = [...LEGALITAS_JENIS_OPTIONS];
    if (editForm.jenis_legalitas && !base.includes(editForm.jenis_legalitas)) {
      base.push(editForm.jenis_legalitas);
    }
    return base;
  }, [editForm.jenis_legalitas]);

  const editStatusOptions = useMemo(() => {
    const base = [...LEGALITAS_STATUS_OPTIONS];
    if (editForm.status_legalitas && !base.includes(editForm.status_legalitas)) {
      base.push(editForm.status_legalitas);
    }
    return base;
  }, [editForm.status_legalitas]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Legalitas Usaha UMKM"
        description="Pencatatan izin NIB, P-IRT, Sertifikat Halal, BPOM, Merek, HKI beserta arsip dokumen resmi."
        icon={<ShieldCheck className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            {!isPetugas && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTab('daftar')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    tab === 'daftar'
                      ? 'bg-white text-[#0F4C81] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daftar Legalitas ({formatAngkaID.format(rows.length)})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('tambah')}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    tab === 'tambah'
                      ? 'bg-[#0F4C81] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  Tambah Legalitas
                </button>
              </div>
            )}
          </div>
        }
      />

      {tab === 'tambah' && !isPetugas ? (
        <form onSubmit={handleBatchSubmit} className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Pilih UMKM Terdaftar</h2>
              <p className="text-xs text-slate-500">
                Legalitas yang ditambahkan akan terhubung otomatis ke profil UMKM ini.
              </p>
            </div>
            <SearchableSelect
              options={umkmSelectOptions}
              value={selectedUmkmId}
              onChange={setSelectedUmkmId}
              placeholder="Cari nama usaha, pelaku usaha, atau ID UMKM..."
            />
          </div>

          <div className="space-y-4">
            {cards.map((card, idx) => (
              <motion.div
                key={card.uid}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="h-4 w-4 text-[#0F4C81]" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Kartu Legalitas #{idx + 1}
                    </h3>
                  </div>
                  {cards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setCards((prev) => prev.filter((c) => c.uid !== card.uid))}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus Kartu
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <label className="text-xs font-semibold text-slate-700">
                    Jenis Legalitas <span className="text-rose-500">*</span>
                    <select
                      required
                      value={card.jenis}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) => (c.uid === card.uid ? { ...c, jenis: e.target.value } : c))
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                    >
                      <option value="">Pilih jenis</option>
                      {LEGALITAS_JENIS_OPTIONS.map((j) => (
                        <option key={j} value={j}>
                          {j}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Status Legalitas <span className="text-rose-500">*</span>
                    <select
                      required
                      value={card.status}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) =>
                            c.uid === card.uid ? { ...c, status: e.target.value } : c
                          )
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                    >
                      <option value="">Pilih status</option>
                      {LEGALITAS_STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Nomor Dokumen
                    <input
                      type="text"
                      value={card.nomor}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) => (c.uid === card.uid ? { ...c, nomor: e.target.value } : c))
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Nama Dokumen
                    <input
                      type="text"
                      value={card.nama}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) => (c.uid === card.uid ? { ...c, nama: e.target.value } : c))
                        )
                      }
                      placeholder="Opsional (otomatis jika file diunggah)"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700 md:col-span-2">
                    Instansi Penerbit
                    <input
                      type="text"
                      value={card.instansi}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) =>
                            c.uid === card.uid ? { ...c, instansi: e.target.value } : c
                          )
                        )
                      }
                      placeholder="Contoh: OSS BKPM, Dinas Kesehatan, BPJPH"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Tanggal Pengajuan
                    <input
                      type="date"
                      value={card.pengajuan}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) =>
                            c.uid === card.uid ? { ...c, pengajuan: e.target.value } : c
                          )
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Tanggal Terbit
                    <input
                      type="date"
                      value={card.terbit}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) => (c.uid === card.uid ? { ...c, terbit: e.target.value } : c))
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700">
                    Tanggal Berakhir
                    <input
                      type="date"
                      value={card.berakhir}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) =>
                            c.uid === card.uid ? { ...c, berakhir: e.target.value } : c
                          )
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <label className="text-xs font-semibold text-slate-700 md:col-span-3">
                    Keterangan
                    <textarea
                      rows={2}
                      value={card.keterangan}
                      onChange={(e) =>
                        setCards((prev) =>
                          prev.map((c) =>
                            c.uid === card.uid ? { ...c, keterangan: e.target.value } : c
                          )
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>

                  <div className="md:col-span-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Unggah Dokumen Bukti (PDF, JPG, PNG · Maks 10 MB/file)
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                        onChange={(e) => {
                          const list = Array.from(e.target.files || []);
                          setCards((prev) =>
                            prev.map((c) => (c.uid === card.uid ? { ...c, files: list } : c))
                          );
                        }}
                        className="mt-2 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0B3860]"
                      />
                    </label>
                    {card.files.length > 0 && (
                      <p className="mt-2 text-xs font-medium text-teal-700">
                        {card.files.length} file dipilih:{' '}
                        {card.files.map((f) => f.name).join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <button
              type="button"
              onClick={() => setCards((prev) => [...prev, createEmptyCard()])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0F4C81]/30 bg-[#0F4C81]/5 px-4 py-2 text-xs sm:text-sm font-bold text-[#0F4C81] hover:bg-[#0F4C81]/10 transition"
            >
              <Plus className="h-4 w-4" />
              Tambah Kartu Legalitas Lain
            </button>

            <button
              type="submit"
              disabled={savingBatch}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F4C81] to-[#0F766E] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              <Upload className="h-4 w-4" />
              {savingBatch ? 'Menyimpan...' : 'Simpan Semua Legalitas'}
            </button>
          </div>
        </form>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <DataTable
            data={filteredRows}
            columns={columns}
            keyField={(r) => r.id_legalitas}
            loading={loading}
            searchPlaceholder="Cari nama usaha, pelaku, jenis legalitas, nomor dokumen..."
            emptyMessage="Belum ada data legalitas yang sesuai."
            extraFilters={
              <>
                <label className="text-xs font-semibold text-slate-600">
                  Status Legalitas
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
                  >
                    <option value="">Semua Status</option>
                    {LEGALITAS_STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-slate-600">
                  Masa Berlaku
                  <select
                    value={masaFilter}
                    onChange={(e) => setMasaFilter(e.target.value)}
                    className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
                  >
                    <option value="">Semua Masa Berlaku</option>
                    <option value="segera">Habis dalam 60 Hari</option>
                    <option value="lewat">Sudah Lewat Masa Berlaku</option>
                  </select>
                </label>
              </>
            }
          />
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title="Detail Legalitas UMKM"
        subtitle={
          detailRow
            ? `${getProfil(detailRow)?.nama_usaha || '-'} — ${detailRow.jenis_legalitas || '-'}`
            : ''
        }
        maxWidthClass="max-w-2xl"
        footer={
          <button
            type="button"
            onClick={() => setDetailRow(null)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tutup
          </button>
        }
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {[
                ['Nama Usaha', getProfil(detailRow)?.nama_usaha || '-'],
                ['Nama Pelaku Usaha', getProfil(detailRow)?.nama_pelaku_usaha || '-'],
                ['Jenis Legalitas', detailRow.jenis_legalitas || '-'],
                ['Status Legalitas', <StatusBadge key="st" value={detailRow.status_legalitas} />],
                ['Nama Dokumen', detailRow.nama_dokumen || '-'],
                ['Nomor Dokumen', detailRow.nomor_dokumen || '-'],
                ['Instansi Penerbit', detailRow.instansi_penerbit || '-'],
                ['Tanggal Pengajuan', formatTanggalID(detailRow.tanggal_pengajuan)],
                ['Tanggal Terbit', formatTanggalID(detailRow.tanggal_terbit)],
                ['Tanggal Berakhir', formatTanggalID(detailRow.tanggal_berakhir)],
                ['Keterangan', detailRow.keterangan || '-'],
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-500">{lbl}</span>
                  <span className="sm:col-span-2 text-slate-800 break-words">{val}</span>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Dokumen Pendukung
              </p>
              {getDokList(detailRow).length === 0 ? (
                <p className="text-xs text-slate-500">Tidak ada dokumen yang diunggah.</p>
              ) : (
                <div className="space-y-2">
                  {getDokList(detailRow).map((d, idx) => (
                    <div
                      key={`${d.path_file}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold text-slate-800 break-all">
                        {d.nama_file || 'Dokumen pendukung'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={openingPath === d.path_file}
                          onClick={() => openDocument(d, detailRow.jenis_legalitas || 'Legalitas')}
                          className="rounded-lg bg-[#0F4C81]/10 px-3 py-1 text-xs font-semibold text-[#0F4C81] hover:bg-[#0F4C81]/20"
                        >
                          {openingPath === d.path_file ? 'Membuka...' : 'Lihat Dokumen'}
                        </button>
                        {!isPetugas && (
                          <button
                            type="button"
                            onClick={() => handleDeleteSingleDoc(detailRow, d)}
                            className="rounded-lg bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Hapus File
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editRow)}
        onClose={() => setEditRow(null)}
        title="Edit Legalitas UMKM"
        subtitle={
          editRow
            ? `${getProfil(editRow)?.nama_usaha || '-'} — ${getProfil(editRow)?.nama_pelaku_usaha || '-'}`
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Jenis Legalitas *
              <select
                required
                value={editForm.jenis_legalitas}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, jenis_legalitas: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Pilih jenis</option>
                {editJenisOptions.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Status Legalitas *
              <select
                required
                value={editForm.status_legalitas}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, status_legalitas: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Pilih status</option>
                {editStatusOptions.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Nama Dokumen
              <input
                type="text"
                value={editForm.nama_dokumen}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, nama_dokumen: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Nomor Dokumen
              <input
                type="text"
                value={editForm.nomor_dokumen}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, nomor_dokumen: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Instansi Penerbit
              <input
                type="text"
                value={editForm.instansi_penerbit}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, instansi_penerbit: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Pengajuan
              <input
                type="date"
                value={editForm.tanggal_pengajuan}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, tanggal_pengajuan: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Terbit
              <input
                type="date"
                value={editForm.tanggal_terbit}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, tanggal_terbit: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Berakhir
              <input
                type="date"
                value={editForm.tanggal_berakhir}
                onChange={(e) =>
                  setEditForm((p) => ({ ...p, tanggal_berakhir: e.target.value }))
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            Keterangan
            <textarea
              rows={2}
              value={editForm.keterangan}
              onChange={(e) => setEditForm((p) => ({ ...p, keterangan: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3.5 space-y-2">
            <p className="text-xs font-bold text-[#0F4C81]">Tambahkan Dokumen Baru (Opsional)</p>
            <p className="text-xs text-slate-600">
              Dokumen lama tetap tersimpan. Pilih file di bawah untuk menambahkan bukti baru (PDF, JPG, PNG · Maks 10 MB).
            </p>
            <input
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => setEditNewFiles(Array.from(e.target.files || []))}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0F4C81] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEditRow(null)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
            >
              {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
