import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ExcelJS from 'exceljs';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  GraduationCap,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import { blokKop, logoKopSukabumi } from '../lib/constants';
import {
  buildKopSuratHtml,
  downloadBlob,
  escapeHtml,
  formatFileSize,
  formatTanggalID,
  formatTanggalInput,
  generateUUID,
  printHtmlA4,
  todayWIB,
} from '../lib/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { DocumentPreviewModal, PreviewDocState } from '../components/ui/DocumentPreviewModal';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

interface PelatihanRow {
  id_pelatihan: string;
  kode_pelatihan: string;
  nama_pelatihan: string;
  jenis_pelatihan: string | null;
  penyelenggara: string | null;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  lokasi: string | null;
  alamat_lokasi: string | null;
  status_pelatihan: string | null;
  deskripsi: string | null;
  materi: string | null;
  created_at?: string;
}

interface NarasumberRow {
  id_narasumber: string;
  nama_narasumber: string;
  instansi: string | null;
  bidang_keahlian: string | null;
  no_hp: string | null;
  email: string | null;
}

interface RelasiNarasumberRow {
  id: string;
  id_narasumber: string;
  materi_dibawakan: string | null;
}

interface PesertaRow {
  id_peserta: string;
  id_umkm: string | null;
  jenis_peserta: string;
  nama_peserta_luar: string | null;
  nama_usaha_luar: string | null;
  instansi_asal: string | null;
  no_hp_luar?: string | null;
  alamat_luar?: string | null;
  dibatalkan: boolean;
  created_at?: string;
  umkm?: {
    nama_pelaku_usaha: string | null;
    nama_usaha: string | null;
  } | null;
}

interface KehadiranDraft {
  id_peserta: string;
  nama: string;
  usaha: string;
  dibatalkan: boolean;
  initialStatus: string;
  initialJam: string;
  initialKet: string;
  status: string;
  jam: string;
  ket: string;
  hasExisting: boolean;
}

interface DokumentasiPelatihanRow {
  id_dokumentasi: string;
  id_pelatihan: string;
  kategori_dokumen: string;
  nama_dokumen: string;
  nama_file: string;
  path_file: string;
  tipe_file: string | null;
  ukuran_file: number | null;
  keterangan: string | null;
  tanggal_unggah?: string | null;
  tanggal_absensi?: string | null;
  sesi_absensi?: number | null;
}

interface UmkmShort {
  id_umkm: string;
  nama_pelaku_usaha: string | null;
  nama_usaha: string | null;
}

const BUCKET = 'dokumen-pelatihan';
const STATUS_PROGRAM = ['Direncanakan', 'Berjalan', 'Selesai', 'Dibatalkan'];
const STATUS_HADIR = ['Hadir', 'Izin', 'Sakit', 'Tanpa Keterangan'] as const;
const KATEGORI_ARSIP = [
  'Materi',
  'Foto Kegiatan',
  'Daftar Hadir',
  'Sertifikat',
  'Laporan',
  'Lainnya',
];

const INITIAL_PROGRAM_FORM = {
  kode_pelatihan: '',
  nama_pelatihan: '',
  jenis_pelatihan: '',
  penyelenggara: '',
  tanggal_mulai: '',
  tanggal_selesai: '',
  lokasi: '',
  alamat_lokasi: '',
  status_pelatihan: 'Direncanakan',
  deskripsi: '',
  materi: '',
};

export function PelatihanView() {
  const { showToast } = useToast();
  const { showAlert, confirmAction } = useDialog();

  const [mainTab, setMainTab] = useState<'program' | 'kelola'>('program');
  const [manageTab, setManageTab] = useState<'narasumber' | 'peserta' | 'kehadiran' | 'arsip'>(
    'narasumber'
  );

  // Master programs
  const [programs, setPrograms] = useState<PelatihanRow[]>([]);
  const [loadingPrograms, setLoadingPrograms] = useState(true);
  const [editingProgramId, setEditingProgramId] = useState<string | null>(null);
  const [programForm, setProgramForm] = useState(INITIAL_PROGRAM_FORM);
  const [savingProgram, setSavingProgram] = useState(false);
  const [detailProgram, setDetailProgram] = useState<PelatihanRow | null>(null);

  // Selected program management
  const [selectedProgramId, setSelectedProgramId] = useState('');
  const [umkmList, setUmkmList] = useState<UmkmShort[]>([]);
  const [loadingManage, setLoadingManage] = useState(false);

  // Narasumber
  const [narasumberMaster, setNarasumberMaster] = useState<NarasumberRow[]>([]);
  const [relasiNarasumber, setRelasiNarasumber] = useState<RelasiNarasumberRow[]>([]);
  const [selectedMasterNsId, setSelectedMasterNsId] = useState('');
  const [masterNsForm, setMasterNsForm] = useState({
    nama_narasumber: '',
    instansi: '',
    bidang_keahlian: '',
    no_hp: '',
    email: '',
  });
  const [linkNsId, setLinkNsId] = useState('');
  const [linkMateri, setLinkMateri] = useState('');
  const [savingNs, setSavingNs] = useState(false);

  // Peserta
  const [pesertaList, setPesertaList] = useState<PesertaRow[]>([]);
  const [editingPesertaId, setEditingPesertaId] = useState<string | null>(null);
  const [pesertaForm, setPesertaForm] = useState({
    jenis_peserta: 'UMKM Terdaftar',
    id_umkm: '',
    nama_peserta_luar: '',
    nama_usaha_luar: '',
    instansi_asal: '',
    no_hp_luar: '',
    alamat_luar: '',
  });
  const [savingPeserta, setSavingPeserta] = useState(false);

  // Kehadiran & Bukti Sesi
  const [hadirTanggal, setHadirTanggal] = useState(() => todayWIB());
  const [hadirSesi, setHadirSesi] = useState<number>(1);
  const [loadedSession, setLoadedSession] = useState<{
    programId: string;
    tanggal: string;
    sesi: number;
  } | null>(null);
  const [hadirDrafts, setHadirDrafts] = useState<KehadiranDraft[]>([]);
  const [savingHadir, setSavingHadir] = useState(false);
  const [sessionProofs, setSessionProofs] = useState<DokumentasiPelatihanRow[]>([]);
  const [uploadingProof, setUploadingProof] = useState(false);
  const proofInputRef = useRef<HTMLInputElement>(null);

  // Arsip & Dokumentasi
  const [arsipList, setArsipList] = useState<DokumentasiPelatihanRow[]>([]);
  const [loadingArsip, setLoadingArsip] = useState(false);
  const [arsipKategori, setArsipKategori] = useState('Materi');
  const [arsipKet, setArsipKet] = useState('');
  const [arsipFiles, setArsipFiles] = useState<File[]>([]);
  const [uploadingArsip, setUploadingArsip] = useState(false);
  const arsipInputRef = useRef<HTMLInputElement>(null);

  // Edit Arsip modal
  const [editArsipDoc, setEditArsipDoc] = useState<DokumentasiPelatihanRow | null>(null);
  const [editArsipForm, setEditArsipForm] = useState({
    nama_dokumen: '',
    kategori_dokumen: '',
    keterangan: '',
  });
  const [savingEditArsip, setSavingEditArsip] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingDoc, setReplacingDoc] = useState<DokumentasiPelatihanRow | null>(null);

  // Preview & Export
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);
  const [exportingExcel, setExportingExcel] = useState(false);

  const selectedProgram = useMemo(
    () => programs.find((p) => String(p.id_pelatihan) === String(selectedProgramId)) || null,
    [programs, selectedProgramId]
  );

  const namaPeserta = useCallback((item: PesertaRow) => {
    return (
      item.nama_peserta_luar ||
      item.umkm?.nama_pelaku_usaha ||
      item.id_umkm ||
      item.id_peserta
    );
  }, []);

  const dirtyHadirChanges = useMemo(() => {
    return hadirDrafts.filter((d) => {
      if (d.dibatalkan) return false;
      const jamNorm = d.jam.length === 5 ? `${d.jam}:00` : d.jam || '';
      const initJamNorm = d.initialJam.length === 5 ? `${d.initialJam}:00` : d.initialJam || '';
      const changed =
        d.status !== d.initialStatus ||
        jamNorm !== initJamNorm ||
        (d.ket.trim() || '') !== (d.initialKet || '');
      return changed && Boolean(d.status);
    });
  }, [hadirDrafts]);

  const confirmDiscardHadirIfDirty = useCallback(
    async (message: string) => {
      if (dirtyHadirChanges.length === 0) return true;
      return confirmAction({
        title: 'Perubahan Kehadiran Belum Disimpan',
        message,
        confirmLabel: 'Buang & Lanjutkan',
        danger: true,
      });
    },
    [dirtyHadirChanges.length, confirmAction]
  );

  const loadPrograms = useCallback(async () => {
    setLoadingPrograms(true);
    try {
      const { data, error } = await tpSemua<PelatihanRow>(() =>
        supabaseClient
          .from('master_pelatihan')
          .select('*')
          .order('tanggal_mulai', { ascending: false })
          .order('created_at', { ascending: false })
      );
      if (error) throw error;
      setPrograms(data || []);
    } catch (err) {
      showToast('error', 'Gagal Memuat Pelatihan', safeErrorMessage(err));
    } finally {
      setLoadingPrograms(false);
    }
  }, [showToast]);

  const loadUmkmChoices = useCallback(async () => {
    try {
      const { data, error } = await tpSemua<UmkmShort>(() =>
        supabaseClient
          .from('master_umkm')
          .select('id_umkm,nama_pelaku_usaha,nama_usaha')
          .order('nama_pelaku_usaha', { ascending: true })
          .order('id_umkm', { ascending: true })
      );
      if (!error && data) setUmkmList(data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadPrograms();
    loadUmkmChoices();
  }, [loadPrograms, loadUmkmChoices]);

  const loadNarasumberData = useCallback(async (programId: string) => {
    const [masterRes, relRes] = await Promise.all([
      tpSemua<NarasumberRow>(() =>
        supabaseClient
          .from('master_narasumber_pelatihan')
          .select('id_narasumber,nama_narasumber,instansi,bidang_keahlian,no_hp,email')
          .order('nama_narasumber')
          .order('id_narasumber')
      ),
      tpSemua<RelasiNarasumberRow>(() =>
        supabaseClient
          .from('pelatihan_narasumber')
          .select('id,id_narasumber,materi_dibawakan')
          .eq('id_pelatihan', programId)
          .order('id')
      ),
    ]);
    if (masterRes.error) throw masterRes.error;
    if (relRes.error) throw relRes.error;
    setNarasumberMaster(masterRes.data || []);
    setRelasiNarasumber(relRes.data || []);
  }, []);

  const loadPesertaData = useCallback(async (programId: string) => {
    const { data, error } = await tpSemua<Record<string, unknown>>(() =>
      supabaseClient
        .from('peserta_pelatihan')
        .select(
          'id_peserta,id_umkm,jenis_peserta,nama_peserta_luar,nama_usaha_luar,instansi_asal,no_hp_luar,alamat_luar,dibatalkan,created_at,umkm:master_umkm!peserta_pelatihan_id_umkm_fkey(nama_pelaku_usaha,nama_usaha)'
        )
        .eq('id_pelatihan', programId)
        .order('created_at', { ascending: true })
        .order('id_peserta', { ascending: true })
    );
    if (error) throw error;
    const list: PesertaRow[] = (data || []).map((r) => ({
      ...(r as unknown as PesertaRow),
      umkm: Array.isArray(r.umkm) ? (r.umkm[0] ?? null) : (r.umkm as PesertaRow['umkm']),
    }));
    setPesertaList(list);
    return list;
  }, []);

  const loadArsipData = useCallback(async (programId: string) => {
    setLoadingArsip(true);
    try {
      const { data, error } = await tpSemua<DokumentasiPelatihanRow>(() =>
        supabaseClient
          .from('dokumentasi_pelatihan')
          .select('*')
          .eq('id_pelatihan', programId)
          .order('tanggal_unggah', { ascending: false })
      );
      if (error) throw error;
      setArsipList(data || []);
    } catch (err) {
      showToast('error', 'Gagal Memuat Arsip', safeErrorMessage(err));
    } finally {
      setLoadingArsip(false);
    }
  }, [showToast]);

  const loadKehadiranSession = useCallback(
    async (programId: string, tanggal: string, sesi: number, currentPeserta?: PesertaRow[]) => {
      if (!programId || !tanggal || !sesi) {
        setLoadedSession(null);
        setHadirDrafts([]);
        setSessionProofs([]);
        return;
      }

      const [hadirRes, buktiRes] = await Promise.all([
        tpSemua<{
          id_peserta: string;
          status_kehadiran: string;
          jam_masuk: string | null;
          keterangan: string | null;
        }>(() =>
          supabaseClient
            .from('kehadiran_pelatihan')
            .select(
              'id_peserta,status_kehadiran,jam_masuk,keterangan,peserta_pelatihan!kehadiran_pelatihan_id_peserta_fkey!inner(id_pelatihan)'
            )
            .eq('peserta_pelatihan.id_pelatihan', programId)
            .eq('tanggal_kehadiran', tanggal)
            .eq('sesi_ke', sesi)
            .order('id_kehadiran')
        ),
        tpSemua<DokumentasiPelatihanRow>(() =>
          supabaseClient
            .from('dokumentasi_pelatihan')
            .select('*')
            .eq('id_pelatihan', programId)
            .eq('tanggal_absensi', tanggal)
            .eq('sesi_absensi', sesi)
            .order('id_dokumentasi')
        ),
      ]);

      if (hadirRes.error) throw hadirRes.error;
      if (buktiRes.error) throw buktiRes.error;

      const listPeserta = currentPeserta || pesertaList;
      const savedMap = new Map((hadirRes.data || []).map((r) => [r.id_peserta, r]));

      const drafts: KehadiranDraft[] = listPeserta
        .filter((p) => !p.dibatalkan || savedMap.has(p.id_peserta))
        .map((p) => {
          const rec = savedMap.get(p.id_peserta);
          const initStatus = rec?.status_kehadiran || '';
          const initJam = rec?.jam_masuk ? rec.jam_masuk.slice(0, 8) : '';
          const initKet = rec?.keterangan || '';
          return {
            id_peserta: p.id_peserta,
            nama: namaPeserta(p),
            usaha: p.umkm?.nama_usaha || p.nama_usaha_luar || p.instansi_asal || '-',
            dibatalkan: p.dibatalkan,
            initialStatus: initStatus,
            initialJam: initJam,
            initialKet: initKet,
            status: initStatus,
            jam: initJam,
            ket: initKet,
            hasExisting: Boolean(rec),
          };
        });

      setLoadedSession({ programId, tanggal, sesi });
      setHadirDrafts(drafts);
      setSessionProofs(buktiRes.data || []);
    },
    [pesertaList, namaPeserta]
  );

  const loadSelectedProgramAll = useCallback(
    async (programId: string) => {
      if (!programId) {
        setRelasiNarasumber([]);
        setPesertaList([]);
        setHadirDrafts([]);
        setLoadedSession(null);
        setSessionProofs([]);
        setArsipList([]);
        return;
      }
      setLoadingManage(true);
      try {
        const [, pesertaLoaded] = await Promise.all([
          loadNarasumberData(programId),
          loadPesertaData(programId),
          loadArsipData(programId),
        ]);
        const prog = programs.find((p) => String(p.id_pelatihan) === String(programId));
        const defaultDate = prog?.tanggal_mulai || todayWIB();
        setHadirTanggal(defaultDate);
        setHadirSesi(1);
        await loadKehadiranSession(programId, defaultDate, 1, pesertaLoaded);
      } catch (err) {
        showToast('error', 'Gagal Memuat Detail Program', safeErrorMessage(err));
      } finally {
        setLoadingManage(false);
      }
    },
    [loadNarasumberData, loadPesertaData, loadArsipData, loadKehadiranSession, programs, showToast]
  );

  const handleSelectProgram = async (nextId: string) => {
    if (nextId === selectedProgramId) return;
    const ok = await confirmDiscardHadirIfDirty(
      'Pindah program akan membuang perubahan kehadiran yang belum disimpan. Lanjutkan?'
    );
    if (!ok) return;
    setSelectedProgramId(nextId);
    setEditingPesertaId(null);
    await loadSelectedProgramAll(nextId);
  };

  const handleJumpKelola = async (item: PelatihanRow) => {
    const id = String(item.id_pelatihan);
    if (selectedProgramId && selectedProgramId !== id) {
      const ok = await confirmDiscardHadirIfDirty(
        'Pindah program akan membuang perubahan kehadiran yang belum disimpan. Lanjutkan?'
      );
      if (!ok) return;
    }
    setMainTab('kelola');
    setSelectedProgramId(id);
    setEditingPesertaId(null);
    await loadSelectedProgramAll(id);
  };

  // --- Program CRUD ---
  const handleSubmitProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programForm.kode_pelatihan.trim() || !programForm.nama_pelatihan.trim()) {
      showToast('error', 'Data Belum Lengkap', 'Kode dan nama pelatihan wajib diisi.');
      return;
    }
    if (
      programForm.tanggal_mulai &&
      programForm.tanggal_selesai &&
      programForm.tanggal_selesai < programForm.tanggal_mulai
    ) {
      showToast(
        'error',
        'Jadwal Tidak Valid',
        'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.'
      );
      return;
    }

    setSavingProgram(true);
    try {
      const payload = {
        kode_pelatihan: programForm.kode_pelatihan.trim(),
        nama_pelatihan: programForm.nama_pelatihan.trim(),
        jenis_pelatihan: programForm.jenis_pelatihan.trim() || null,
        penyelenggara: programForm.penyelenggara.trim() || null,
        tanggal_mulai: programForm.tanggal_mulai || null,
        tanggal_selesai: programForm.tanggal_selesai || null,
        lokasi: programForm.lokasi.trim() || null,
        alamat_lokasi: programForm.alamat_lokasi.trim() || null,
        status_pelatihan: programForm.status_pelatihan || 'Direncanakan',
        deskripsi: programForm.deskripsi.trim() || null,
        materi: programForm.materi.trim() || null,
      };

      if (editingProgramId) {
        const { error } = await supabaseClient
          .from('master_pelatihan')
          .update(payload)
          .eq('id_pelatihan', editingProgramId);
        if (error) throw error;
        showToast('success', 'Program Diperbarui', `${payload.nama_pelatihan} berhasil diperbarui.`);
      } else {
        const { error } = await supabaseClient.from('master_pelatihan').insert([payload]);
        if (error) throw error;
        showToast('success', 'Program Disimpan', `${payload.nama_pelatihan} berhasil ditambahkan.`);
      }

      setEditingProgramId(null);
      setProgramForm(INITIAL_PROGRAM_FORM);
      await loadPrograms();
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Program', safeErrorMessage(err));
    } finally {
      setSavingProgram(false);
    }
  };

  const handleEditProgram = (item: PelatihanRow) => {
    setEditingProgramId(item.id_pelatihan);
    setProgramForm({
      kode_pelatihan: item.kode_pelatihan || '',
      nama_pelatihan: item.nama_pelatihan || '',
      jenis_pelatihan: item.jenis_pelatihan || '',
      penyelenggara: item.penyelenggara || '',
      tanggal_mulai: formatTanggalInput(item.tanggal_mulai),
      tanggal_selesai: formatTanggalInput(item.tanggal_selesai),
      lokasi: item.lokasi || '',
      alamat_lokasi: item.alamat_lokasi || '',
      status_pelatihan: item.status_pelatihan || 'Direncanakan',
      deskripsi: item.deskripsi || '',
      materi: item.materi || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteProgram = async (item: PelatihanRow) => {
    const okFirst = await confirmAction({
      title: 'Hapus Program Pelatihan?',
      message: `Periksa dan hapus program "${item.nama_pelatihan}"?`,
      confirmLabel: 'Periksa & Lanjut',
      danger: true,
    });
    if (!okFirst) return;

    try {
      const [cekArsip, cekNs, cekPeserta] = await Promise.all([
        supabaseClient
          .from('dokumentasi_pelatihan')
          .select('id_dokumentasi', { count: 'exact', head: true })
          .eq('id_pelatihan', item.id_pelatihan),
        supabaseClient
          .from('pelatihan_narasumber')
          .select('*', { count: 'exact', head: true })
          .eq('id_pelatihan', item.id_pelatihan),
        supabaseClient
          .from('peserta_pelatihan')
          .select('*', { count: 'exact', head: true })
          .eq('id_pelatihan', item.id_pelatihan),
      ]);

      if (cekArsip.error) throw cekArsip.error;
      if (cekNs.error) throw cekNs.error;
      if (cekPeserta.error) throw cekPeserta.error;

      const jArsip = cekArsip.count || 0;
      const jNs = cekNs.count || 0;
      const jPeserta = cekPeserta.count || 0;

      if (jArsip > 0 || jNs > 0 || jPeserta > 0) {
        await showAlert(
          `Program "${item.nama_pelatihan}" belum dapat dihapus karena masih memiliki data terkait:\n\n• Dokumentasi/Arsip: ${jArsip}\n• Relasi Narasumber: ${jNs}\n• Peserta: ${jPeserta}\n\nBersihkan data terkait pada tab Kelola Program terlebih dahulu.`,
          'Program Masih Memiliki Data Terkait'
        );
        return;
      }

      const okFinal = await confirmAction({
        title: 'Konfirmasi Hapus Permanen',
        message: `Program "${item.nama_pelatihan}" tidak memiliki dokumentasi, narasumber, ataupun peserta. Hapus secara permanen?`,
        confirmLabel: 'Hapus Permanen',
        danger: true,
      });
      if (!okFinal) return;

      const { data: deleted, error: delErr } = await supabaseClient
        .from('master_pelatihan')
        .delete()
        .eq('id_pelatihan', item.id_pelatihan)
        .select('id_pelatihan');
      if (delErr) throw delErr;
      if (!deleted || deleted.length === 0) {
        throw new Error('Data tidak terhapus. Periksa hak akses Anda.');
      }

      if (editingProgramId === item.id_pelatihan) {
        setEditingProgramId(null);
        setProgramForm(INITIAL_PROGRAM_FORM);
      }
      if (selectedProgramId === item.id_pelatihan) {
        setSelectedProgramId('');
      }
      showToast('success', 'Program Dihapus', `${item.nama_pelatihan} telah dihapus.`);
      await loadPrograms();
    } catch (err) {
      showToast('error', 'Gagal Menghapus Program', safeErrorMessage(err));
    }
  };

  // --- Narasumber CRUD & Link ---
  const handleSelectMasterNs = (id: string) => {
    setSelectedMasterNsId(id);
    if (!id) {
      setMasterNsForm({
        nama_narasumber: '',
        instansi: '',
        bidang_keahlian: '',
        no_hp: '',
        email: '',
      });
      return;
    }
    const found = narasumberMaster.find((n) => String(n.id_narasumber) === String(id));
    if (found) {
      setMasterNsForm({
        nama_narasumber: found.nama_narasumber || '',
        instansi: found.instansi || '',
        bidang_keahlian: found.bidang_keahlian || '',
        no_hp: found.no_hp || '',
        email: found.email || '',
      });
    }
  };

  const handleSaveMasterNs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterNsForm.nama_narasumber.trim()) {
      showToast('error', 'Nama Wajib Diisi', 'Masukkan nama narasumber.');
      return;
    }
    setSavingNs(true);
    try {
      const payload = {
        nama_narasumber: masterNsForm.nama_narasumber.trim(),
        instansi: masterNsForm.instansi.trim() || null,
        bidang_keahlian: masterNsForm.bidang_keahlian.trim() || null,
        no_hp: masterNsForm.no_hp.trim() || null,
        email: masterNsForm.email.trim() || null,
      };
      const q = supabaseClient.from('master_narasumber_pelatihan');
      const res = selectedMasterNsId
        ? await q
            .update({ ...payload, updated_at: new Date().toISOString() })
            .eq('id_narasumber', selectedMasterNsId)
            .select('id_narasumber')
            .single()
        : await q.insert(payload).select('id_narasumber').single();
      if (res.error) throw res.error;

      await loadNarasumberData(selectedProgramId);
      const savedId = String(res.data.id_narasumber);
      setSelectedMasterNsId(savedId);
      setLinkNsId(savedId);
      showToast('success', 'Narasumber Tersimpan', `${payload.nama_narasumber} siap ditautkan.`);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Narasumber', safeErrorMessage(err));
    } finally {
      setSavingNs(false);
    }
  };

  const handleLinkNarasumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgramId || !linkNsId) {
      showToast('error', 'Pilih Narasumber', 'Pilih narasumber yang akan ditautkan.');
      return;
    }
    setSavingNs(true);
    try {
      const { error } = await supabaseClient
        .from('pelatihan_narasumber')
        .upsert(
          {
            id_pelatihan: selectedProgramId,
            id_narasumber: linkNsId,
            materi_dibawakan: linkMateri.trim() || null,
          },
          { onConflict: 'id_pelatihan,id_narasumber' }
        )
        .select('id')
        .single();
      if (error) throw error;
      await loadNarasumberData(selectedProgramId);
      showToast('success', 'Narasumber Ditautkan', 'Materi narasumber pada program diperbarui.');
    } catch (err) {
      showToast('error', 'Gagal Menautkan Narasumber', safeErrorMessage(err));
    } finally {
      setSavingNs(false);
    }
  };

  const handleDetachNarasumber = async (rel: RelasiNarasumberRow, nama: string) => {
    const ok = await confirmAction({
      title: 'Lepas Narasumber dari Program?',
      message: `Lepas ${nama} dan materi terkait dari program ini? Profil master narasumber tetap tersimpan.`,
      confirmLabel: 'Lepas',
      danger: true,
    });
    if (!ok) return;
    try {
      const { error } = await supabaseClient
        .from('pelatihan_narasumber')
        .delete()
        .eq('id', rel.id)
        .eq('id_pelatihan', selectedProgramId)
        .select('id')
        .single();
      if (error) throw error;
      await loadNarasumberData(selectedProgramId);
      showToast('success', 'Narasumber Dilepas', `${nama} dilepas dari program.`);
    } catch (err) {
      showToast('error', 'Gagal Melepas Narasumber', safeErrorMessage(err));
    }
  };

  // --- Peserta CRUD ---
  const resetPesertaForm = () => {
    setEditingPesertaId(null);
    setPesertaForm({
      jenis_peserta: 'UMKM Terdaftar',
      id_umkm: '',
      nama_peserta_luar: '',
      nama_usaha_luar: '',
      instansi_asal: '',
      no_hp_luar: '',
      alamat_luar: '',
    });
  };

  const handleSavePeserta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgramId) return;
    const okDirty = await confirmDiscardHadirIfDirty(
      'Simpan perubahan peserta dan muat ulang daftar hadir (perubahan kehadiran belum disimpan akan terbuang)?'
    );
    if (!okDirty) return;

    setSavingPeserta(true);
    try {
      if (editingPesertaId) {
        if (!pesertaForm.nama_peserta_luar.trim()) {
          throw new Error('Nama peserta luar wajib diisi.');
        }
        const { error } = await supabaseClient
          .from('peserta_pelatihan')
          .update({
            nama_peserta_luar: pesertaForm.nama_peserta_luar.trim(),
            nama_usaha_luar: pesertaForm.nama_usaha_luar.trim() || null,
            instansi_asal: pesertaForm.instansi_asal.trim() || null,
            no_hp_luar: pesertaForm.no_hp_luar.trim() || null,
            alamat_luar: pesertaForm.alamat_luar.trim() || null,
          })
          .eq('id_peserta', editingPesertaId)
          .eq('id_pelatihan', selectedProgramId)
          .eq('jenis_peserta', 'Peserta Luar')
          .eq('dibatalkan', false)
          .select('id_peserta')
          .single();
        if (error) throw error;
        showToast('success', 'Peserta Diperbarui', 'Data peserta luar berhasil diperbarui.');
      } else {
        const isUmkm = pesertaForm.jenis_peserta === 'UMKM Terdaftar';
        if (isUmkm && !pesertaForm.id_umkm) {
          throw new Error('Pilih UMKM terlebih dahulu.');
        }
        if (!isUmkm && !pesertaForm.nama_peserta_luar.trim()) {
          throw new Error('Nama peserta luar wajib diisi.');
        }
        if (isUmkm && pesertaList.some((p) => p.id_umkm === pesertaForm.id_umkm)) {
          throw new Error(
            'UMKM ini sudah tercatat di program. Jika dibatalkan, klik Aktifkan Kembali pada daftar peserta.'
          );
        }
        const { error } = await supabaseClient
          .from('peserta_pelatihan')
          .insert({
            id_pelatihan: selectedProgramId,
            jenis_peserta: pesertaForm.jenis_peserta,
            id_umkm: isUmkm ? pesertaForm.id_umkm : null,
            nama_peserta_luar: isUmkm ? null : pesertaForm.nama_peserta_luar.trim(),
            nama_usaha_luar: isUmkm ? null : pesertaForm.nama_usaha_luar.trim() || null,
            instansi_asal: isUmkm ? null : pesertaForm.instansi_asal.trim() || null,
            no_hp_luar: isUmkm ? null : pesertaForm.no_hp_luar.trim() || null,
            alamat_luar: isUmkm ? null : pesertaForm.alamat_luar.trim() || null,
          })
          .select('id_peserta')
          .single();
        if (error) throw error;
        showToast('success', 'Peserta Ditambahkan', 'Peserta berhasil didaftarkan ke program.');
      }

      resetPesertaForm();
      const updated = await loadPesertaData(selectedProgramId);
      if (loadedSession) {
        await loadKehadiranSession(
          selectedProgramId,
          loadedSession.tanggal,
          loadedSession.sesi,
          updated
        );
      }
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Peserta', safeErrorMessage(err));
    } finally {
      setSavingPeserta(false);
    }
  };

  const handleTogglePesertaStatus = async (item: PesertaRow) => {
    const okDirty = await confirmDiscardHadirIfDirty(
      'Ubah status peserta dan buang perubahan kehadiran yang belum disimpan?'
    );
    if (!okDirty) return;

    if (!item.dibatalkan) {
      const okCancel = await confirmAction({
        title: 'Batalkan Pendaftaran Peserta?',
        message: `Batalkan pendaftaran ${namaPeserta(item)}? Riwayat hadir yang sudah ada tetap tersimpan.`,
        confirmLabel: 'Batalkan Pendaftaran',
        danger: true,
      });
      if (!okCancel) return;
    }

    try {
      const { error } = await supabaseClient
        .from('peserta_pelatihan')
        .update({ dibatalkan: !item.dibatalkan })
        .eq('id_peserta', item.id_peserta)
        .eq('id_pelatihan', selectedProgramId)
        .eq('dibatalkan', item.dibatalkan)
        .select('id_peserta')
        .single();
      if (error) throw error;

      if (editingPesertaId === item.id_peserta) resetPesertaForm();
      const updated = await loadPesertaData(selectedProgramId);
      if (loadedSession) {
        await loadKehadiranSession(
          selectedProgramId,
          loadedSession.tanggal,
          loadedSession.sesi,
          updated
        );
      }
      showToast(
        'success',
        item.dibatalkan ? 'Peserta Diaktifkan Kembali' : 'Pendaftaran Dibatalkan',
        namaPeserta(item)
      );
    } catch (err) {
      showToast('error', 'Gagal Mengubah Status Peserta', safeErrorMessage(err));
    }
  };

  // --- Kehadiran & Bukti ---
  const outOfScheduleWarning = useMemo(() => {
    if (!selectedProgram?.tanggal_mulai || !hadirTanggal) return '';
    const mulai = selectedProgram.tanggal_mulai;
    const selesai = selectedProgram.tanggal_selesai || mulai;
    if (hadirTanggal >= mulai && hadirTanggal <= selesai) return '';
    const rentang =
      mulai === selesai
        ? formatTanggalID(mulai)
        : `${formatTanggalID(mulai)} sampai ${formatTanggalID(selesai)}`;
    return `Tanggal absensi ${formatTanggalID(hadirTanggal)} berada di luar jadwal program (${rentang}).`;
  }, [selectedProgram, hadirTanggal]);

  const handleLoadKehadiranClick = async (nextDate = hadirTanggal, nextSesi = hadirSesi) => {
    if (!selectedProgramId || !nextDate || !nextSesi) return;
    const ok = await confirmDiscardHadirIfDirty(
      'Muat sesi kehadiran lain dan buang perubahan yang belum disimpan?'
    );
    if (!ok) return;
    try {
      await loadKehadiranSession(selectedProgramId, nextDate, nextSesi);
    } catch (err) {
      showToast('error', 'Gagal Memuat Kehadiran', safeErrorMessage(err));
    }
  };

  const handleSaveKehadiran = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !loadedSession ||
      loadedSession.programId !== selectedProgramId ||
      loadedSession.tanggal !== hadirTanggal ||
      loadedSession.sesi !== hadirSesi
    ) {
      showToast('error', 'Sesi Belum Dimuat', 'Klik "Muat Daftar Hadir" untuk tanggal dan sesi ini.');
      return;
    }
    if (dirtyHadirChanges.length === 0) {
      showToast('info', 'Tidak Ada Perubahan', 'Belum ada perubahan kehadiran untuk disimpan.');
      return;
    }

    if (outOfScheduleWarning) {
      const ok = await confirmAction({
        title: 'Tanggal Di Luar Jadwal Program',
        message: `${outOfScheduleWarning} Tetap simpan kehadiran untuk sesi ini?`,
        confirmLabel: 'Tetap Simpan',
      });
      if (!ok) return;
    }

    setSavingHadir(true);
    try {
      const payload = dirtyHadirChanges.map((d) => ({
        id_peserta: d.id_peserta,
        status_kehadiran: d.status,
        jam_masuk: d.jam ? (d.jam.length === 5 ? `${d.jam}:00` : d.jam) : null,
        keterangan: d.ket.trim() || null,
        tanggal_kehadiran: loadedSession.tanggal,
        sesi_ke: loadedSession.sesi,
      }));
      const { error } = await supabaseClient
        .from('kehadiran_pelatihan')
        .upsert(payload, { onConflict: 'id_peserta,tanggal_kehadiran,sesi_ke' });
      if (error) throw error;
      await loadKehadiranSession(selectedProgramId, loadedSession.tanggal, loadedSession.sesi);
      showToast('success', 'Kehadiran Tersimpan', `${payload.length} baris absensi disimpan.`);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Kehadiran', safeErrorMessage(err));
    } finally {
      setSavingHadir(false);
    }
  };

  const handlePrintDaftarHadir = () => {
    if (!selectedProgram || !hadirTanggal || !hadirSesi) return;
    const activePeserta = pesertaList.filter((p) => !p.dibatalkan);
    if (activePeserta.length === 0) {
      showToast('info', 'Belum Ada Peserta Aktif', 'Tambahkan peserta aktif terlebih dahulu sebelum mencetak.');
      return;
    }
    const rowsHtml = activePeserta
      .map((item, idx) => {
        const usaha =
          item.umkm?.nama_usaha || item.nama_usaha_luar || item.instansi_asal || '';
        return `<tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${escapeHtml(namaPeserta(item))}</td>
          <td>${escapeHtml(usaha)}</td>
          <td></td>
        </tr>`;
      })
      .join('');

    const programLabel = [selectedProgram.kode_pelatihan, selectedProgram.nama_pelatihan]
      .filter(Boolean)
      .join(' · ');

    const html = `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><title>Daftar Hadir Pelatihan UMKM</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: Arial, sans-serif; color: #111; font-size: 10pt; margin: 0; }
  h1 { text-align: center; font-size: 13pt; margin: 5mm 0 4mm; text-decoration: underline; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 1.5mm 6mm; margin: 0 0 5mm; }
  dt { font-weight: bold; }
  dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #334155; padding: 2mm; overflow-wrap: anywhere; }
  th { background: #f1f5f9; font-weight: bold; text-align: left; }
  td { height: 10mm; }
  th:first-child, td:first-child { width: 10mm; text-align: center; }
  th:last-child, td:last-child { width: 40mm; }
  footer { width: 72mm; margin: 10mm 0 0 auto; text-align: center; break-inside: avoid; }
</style></head>
<body>
  ${buildKopSuratHtml()}
  <h1>DAFTAR HADIR PELATIHAN UMKM</h1>
  <dl>
    <dt>Program</dt><dd>${escapeHtml(programLabel)}</dd>
    <dt>Tanggal Absensi</dt><dd>${escapeHtml(formatTanggalID(hadirTanggal))}</dd>
    <dt>Sesi</dt><dd>${escapeHtml(hadirSesi)}</dd>
    <dt>Lokasi</dt><dd>${escapeHtml(selectedProgram.lokasi || '-')}</dd>
    <dt>Penyelenggara</dt><dd>${escapeHtml(selectedProgram.penyelenggara || '-')}</dd>
    <dt>Peserta Aktif</dt><dd>${activePeserta.length}</dd>
  </dl>
  <table>
    <thead><tr><th>No.</th><th>Nama Peserta</th><th>Usaha / Instansi</th><th>Tanda Tangan</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <footer>
    <p>Sukabumi, ................................</p>
    <p>Penanggung Jawab Pelatihan</p>
    <div style="height:20mm;"></div>
    <p>(................................................)</p>
  </footer>
</body></html>`;
    printHtmlA4(html);
  };

  const handleUploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = proofInputRef.current?.files?.[0];
    if (!loadedSession || !file) {
      showToast('error', 'Pilih File Bukti', 'Pilih file PDF/gambar tanda tangan sesi ini.');
      return;
    }
    if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name) || file.size === 0 || file.size > 10 * 1024 * 1024) {
      showToast('error', 'Format/Ukuran Tidak Valid', 'Pilih PDF, PNG, JPEG, atau WebP maksimal 10 MB.');
      return;
    }
    setUploadingProof(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-150);
      const path = `${loadedSession.programId}/bukti-${loadedSession.tanggal}-s${loadedSession.sesi}-${generateUUID()}-${safeName}`;
      const storage = supabaseClient.storage.from(BUCKET);
      const { error: upErr } = await storage.upload(path, file, {
        upsert: false,
        contentType: file.type || 'application/octet-stream',
      });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabaseClient.from('dokumentasi_pelatihan').insert({
        id_pelatihan: loadedSession.programId,
        kategori_dokumen: 'Daftar Hadir',
        nama_dokumen: `Bukti tanda tangan · ${loadedSession.tanggal} · Sesi ${loadedSession.sesi}`,
        nama_file: file.name,
        path_file: path,
        tipe_file: file.type || null,
        ukuran_file: file.size,
        tanggal_absensi: loadedSession.tanggal,
        sesi_absensi: loadedSession.sesi,
      });
      if (dbErr) {
        await storage.remove([path]);
        throw dbErr;
      }

      if (proofInputRef.current) proofInputRef.current.value = '';
      await Promise.all([
        loadKehadiranSession(loadedSession.programId, loadedSession.tanggal, loadedSession.sesi),
        loadArsipData(loadedSession.programId),
      ]);
      showToast('success', 'Bukti Terunggah', `${file.name} berhasil disimpan.`);
    } catch (err) {
      showToast('error', 'Gagal Mengunggah Bukti', safeErrorMessage(err));
    } finally {
      setUploadingProof(false);
    }
  };

  // --- Arsip CRUD ---
  const handleUploadArsip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProgramId || arsipFiles.length === 0) {
      showToast('error', 'Pilih File', 'Pilih minimal satu file untuk diunggah.');
      return;
    }
    const oversized = arsipFiles.find((f) => f.size > 10 * 1024 * 1024);
    if (oversized) {
      showToast('error', 'File Terlalu Besar', `"${oversized.name}" melebihi batas 10 MB.`);
      return;
    }

    setUploadingArsip(true);
    let successCount = 0;
    const failedNames: string[] = [];
    try {
      for (let i = 0; i < arsipFiles.length; i++) {
        const file = arsipFiles[i];
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${selectedProgramId}/${Date.now()}_${i}_${safeName}`;
        try {
          const { error: upErr } = await supabaseClient.storage.from(BUCKET).upload(path, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type || 'application/octet-stream',
          });
          if (upErr) throw upErr;

          const baseName = file.name.replace(/\.[^/.]+$/, '');
          const { error: dbErr } = await supabaseClient.from('dokumentasi_pelatihan').insert([
            {
              id_pelatihan: selectedProgramId,
              kategori_dokumen: arsipKategori,
              nama_dokumen: baseName,
              nama_file: file.name,
              path_file: path,
              tipe_file: file.type || null,
              ukuran_file: file.size,
              keterangan: arsipKet.trim() || null,
            },
          ]);
          if (dbErr) {
            await supabaseClient.storage.from(BUCKET).remove([path]);
            throw dbErr;
          }
          successCount++;
        } catch (err) {
          failedNames.push(`${file.name} (${safeErrorMessage(err)})`);
        }
      }

      if (successCount > 0) {
        await loadArsipData(selectedProgramId);
      }
      if (failedNames.length === 0) {
        setArsipFiles([]);
        setArsipKet('');
        if (arsipInputRef.current) arsipInputRef.current.value = '';
        showToast('success', 'Arsip Terunggah', `${successCount} file berhasil disimpan.`);
      } else {
        showToast(
          'info',
          `${successCount} Berhasil, ${failedNames.length} Gagal`,
          failedNames.join('; ')
        );
      }
    } finally {
      setUploadingArsip(false);
    }
  };

  const handleOpenPreview = async (doc: DokumentasiPelatihanRow) => {
    try {
      const { data, error } = await supabaseClient.storage
        .from(BUCKET)
        .createSignedUrl(doc.path_file, 3600);
      if (error || !data?.signedUrl) throw error || new Error('Tautan tidak tersedia.');
      setPreviewDoc({
        title: doc.nama_dokumen || doc.nama_file,
        url: data.signedUrl,
        mimeType: doc.tipe_file || undefined,
        fileName: doc.nama_file,
      });
    } catch (err) {
      showToast('error', 'Gagal Membuka Dokumen', safeErrorMessage(err));
    }
  };

  const handleSaveEditArsip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editArsipDoc || !editArsipForm.nama_dokumen.trim() || !editArsipForm.kategori_dokumen.trim()) {
      showToast('error', 'Data Wajib', 'Nama dan kategori dokumen tidak boleh kosong.');
      return;
    }
    setSavingEditArsip(true);
    try {
      const { data, error } = await supabaseClient
        .from('dokumentasi_pelatihan')
        .update({
          nama_dokumen: editArsipForm.nama_dokumen.trim(),
          kategori_dokumen: editArsipForm.kategori_dokumen.trim(),
          keterangan: editArsipForm.keterangan.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id_dokumentasi', editArsipDoc.id_dokumentasi)
        .select('id_dokumentasi');
      if (error) throw error;
      if (!data || data.length === 0) throw new Error('Perubahan tidak tersimpan.');

      setEditArsipDoc(null);
      await loadArsipData(selectedProgramId);
      showToast('success', 'Arsip Diperbarui', 'Informasi dokumen arsip telah diperbarui.');
    } catch (err) {
      showToast('error', 'Gagal Memperbarui Arsip', safeErrorMessage(err));
    } finally {
      setSavingEditArsip(false);
    }
  };

  const handleReplaceArsipFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileBaru = e.target.files?.[0];
    const targetDoc = replacingDoc;
    if (!fileBaru || !targetDoc) return;
    e.target.value = '';
    setReplacingDoc(null);

    if (fileBaru.size > 10 * 1024 * 1024) {
      showToast('error', 'File Terlalu Besar', 'Ukuran file maksimal 10 MB.');
      return;
    }
    const ok = await confirmAction({
      title: 'Ganti File Arsip?',
      message: `Ganti "${targetDoc.nama_file}" dengan "${fileBaru.name}"?`,
      confirmLabel: 'Ganti File',
    });
    if (!ok) return;

    const safeName = fileBaru.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const pathBaru = `${targetDoc.id_pelatihan}/${Date.now()}_ganti_${safeName}`;
    let uploaded = false;
    let dbUpdated = false;
    try {
      const { error: upErr } = await supabaseClient.storage.from(BUCKET).upload(pathBaru, fileBaru, {
        cacheControl: '3600',
        upsert: false,
        contentType: fileBaru.type || 'application/octet-stream',
      });
      if (upErr) throw upErr;
      uploaded = true;

      const { data: upMeta, error: dbErr } = await supabaseClient
        .from('dokumentasi_pelatihan')
        .update({
          nama_file: fileBaru.name,
          path_file: pathBaru,
          tipe_file: fileBaru.type || null,
          ukuran_file: fileBaru.size,
          updated_at: new Date().toISOString(),
        })
        .eq('id_dokumentasi', targetDoc.id_dokumentasi)
        .select('id_dokumentasi');
      if (dbErr) throw dbErr;
      if (!upMeta || upMeta.length === 0) throw new Error('Data arsip gagal diperbarui.');
      dbUpdated = true;

      if (targetDoc.path_file) {
        await supabaseClient.storage.from(BUCKET).remove([targetDoc.path_file]);
      }
      await loadArsipData(selectedProgramId);
      showToast('success', 'File Diganti', `${fileBaru.name} menggantikan berkas sebelumnya.`);
    } catch (err) {
      if (uploaded && !dbUpdated) {
        await supabaseClient.storage.from(BUCKET).remove([pathBaru]);
      }
      showToast('error', 'Gagal Mengganti File', safeErrorMessage(err));
    }
  };

  const handleDeleteArsip = async (doc: DokumentasiPelatihanRow) => {
    const ok = await confirmAction({
      title: 'Hapus Arsip Dokumentasi?',
      message: `Hapus arsip "${doc.nama_file}"? Data arsip dan file di penyimpanan akan dihapus permanen.`,
      confirmLabel: 'Hapus Arsip',
      danger: true,
    });
    if (!ok) return;

    try {
      if (doc.path_file) {
        const { error: stErr } = await supabaseClient.storage.from(BUCKET).remove([doc.path_file]);
        if (stErr) throw stErr;
      }
      const { data, error: dbErr } = await supabaseClient
        .from('dokumentasi_pelatihan')
        .delete()
        .eq('id_dokumentasi', doc.id_dokumentasi)
        .select('id_dokumentasi');
      if (dbErr) throw dbErr;
      if (!data || data.length === 0) throw new Error('Arsip tidak ditemukan.');
      await loadArsipData(selectedProgramId);
      showToast('success', 'Arsip Dihapus', `${doc.nama_file} telah dihapus.`);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Arsip', safeErrorMessage(err));
    }
  };

  // --- Quick 3-Sheet Excel Export ---
  const handleQuickExportExcel = async () => {
    if (!selectedProgram) return;
    setExportingExcel(true);
    try {
      const id = selectedProgram.id_pelatihan;
      const [pesertaRes, hadirRes, buktiRes] = await Promise.all([
        tpSemua<Record<string, unknown>>(() =>
          supabaseClient
            .from('peserta_pelatihan')
            .select(
              'id_peserta,id_umkm,jenis_peserta,nama_peserta_luar,nama_usaha_luar,instansi_asal,dibatalkan,umkm:master_umkm!peserta_pelatihan_id_umkm_fkey(nama_pelaku_usaha,nama_usaha)'
            )
            .eq('id_pelatihan', id)
            .order('created_at')
            .order('id_peserta')
        ),
        tpSemua<{
          id_peserta: string;
          tanggal_kehadiran: string;
          sesi_ke: number;
          status_kehadiran: string;
          jam_masuk: string | null;
          keterangan: string | null;
        }>(() =>
          supabaseClient
            .from('kehadiran_pelatihan')
            .select(
              'id_peserta,tanggal_kehadiran,sesi_ke,status_kehadiran,jam_masuk,keterangan,peserta_pelatihan!kehadiran_pelatihan_id_peserta_fkey!inner(id_pelatihan)'
            )
            .eq('peserta_pelatihan.id_pelatihan', id)
            .order('tanggal_kehadiran')
            .order('sesi_ke')
            .order('id_kehadiran')
        ),
        tpSemua<{ tanggal_absensi: string; sesi_absensi: number }>(() =>
          supabaseClient
            .from('dokumentasi_pelatihan')
            .select('tanggal_absensi,sesi_absensi')
            .eq('id_pelatihan', id)
            .not('tanggal_absensi', 'is', null)
            .not('sesi_absensi', 'is', null)
            .order('id_dokumentasi')
        ),
      ]);
      if (pesertaRes.error) throw pesertaRes.error;
      if (hadirRes.error) throw hadirRes.error;
      if (buktiRes.error) throw buktiRes.error;

      const pesertaEkspor: PesertaRow[] = (pesertaRes.data || []).map((r) => ({
        ...(r as unknown as PesertaRow),
        umkm: Array.isArray(r.umkm) ? (r.umkm[0] ?? null) : (r.umkm as PesertaRow['umkm']),
      }));
      const hadirEkspor = hadirRes.data || [];
      const buktiEkspor = buktiRes.data || [];

      const pesertaById = new Map(pesertaEkspor.map((p) => [p.id_peserta, p]));
      const rekapMap = new Map<
        string,
        {
          tanggal: string;
          sesi: number;
          jumlahAbsensi: number;
          jumlahBukti: number;
          hitung: Record<string, number>;
        }
      >();
      const getRekapRow = (tanggal: string, sesi: number) => {
        const k = `${tanggal}/${sesi}`;
        let item = rekapMap.get(k);
        if (!item) {
          item = {
            tanggal,
            sesi,
            jumlahAbsensi: 0,
            jumlahBukti: 0,
            hitung: { Hadir: 0, Izin: 0, Sakit: 0, 'Tanpa Keterangan': 0 },
          };
          rekapMap.set(k, item);
        }
        return item;
      };
      hadirEkspor.forEach((h) => {
        const r = getRekapRow(h.tanggal_kehadiran, h.sesi_ke);
        r.jumlahAbsensi++;
        if (h.status_kehadiran in r.hitung) r.hitung[h.status_kehadiran]++;
      });
      buktiEkspor.forEach((b) => {
        getRekapRow(b.tanggal_absensi, b.sesi_absensi).jumlahBukti++;
      });
      const rekapRows = [...rekapMap.values()].sort(
        (a, b) => a.tanggal.localeCompare(b.tanggal) || a.sesi - b.sesi
      );

      const wb = new ExcelJS.Workbook();
      const judul = [selectedProgram.kode_pelatihan, selectedProgram.nama_pelatihan]
        .filter(Boolean)
        .join(' · ');

      const styleHeaderRow = (row: ExcelJS.Row) => {
        row.height = 23;
        row.eachCell((cell) => {
          cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
          cell.alignment = { vertical: 'middle' };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FF64748B' } },
            right: { style: 'thin', color: { argb: 'FF64748B' } },
            bottom: { style: 'thin', color: { argb: 'FF64748B' } },
            left: { style: 'thin', color: { argb: 'FF64748B' } },
          };
        });
      };

      const styleDataRow = (row: ExcelJS.Row) => {
        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
            left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          };
        });
      };

      // Sheet 1: Peserta
      const ws1 = wb.addWorksheet('Peserta');
      ws1.addRow(['Program', judul]);
      ws1.mergeCells(1, 2, 1, 5);
      ws1.addRow([]);
      const h1 = ws1.addRow([
        'Nama',
        'Usaha atau Instansi',
        'Jenis Peserta',
        'Status Pendaftaran',
        'ID UMKM',
      ]);
      styleHeaderRow(h1);
      pesertaEkspor.forEach((p) => {
        const r = ws1.addRow([
          namaPeserta(p),
          p.umkm?.nama_usaha || p.nama_usaha_luar || p.instansi_asal || '',
          p.jenis_peserta,
          p.dibatalkan ? 'Dibatalkan' : 'Aktif',
          p.id_umkm || '',
        ]);
        styleDataRow(r);
      });
      [28, 28, 18, 20, 18].forEach((w, i) => (ws1.getColumn(i + 1).width = w));

      // Sheet 2: Detail Kehadiran (dengan Kop Surat)
      const ws2 = wb.addWorksheet('Detail Kehadiran');
      const cols2 = 9;
      blokKop.forEach(([teks, ukuran, tebal]) => {
        const r = ws2.addRow([null, teks]);
        ws2.mergeCells(r.number, 2, r.number, cols2);
        r.height = 17;
        const c = r.getCell(2);
        c.font = { size: ukuran, bold: tebal };
        c.alignment = { horizontal: 'center', vertical: 'middle' };
      });
      ws2.addImage(wb.addImage({ base64: logoKopSukabumi, extension: 'png' }), {
        tl: { col: 0.14, row: 0.3 },
        ext: { width: 72, height: 90 },
      });
      const lineRow = ws2.addRow([]);
      lineRow.height = 4;
      for (let i = 1; i <= cols2; i++) lineRow.getCell(i).border = { bottom: { style: 'thick' } };
      const titleRow = ws2.addRow(['DAFTAR HADIR PELATIHAN UMKM']);
      ws2.mergeCells(titleRow.number, 1, titleRow.number, cols2);
      titleRow.height = 28;
      titleRow.getCell(1).font = { size: 14, bold: true };
      titleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

      const mulai = selectedProgram.tanggal_mulai;
      const selesai = selectedProgram.tanggal_selesai;
      const jadwalText = mulai
        ? [formatTanggalID(mulai), selesai && selesai !== mulai ? formatTanggalID(selesai) : '']
            .filter(Boolean)
            .join(' s.d. ')
        : '-';
      [
        ['Kode program', selectedProgram.kode_pelatihan || '-'],
        ['Nama pelatihan', selectedProgram.nama_pelatihan || '-'],
        ['Tanggal pelatihan', jadwalText],
        ['Lokasi', selectedProgram.lokasi || '-'],
        ['Penyelenggara', selectedProgram.penyelenggara || '-'],
        ['Peserta aktif', pesertaEkspor.filter((p) => !p.dibatalkan).length],
      ].forEach(([lbl, val]) => {
        const r = ws2.addRow([lbl, null, val]);
        ws2.mergeCells(r.number, 1, r.number, 2);
        ws2.mergeCells(r.number, 3, r.number, cols2);
        r.getCell(1).font = { bold: true };
      });
      ws2.addRow([]);
      const h2 = ws2.addRow([
        'No.',
        'Tanggal',
        'Sesi',
        'Nama',
        'Status Pendaftaran',
        'Kehadiran',
        'Jam Masuk',
        'Keterangan',
        'Tanda Tangan Peserta',
      ]);
      styleHeaderRow(h2);
      hadirEkspor.forEach((h, idx) => {
        const p = pesertaById.get(h.id_peserta);
        const r = ws2.addRow([
          idx + 1,
          h.tanggal_kehadiran,
          h.sesi_ke,
          p ? namaPeserta(p) : h.id_peserta,
          p ? (p.dibatalkan ? 'Dibatalkan' : 'Aktif') : '',
          h.status_kehadiran,
          h.jam_masuk || '',
          h.keterangan || '',
          `${idx + 1}. ................`,
        ]);
        r.height = 30;
        styleDataRow(r);
        r.getCell(9).alignment = {
          horizontal: (idx + 1) % 2 === 1 ? 'left' : 'right',
          vertical: 'middle',
        };
      });
      [8, 14, 8, 26, 18, 18, 12, 24, 28].forEach((w, i) => (ws2.getColumn(i + 1).width = w));

      // Sheet 3: Rekap per Sesi
      const ws3 = wb.addWorksheet('Rekap per Sesi');
      ws3.addRow(['Program', judul]);
      ws3.mergeCells(1, 2, 1, 9);
      ws3.addRow([]);
      const h3 = ws3.addRow([
        'Tanggal',
        'Sesi',
        'Hadir',
        'Izin',
        'Sakit',
        'Tanpa Keterangan',
        'Catatan Absensi',
        'Jumlah File Bukti',
        'Status Bukti',
      ]);
      styleHeaderRow(h3);
      rekapRows.forEach((rk) => {
        const r = ws3.addRow([
          rk.tanggal,
          rk.sesi,
          rk.hitung.Hadir,
          rk.hitung.Izin,
          rk.hitung.Sakit,
          rk.hitung['Tanpa Keterangan'],
          rk.jumlahAbsensi,
          rk.jumlahBukti,
          rk.jumlahBukti ? 'Sudah diunggah' : 'Belum diunggah',
        ]);
        styleDataRow(r);
      });
      [15, 10, 10, 10, 10, 18, 18, 18, 20].forEach((w, i) => (ws3.getColumn(i + 1).width = w));

      const buf = await wb.xlsx.writeBuffer();
      const safeFile = judul.replace(/[^a-z0-9_-]+/gi, '_').slice(0, 80) || 'Pelatihan';
      downloadBlob(
        new Blob([buf], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        `TARAPTI_${safeFile}.xlsx`
      );
      showToast('success', 'Excel Siap', `Rekap 3 sheet untuk ${judul} diunduh.`);
    } catch (err) {
      showToast('error', 'Gagal Mengekspor Excel', safeErrorMessage(err));
    } finally {
      setExportingExcel(false);
    }
  };

  const columns: ColumnDef<PelatihanRow>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        align: 'center',
        className: 'w-12',
        render: (_, idx) => <span className="text-slate-500 font-mono text-xs">{idx + 1}</span>,
      },
      {
        key: 'kode',
        header: 'Kode',
        searchableText: (r) => r.kode_pelatihan || '',
        render: (r) => (
          <span className="font-mono text-xs font-bold text-[#0F4C81]">
            {r.kode_pelatihan || '-'}
          </span>
        ),
      },
      {
        key: 'nama',
        header: 'Program Pelatihan',
        searchableText: (r) => `${r.nama_pelatihan} ${r.jenis_pelatihan || ''} ${r.lokasi || ''}`,
        render: (r) => (
          <div>
            <p className="font-bold text-slate-900">{r.nama_pelatihan}</p>
            <p className="text-xs text-slate-500">
              {[r.jenis_pelatihan, r.lokasi].filter(Boolean).join(' · ') || '-'}
            </p>
          </div>
        ),
      },
      {
        key: 'jadwal',
        header: 'Jadwal',
        render: (r) => (
          <span className="text-xs text-slate-700 whitespace-nowrap">
            {r.tanggal_mulai
              ? `${formatTanggalID(r.tanggal_mulai)}${
                  r.tanggal_selesai && r.tanggal_selesai !== r.tanggal_mulai
                    ? ` – ${formatTanggalID(r.tanggal_selesai)}`
                    : ''
                }`
              : '-'}
          </span>
        ),
      },
      {
        key: 'penyelenggara',
        header: 'Penyelenggara',
        searchableText: (r) => r.penyelenggara || '',
        render: (r) => <span className="text-xs text-slate-600">{r.penyelenggara || '-'}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        filterLabel: 'Status',
        filterValue: (r) => r.status_pelatihan || 'Direncanakan',
        render: (r) => <StatusBadge status={r.status_pelatihan || 'Direncanakan'} />,
      },
      {
        key: 'aksi',
        header: 'Aksi',
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleJumpKelola(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5B54] transition"
            >
              <Users className="h-3.5 w-3.5" />
              Kelola Program
            </button>
            <button
              type="button"
              onClick={() => setDetailProgram(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition"
            >
              <Eye className="h-3.5 w-3.5" />
              Detail
            </button>
            <button
              type="button"
              onClick={() => handleEditProgram(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleDeleteProgram(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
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

  const hadirSummaryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      Hadir: 0,
      Izin: 0,
      Sakit: 0,
      'Tanpa Keterangan': 0,
      'Belum Diisi': 0,
    };
    hadirDrafts.forEach((d) => {
      if (d.status && d.status in counts) counts[d.status]++;
      else if (!d.dibatalkan) counts['Belum Diisi']++;
    });
    return counts;
  }, [hadirDrafts]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pelatihan UMKM"
        description="Kelola program pelatihan, narasumber, pendaftaran peserta, absensi per sesi, bukti tanda tangan, dan arsip dokumentasi."
        icon={<GraduationCap className="h-5 w-5" />}
        actions={
          <button
            type="button"
            onClick={() => {
              loadPrograms();
              if (selectedProgramId) loadSelectedProgramAll(selectedProgramId);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingPrograms ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        }
      />

      {/* Top Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setMainTab('program')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            mainTab === 'program'
              ? 'bg-[#0F4C81] text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Daftar &amp; Input Program ({programs.length})
        </button>
        <button
          type="button"
          onClick={() => setMainTab('kelola')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            mainTab === 'kelola'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Users className="h-4 w-4" />
          Kelola Program, Absensi &amp; Arsip
          {selectedProgram && (
            <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px]">
              {selectedProgram.kode_pelatihan}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: PROGRAM PELATIHAN */}
      {mainTab === 'program' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSubmitProgram}
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingProgramId ? 'Edit Program Pelatihan' : 'Tambah Program Pelatihan Baru'}
                </h2>
                <p className="text-xs text-slate-500">
                  Lengkapi identitas program, jadwal pelaksanaan, serta ringkasan materi.
                </p>
              </div>
              {editingProgramId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProgramId(null);
                    setProgramForm(INITIAL_PROGRAM_FORM);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Batal Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kode Pelatihan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={programForm.kode_pelatihan}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, kode_pelatihan: e.target.value }))
                  }
                  placeholder="Contoh: PLT-2026-01"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Program Pelatihan <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={programForm.nama_pelatihan}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, nama_pelatihan: e.target.value }))
                  }
                  placeholder="Contoh: Pelatihan Kemasan & Digital Marketing UMKM"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jenis Pelatihan
                </label>
                <input
                  type="text"
                  value={programForm.jenis_pelatihan}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, jenis_pelatihan: e.target.value }))
                  }
                  placeholder="Teknis / Manajerial / Digital"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Penyelenggara
                </label>
                <input
                  type="text"
                  value={programForm.penyelenggara}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, penyelenggara: e.target.value }))
                  }
                  placeholder="UPTD PLUT KUMKM Kab. Sukabumi"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                <select
                  value={programForm.status_pelatihan}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, status_pelatihan: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                >
                  {STATUS_PROGRAM.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Mulai
                </label>
                <input
                  type="date"
                  value={programForm.tanggal_mulai}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, tanggal_mulai: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Selesai
                </label>
                <input
                  type="date"
                  value={programForm.tanggal_selesai}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, tanggal_selesai: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Lokasi</label>
                <input
                  type="text"
                  value={programForm.lokasi}
                  onChange={(e) => setProgramForm((p) => ({ ...p, lokasi: e.target.value }))}
                  placeholder="Aula PLUT Cikembar / Hotel ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Alamat Lokasi Lengkap
                </label>
                <input
                  type="text"
                  value={programForm.alamat_lokasi}
                  onChange={(e) =>
                    setProgramForm((p) => ({ ...p, alamat_lokasi: e.target.value }))
                  }
                  placeholder="Jl. Perintis Kemerdekaan Komplek Pusbang Da'i..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>

              <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deskripsi Program
                  </label>
                  <textarea
                    rows={2}
                    value={programForm.deskripsi}
                    onChange={(e) =>
                      setProgramForm((p) => ({ ...p, deskripsi: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Garis Besar Materi
                  </label>
                  <textarea
                    rows={2}
                    value={programForm.materi}
                    onChange={(e) =>
                      setProgramForm((p) => ({ ...p, materi: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={savingProgram}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#0B3860] disabled:opacity-60 transition"
              >
                <Save className="h-4 w-4" />
                {savingProgram
                  ? 'Menyimpan...'
                  : editingProgramId
                    ? 'Update Pelatihan'
                    : 'Simpan Pelatihan'}
              </button>
            </div>
          </form>

          <DataTable
            data={programs}
            columns={columns}
            keyField={(r) => r.id_pelatihan}
            loading={loadingPrograms}
            searchPlaceholder="Cari kode, nama program, jenis, atau penyelenggara..."
            emptyMessage="Belum ada program pelatihan yang tercatat."
          />
        </div>
      )}

      {/* TAB 2: KELOLA PROGRAM TERPILIH */}
      {mainTab === 'kelola' && (
        <div className="space-y-5">
          {/* Program Selector Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5">
                  Pilih Program Pelatihan untuk Dikelola
                </label>
                <SearchableSelect
                  options={programs.map((p) => ({
                    value: String(p.id_pelatihan),
                    label: [p.kode_pelatihan, p.nama_pelatihan].filter(Boolean).join(' · '),
                    sublabel: p.tanggal_mulai
                      ? `${formatTanggalID(p.tanggal_mulai)} · ${p.lokasi || 'Tanpa lokasi'}`
                      : p.lokasi || undefined,
                  }))}
                  value={selectedProgramId}
                  onChange={handleSelectProgram}
                  placeholder="Pilih program pelatihan..."
                  searchPlaceholder="Ketik kode atau nama program..."
                />
              </div>

              {selectedProgram && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={exportingExcel}
                    onClick={handleQuickExportExcel}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#0B5B54] transition disabled:opacity-60"
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    {exportingExcel ? 'Menyiapkan Excel...' : 'Ekspor Excel 3 Sheet'}
                  </button>
                </div>
              )}
            </div>

            {selectedProgram && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs">
                <div>
                  <span className="text-slate-500 block">Jadwal</span>
                  <span className="font-bold text-slate-800">
                    {selectedProgram.tanggal_mulai
                      ? `${formatTanggalID(selectedProgram.tanggal_mulai)}${
                          selectedProgram.tanggal_selesai &&
                          selectedProgram.tanggal_selesai !== selectedProgram.tanggal_mulai
                            ? ` – ${formatTanggalID(selectedProgram.tanggal_selesai)}`
                            : ''
                        }`
                      : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Lokasi</span>
                  <span className="font-bold text-slate-800">{selectedProgram.lokasi || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Narasumber</span>
                  <span className="font-bold text-slate-800">
                    {relasiNarasumber.length} narasumber
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Peserta Aktif / Total</span>
                  <span className="font-bold text-slate-800">
                    {pesertaList.filter((p) => !p.dibatalkan).length} / {pesertaList.length}
                  </span>
                </div>
              </div>
            )}
          </div>

          {!selectedProgram ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Pilih program pelatihan di atas untuk mengelola narasumber, peserta, absensi, dan arsip dokumentasi.
            </div>
          ) : loadingManage ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Memuat rincian program...
            </div>
          ) : (
            <div className="space-y-5">
              {/* Sub-navigation for selected program */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['narasumber', 'Narasumber', <UserCheck className="h-3.5 w-3.5" key="n" />],
                    ['peserta', `Peserta (${pesertaList.length})`, <Users className="h-3.5 w-3.5" key="p" />],
                    ['kehadiran', 'Kehadiran & Bukti Sesi', <CalendarDays className="h-3.5 w-3.5" key="k" />],
                    ['arsip', `Arsip & Dokumentasi (${arsipList.length})`, <FolderArchive className="h-3.5 w-3.5" key="a" />],
                  ] as const
                ).map(([id, label, icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setManageTab(id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      manageTab === id
                        ? 'bg-[#0F4C81] text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>

              {/* SUB-TAB: NARASUMBER */}
              {manageTab === 'narasumber' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <form
                    onSubmit={handleSaveMasterNs}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                  >
                    <h3 className="text-sm font-bold text-slate-900">
                      1. Master Data Narasumber
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Pilih untuk Edit (atau biarkan kosong untuk baru)
                      </label>
                      <select
                        value={selectedMasterNsId}
                        onChange={(e) => handleSelectMasterNs(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">+ Tambah Narasumber Baru</option>
                        {narasumberMaster.map((n) => (
                          <option key={n.id_narasumber} value={n.id_narasumber}>
                            {n.nama_narasumber}
                            {n.instansi ? ` · ${n.instansi}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Nama Narasumber <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={masterNsForm.nama_narasumber}
                          onChange={(e) =>
                            setMasterNsForm((f) => ({ ...f, nama_narasumber: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Instansi
                        </label>
                        <input
                          type="text"
                          value={masterNsForm.instansi}
                          onChange={(e) =>
                            setMasterNsForm((f) => ({ ...f, instansi: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Bidang Keahlian
                        </label>
                        <input
                          type="text"
                          value={masterNsForm.bidang_keahlian}
                          onChange={(e) =>
                            setMasterNsForm((f) => ({ ...f, bidang_keahlian: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          No. HP
                        </label>
                        <input
                          type="text"
                          value={masterNsForm.no_hp}
                          onChange={(e) =>
                            setMasterNsForm((f) => ({ ...f, no_hp: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          value={masterNsForm.email}
                          onChange={(e) =>
                            setMasterNsForm((f) => ({ ...f, email: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={savingNs}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {selectedMasterNsId ? 'Perbarui Profil Narasumber' : 'Simpan Narasumber Baru'}
                    </button>
                  </form>

                  <div className="space-y-4">
                    <form
                      onSubmit={handleLinkNarasumber}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                    >
                      <h3 className="text-sm font-bold text-slate-900">
                        2. Tautkan Narasumber ke Program Ini
                      </h3>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Pilih Narasumber
                        </label>
                        <select
                          required
                          value={linkNsId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setLinkNsId(id);
                            const rel = relasiNarasumber.find((r) => r.id_narasumber === id);
                            setLinkMateri(rel?.materi_dibawakan || '');
                          }}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Pilih narasumber...</option>
                          {narasumberMaster.map((n) => (
                            <option key={n.id_narasumber} value={n.id_narasumber}>
                              {n.nama_narasumber}
                              {n.instansi ? ` · ${n.instansi}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Materi Dibawakan
                        </label>
                        <input
                          type="text"
                          value={linkMateri}
                          onChange={(e) => setLinkMateri(e.target.value)}
                          placeholder="Judul sesi / materi narasumber"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={savingNs}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B5B54] disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Simpan Tautan Narasumber
                      </button>
                    </form>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                        Narasumber Terdaftar di Program ({relasiNarasumber.length})
                      </h4>
                      {relasiNarasumber.length === 0 ? (
                        <p className="text-xs text-slate-500">Belum ada narasumber ditautkan.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="min-w-full text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-left text-slate-500">
                                <th className="py-2 pr-3">Nama</th>
                                <th className="py-2 pr-3">Instansi</th>
                                <th className="py-2 pr-3">Materi</th>
                                <th className="py-2">Aksi</th>
                              </tr>
                            </thead>
                            <tbody>
                              {relasiNarasumber.map((rel) => {
                                const orang = narasumberMaster.find(
                                  (m) => m.id_narasumber === rel.id_narasumber
                                );
                                const nama = orang?.nama_narasumber || rel.id_narasumber;
                                return (
                                  <tr key={rel.id} className="border-b border-slate-100">
                                    <td className="py-2 pr-3 font-semibold text-slate-800">{nama}</td>
                                    <td className="py-2 pr-3 text-slate-600">
                                      {orang?.instansi || '-'}
                                    </td>
                                    <td className="py-2 pr-3 text-slate-600">
                                      {rel.materi_dibawakan || '-'}
                                    </td>
                                    <td className="py-2">
                                      <button
                                        type="button"
                                        onClick={() => handleDetachNarasumber(rel, nama)}
                                        className="font-semibold text-rose-600 hover:underline"
                                      >
                                        Lepas
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-TAB: PESERTA */}
              {manageTab === 'peserta' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleSavePeserta}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <UserPlus className="h-4 w-4 text-[#0F4C81]" />
                        {editingPesertaId ? 'Edit Peserta Luar' : 'Tambahkan Peserta Pelatihan'}
                      </h3>
                      {editingPesertaId && (
                        <button
                          type="button"
                          onClick={resetPesertaForm}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Batal Edit
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Jenis Peserta
                        </label>
                        <select
                          disabled={Boolean(editingPesertaId)}
                          value={pesertaForm.jenis_peserta}
                          onChange={(e) =>
                            setPesertaForm((f) => ({ ...f, jenis_peserta: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                        >
                          <option value="UMKM Terdaftar">UMKM Terdaftar</option>
                          <option value="Peserta Luar">Peserta Luar</option>
                        </select>
                      </div>

                      {pesertaForm.jenis_peserta === 'UMKM Terdaftar' ? (
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Cari &amp; Pilih UMKM <span className="text-rose-500">*</span>
                          </label>
                          <SearchableSelect
                            options={umkmList.map((u) => {
                              const exists = pesertaList.some((p) => p.id_umkm === u.id_umkm);
                              return {
                                value: u.id_umkm,
                                label: `${u.nama_pelaku_usaha || '-'} · ${u.nama_usaha || '-'}`,
                                sublabel: exists ? `${u.id_umkm} (Sudah tercatat)` : u.id_umkm,
                              };
                            })}
                            value={pesertaForm.id_umkm}
                            onChange={(val) => setPesertaForm((f) => ({ ...f, id_umkm: val }))}
                            placeholder="Ketik nama pelaku, usaha, atau ID UMKM..."
                          />
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Nama Peserta Luar <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              required
                              value={pesertaForm.nama_peserta_luar}
                              onChange={(e) =>
                                setPesertaForm((f) => ({ ...f, nama_peserta_luar: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Nama Usaha
                            </label>
                            <input
                              type="text"
                              value={pesertaForm.nama_usaha_luar}
                              onChange={(e) =>
                                setPesertaForm((f) => ({ ...f, nama_usaha_luar: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Instansi Asal
                            </label>
                            <input
                              type="text"
                              value={pesertaForm.instansi_asal}
                              onChange={(e) =>
                                setPesertaForm((f) => ({ ...f, instansi_asal: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              No. HP
                            </label>
                            <input
                              type="text"
                              value={pesertaForm.no_hp_luar}
                              onChange={(e) =>
                                setPesertaForm((f) => ({ ...f, no_hp_luar: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Alamat
                            </label>
                            <input
                              type="text"
                              value={pesertaForm.alamat_luar}
                              onChange={(e) =>
                                setPesertaForm((f) => ({ ...f, alamat_luar: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingPeserta}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-60"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {editingPesertaId ? 'Simpan Perubahan' : 'Tambahkan Peserta'}
                      </button>
                    </div>
                  </form>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h4 className="text-sm font-bold text-slate-900 mb-3">
                      Daftar Peserta ({pesertaList.length})
                    </h4>
                    {pesertaList.length === 0 ? (
                      <p className="text-xs text-slate-500">Belum ada peserta terdaftar.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-left text-slate-500">
                              <th className="py-2 pr-3">No</th>
                              <th className="py-2 pr-3">Nama Peserta</th>
                              <th className="py-2 pr-3">Usaha / Instansi</th>
                              <th className="py-2 pr-3">Jenis</th>
                              <th className="py-2 pr-3">Status</th>
                              <th className="py-2">Aksi</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pesertaList.map((p, idx) => (
                              <tr key={p.id_peserta} className="border-b border-slate-100">
                                <td className="py-2 pr-3 text-slate-400">{idx + 1}</td>
                                <td className="py-2 pr-3 font-semibold text-slate-800">
                                  {namaPeserta(p)}
                                </td>
                                <td className="py-2 pr-3 text-slate-600">
                                  {p.umkm?.nama_usaha || p.nama_usaha_luar || p.instansi_asal || '-'}
                                </td>
                                <td className="py-2 pr-3">{p.jenis_peserta}</td>
                                <td className="py-2 pr-3">
                                  <StatusBadge status={p.dibatalkan ? 'Dibatalkan' : 'Aktif'} />
                                </td>
                                <td className="py-2">
                                  <div className="flex flex-wrap gap-2.5">
                                    {p.jenis_peserta === 'Peserta Luar' && !p.dibatalkan && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingPesertaId(p.id_peserta);
                                          setPesertaForm({
                                            jenis_peserta: 'Peserta Luar',
                                            id_umkm: '',
                                            nama_peserta_luar: p.nama_peserta_luar || '',
                                            nama_usaha_luar: p.nama_usaha_luar || '',
                                            instansi_asal: p.instansi_asal || '',
                                            no_hp_luar: p.no_hp_luar || '',
                                            alamat_luar: p.alamat_luar || '',
                                          });
                                        }}
                                        className="font-semibold text-[#0F4C81] hover:underline"
                                      >
                                        Ubah
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePesertaStatus(p)}
                                      className={`font-semibold hover:underline ${
                                        p.dibatalkan ? 'text-emerald-700' : 'text-rose-600'
                                      }`}
                                    >
                                      {p.dibatalkan ? 'Aktifkan Kembali' : 'Batalkan Pendaftaran'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUB-TAB: KEHADIRAN & BUKTI SESI */}
              {manageTab === 'kehadiran' && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div className="flex flex-wrap items-end gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Tanggal Kehadiran
                          </label>
                          <input
                            type="date"
                            value={hadirTanggal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setHadirTanggal(val);
                              handleLoadKehadiranClick(val, hadirSesi);
                            }}
                            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">
                            Sesi Ke-
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={hadirSesi}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setHadirSesi(val);
                              handleLoadKehadiranClick(hadirTanggal, val);
                            }}
                            className="w-24 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLoadKehadiranClick()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Muat Daftar Hadir
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handlePrintDaftarHadir}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-900"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Cetak Lembar TTD A4
                      </button>
                    </div>

                    {outOfScheduleWarning && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
                        {outOfScheduleWarning}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-slate-700">
                        Ringkasan: Hadir {hadirSummaryCounts.Hadir} · Izin {hadirSummaryCounts.Izin} ·
                        Sakit {hadirSummaryCounts.Sakit} · Tanpa Ket{' '}
                        {hadirSummaryCounts['Tanpa Keterangan']} · Belum Diisi{' '}
                        {hadirSummaryCounts['Belum Diisi']}
                      </span>
                      {dirtyHadirChanges.length > 0 && (
                        <span className="font-bold text-amber-700">
                          {dirtyHadirChanges.length} baris absensi belum disimpan
                        </span>
                      )}
                    </div>

                    <form onSubmit={handleSaveKehadiran} className="space-y-4">
                      {hadirDrafts.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          Belum ada peserta aktif untuk dicatat kehadirannya.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="min-w-full text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-left text-slate-500">
                                <th className="py-2 pr-3">Nama Peserta</th>
                                <th className="py-2 pr-3">Status Kehadiran</th>
                                <th className="py-2 pr-3">Jam Masuk</th>
                                <th className="py-2">Keterangan</th>
                              </tr>
                            </thead>
                            <tbody>
                              {hadirDrafts.map((row) => (
                                <tr key={row.id_peserta} className="border-b border-slate-100">
                                  <td className="py-2 pr-3 font-semibold text-slate-800">
                                    {row.nama}
                                    {row.dibatalkan && (
                                      <span className="ml-1 text-rose-600">(Dibatalkan)</span>
                                    )}
                                    <span className="block text-[11px] font-normal text-slate-400">
                                      {row.usaha}
                                    </span>
                                  </td>
                                  {row.dibatalkan ? (
                                    <>
                                      <td className="py-2 pr-3">{row.status || '-'}</td>
                                      <td className="py-2 pr-3">{row.jam || '-'}</td>
                                      <td className="py-2">{row.ket || '-'}</td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="py-2 pr-3">
                                        <select
                                          value={row.status}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setHadirDrafts((prev) =>
                                              prev.map((d) =>
                                                d.id_peserta === row.id_peserta
                                                  ? { ...d, status: val }
                                                  : d
                                              )
                                            );
                                          }}
                                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        >
                                          <option value="" disabled={row.hasExisting}>
                                            Belum Diisi
                                          </option>
                                          {STATUS_HADIR.map((st) => (
                                            <option key={st} value={st}>
                                              {st}
                                            </option>
                                          ))}
                                        </select>
                                      </td>
                                      <td className="py-2 pr-3">
                                        <input
                                          type="time"
                                          step="1"
                                          disabled={!row.status}
                                          value={row.jam}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setHadirDrafts((prev) =>
                                              prev.map((d) =>
                                                d.id_peserta === row.id_peserta
                                                  ? { ...d, jam: val }
                                                  : d
                                              )
                                            );
                                          }}
                                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                                        />
                                      </td>
                                      <td className="py-2">
                                        <input
                                          type="text"
                                          disabled={!row.status}
                                          value={row.ket}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setHadirDrafts((prev) =>
                                              prev.map((d) =>
                                                d.id_peserta === row.id_peserta
                                                  ? { ...d, ket: val }
                                                  : d
                                              )
                                            );
                                          }}
                                          placeholder="Catatan singkat"
                                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                                        />
                                      </td>
                                    </>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {hadirDrafts.length > 0 && (
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={savingHadir || dirtyHadirChanges.length === 0}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-5 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {savingHadir ? 'Menyimpan...' : 'Simpan Perubahan Kehadiran'}
                          </button>
                        </div>
                      )}
                    </form>
                  </div>

                  {/* Bukti Tanda Tangan Sesi */}
                  {loadedSession && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                      <h4 className="text-sm font-bold text-slate-900">
                        Bukti Tanda Tangan Sesi ({formatTanggalID(loadedSession.tanggal)} · Sesi{' '}
                        {loadedSession.sesi})
                      </h4>
                      <form
                        onSubmit={handleUploadProof}
                        className="flex flex-wrap items-center gap-3"
                      >
                        <input
                          ref={proofInputRef}
                          type="file"
                          accept=".pdf,image/png,image/jpeg,image/webp"
                          className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0F4C81]"
                        />
                        <button
                          type="submit"
                          disabled={uploadingProof}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B5B54] disabled:opacity-60"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {uploadingProof ? 'Mengunggah...' : 'Unggah Bukti TTD'}
                        </button>
                      </form>

                      {sessionProofs.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          Belum ada bukti tanda tangan untuk sesi ini.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {sessionProofs.map((pr) => (
                            <button
                              key={pr.id_dokumentasi}
                              type="button"
                              onClick={() => handleOpenPreview(pr)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              {pr.nama_file}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* SUB-TAB: ARSIP & DOKUMENTASI */}
              {manageTab === 'arsip' && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleUploadArsip}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900">
                      Unggah Dokumentasi &amp; Arsip Program
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Kategori Dokumen
                        </label>
                        <select
                          value={arsipKategori}
                          onChange={(e) => setArsipKategori(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {KATEGORI_ARSIP.map((k) => (
                            <option key={k} value={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Pilih File (bisa beberapa file, maks. 10 MB/file)
                        </label>
                        <input
                          ref={arsipInputRef}
                          type="file"
                          multiple
                          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                          onChange={(e) => setArsipFiles(Array.from(e.target.files || []))}
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#0F4C81]"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Keterangan (opsional)
                        </label>
                        <input
                          type="text"
                          value={arsipKet}
                          onChange={(e) => setArsipKet(e.target.value)}
                          placeholder="Catatan singkat isi dokumentasi"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={uploadingArsip || arsipFiles.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingArsip
                          ? 'Mengunggah...'
                          : `Unggah Dokumentasi${arsipFiles.length ? ` (${arsipFiles.length})` : ''}`}
                      </button>
                    </div>
                  </form>

                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                    onChange={handleReplaceArsipFile}
                    className="hidden"
                  />

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                    <h4 className="text-sm font-bold text-slate-900">
                      Arsip Program Tersimpan ({arsipList.length})
                    </h4>
                    {loadingArsip ? (
                      <p className="text-xs text-slate-500">Memuat arsip dokumentasi...</p>
                    ) : arsipList.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        Belum ada dokumentasi untuk program ini.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {arsipList.map((doc) => (
                          <div
                            key={doc.id_dokumentasi}
                            className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 bg-slate-50/40"
                          >
                            <div className="space-y-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                                  <FileText className="h-4 w-4 text-[#0F4C81] shrink-0" />
                                  <span className="truncate">{doc.nama_dokumen}</span>
                                </p>
                                <span className="rounded-md bg-sky-50 border border-sky-100 px-2 py-0.5 text-[10px] font-bold text-[#0F4C81] shrink-0">
                                  {doc.kategori_dokumen}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 truncate">
                                {doc.nama_file} ({formatFileSize(doc.ukuran_file)})
                              </p>
                              {doc.tanggal_unggah && (
                                <p className="text-[11px] text-slate-400">
                                  Diunggah:{' '}
                                  {new Date(doc.tanggal_unggah).toLocaleString('id-ID', {
                                    timeZone: 'Asia/Jakarta',
                                  })}
                                </p>
                              )}
                              {doc.keterangan && (
                                <p className="text-xs text-slate-600 pt-1">{doc.keterangan}</p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
                              <button
                                type="button"
                                onClick={() => handleOpenPreview(doc)}
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                Lihat / Unduh
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditArsipDoc(doc);
                                  setEditArsipForm({
                                    nama_dokumen: doc.nama_dokumen || '',
                                    kategori_dokumen: doc.kategori_dokumen || '',
                                    keterangan: doc.keterangan || '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Edit Keterangan
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplacingDoc(doc);
                                  replaceInputRef.current?.click();
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                Ganti File
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteArsip(doc)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
            </div>
          )}
        </div>
      )}

      {/* Detail Program Modal */}
      <Modal
        open={Boolean(detailProgram)}
        onClose={() => setDetailProgram(null)}
        title={detailProgram?.nama_pelatihan || 'Detail Program Pelatihan'}
        subtitle={detailProgram?.kode_pelatihan || undefined}
      >
        {detailProgram && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-bold text-slate-400 uppercase">Jenis Pelatihan</dt>
              <dd className="font-semibold text-slate-800">
                {detailProgram.jenis_pelatihan || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-400 uppercase">Status</dt>
              <dd className="mt-0.5">
                <StatusBadge status={detailProgram.status_pelatihan || 'Direncanakan'} />
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-400 uppercase">Penyelenggara</dt>
              <dd className="font-semibold text-slate-800">
                {detailProgram.penyelenggara || '-'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-slate-400 uppercase">Jadwal Pelaksanaan</dt>
              <dd className="font-semibold text-slate-800">
                {detailProgram.tanggal_mulai
                  ? `${formatTanggalID(detailProgram.tanggal_mulai)}${
                      detailProgram.tanggal_selesai
                        ? ` – ${formatTanggalID(detailProgram.tanggal_selesai)}`
                        : ''
                    }`
                  : '-'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-bold text-slate-400 uppercase">Lokasi &amp; Alamat</dt>
              <dd className="font-semibold text-slate-800">
                {[detailProgram.lokasi, detailProgram.alamat_lokasi].filter(Boolean).join(' · ') ||
                  '-'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-bold text-slate-400 uppercase">Deskripsi</dt>
              <dd className="text-slate-700 whitespace-pre-line">
                {detailProgram.deskripsi || '-'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-bold text-slate-400 uppercase">Materi</dt>
              <dd className="text-slate-700 whitespace-pre-line">
                {detailProgram.materi || '-'}
              </dd>
            </div>
          </dl>
        )}
      </Modal>

      {/* Edit Metadata Arsip Modal */}
      <Modal
        open={Boolean(editArsipDoc)}
        onClose={() => setEditArsipDoc(null)}
        title="Edit Informasi Arsip"
        subtitle={editArsipDoc?.nama_file}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveEditArsip} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Dokumen</label>
            <input
              type="text"
              required
              value={editArsipForm.nama_dokumen}
              onChange={(e) =>
                setEditArsipForm((f) => ({ ...f, nama_dokumen: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Kategori Dokumen
            </label>
            <input
              type="text"
              required
              value={editArsipForm.kategori_dokumen}
              onChange={(e) =>
                setEditArsipForm((f) => ({ ...f, kategori_dokumen: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Keterangan</label>
            <textarea
              rows={3}
              value={editArsipForm.keterangan}
              onChange={(e) =>
                setEditArsipForm((f) => ({ ...f, keterangan: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditArsipDoc(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingEditArsip}
              className="rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-60"
            >
              {savingEditArsip ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
