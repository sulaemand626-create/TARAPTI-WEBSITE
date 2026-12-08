import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Edit3,
  Eye,
  FilePlus2,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  fetchDefaultWilayah,
  safeErrorMessage,
  supabaseClient,
  tpSemua,
} from '../lib/supabase';
import {
  KOPERASI_DETAIL_TABS,
  KOPERASI_DOK,
  KOPERASI_SEC,
  KOPERASI_WAJIB_BISNIS,
  ViewId,
} from '../lib/constants';
import { UserRole, WilayahState } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { WilayahSelector } from '../components/ui/WilayahSelector';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

interface MasterKoperasiRow {
  id_koperasi: string;
  nama_koperasi: string | null;
  kecamatan: string | null;
  desa_kelurahan: string | null;
  status: string | null;
  tanggal_status: string | null;
  jumlah_kategori_terisi?: number;
}

interface RiwayatKoperasiRow {
  no: number;
  tanggal_status: string | null;
  nama_koperasi: string | null;
  kecamatan: string | null;
  desa_kelurahan: string | null;
  status: string | null;
  keterangan: string | null;
}

interface SkemaCol {
  tabel: string;
  kolom: string;
  tipe: string;
  wajib: boolean;
  pk: boolean;
  otomatis: boolean;
}

interface TabCompleteness {
  namaTabel: string;
  namaKategori: string;
  status: 'lengkap' | 'belum_lengkap' | 'belum_diisi' | 'gagal';
  kolomKosong: string[];
  jumlahRecordKurang: number;
}

const PANJANG_REGEX =
  /keterangan|deskripsi|visi|misi|hasil|rekomendasi|permasalahan|kebutuhan|materi|agenda|catatan|temuan|alamat|kendala|ringkasan|tindak_lanjut|sarana|inventaris|kondisi/;
const NUMERIC_TYPES = ['integer', 'bigint', 'smallint', 'numeric', 'double precision', 'real'];

// Ekstrak peta opsi select dari KOPERASI_SEC agar sinkron dengan Input Koperasi
const KOPERASI_SELECT_OPTIONS: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const [, fields] of KOPERASI_SEC) {
    for (const def of fields) {
      const [nama, , kode] = def.split('|');
      const m = /^([a-z])(!?)(?::(.*))?$/.exec(kode || '');
      if (m && m[1] === 's' && m[3]) {
        map[nama] = m[3].split(';');
      }
    }
  }
  return map;
})();

function normalizeKopStatus(s: string | null | undefined): string | null {
  const cleaned = String(s || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (/^aktif$/i.test(cleaned)) return 'AKTIF';
  if (/^tidak aktif$/i.test(cleaned)) return 'TIDAK AKTIF';
  return s || null;
}

function formatColLabel(k: string): string {
  return k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

function hasValue(v: unknown): boolean {
  return v !== null && v !== undefined && !(typeof v === 'string' && v.trim() === '');
}

export function KoperasiView({
  mode,
  role,
  onNavigate,
  externalSelectedKopId,
  onExternalSelectKopId,
}: {
  mode: 'input' | 'data' | 'detail' | 'riwayat';
  role: UserRole;
  onNavigate: (view: ViewId) => void;
  externalSelectedKopId?: string;
  onExternalSelectKopId?: (id: string) => void;
}) {
  const { showToast } = useToast();
  const { confirmAction, typedConfirm } = useDialog();
  const isPetugas = role === 'petugas';

  // Shared cross-view selected koperasi ID when jumping from Data -> Detail
  const [preselectedKopId, setPreselectedKopId] = useState(externalSelectedKopId || '');

  // =========================================================================
  // 1. DATA KOPERASI STATE
  // =========================================================================
  const [kopRows, setKopRows] = useState<MasterKoperasiRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [incompleteWarning, setIncompleteWarning] = useState('');
  const [editKopRow, setEditKopRow] = useState<MasterKoperasiRow | null>(null);
  const [editKopForm, setEditKopForm] = useState({
    nama_koperasi: '',
    status: '',
    tanggal_status: '',
  });
  const [editKopWilayah, setEditKopWilayah] = useState<WilayahState>({
    provinsi: 'Jawa Barat',
    kabupaten_kota: 'Sukabumi',
    kecamatan: '',
    desa_kelurahan: '',
  });
  const [savingEditKop, setSavingEditKop] = useState(false);

  const loadDataKoperasi = useCallback(async () => {
    setLoadingData(true);
    setIncompleteWarning('');
    try {
      const { data: masterData, error } = await tpSemua<MasterKoperasiRow>(() =>
        supabaseClient
          .from('master_koperasi')
          .select('id_koperasi,nama_koperasi,kecamatan,desa_kelurahan,status,tanggal_status')
      );
      if (error) throw error;

      const sorted = (masterData || [])
        .map((r) => ({ ...r, status: normalizeKopStatus(r.status) }))
        .sort((a, b) =>
          String(a.nama_koperasi || '').localeCompare(String(b.nama_koperasi || ''), 'id')
        );

      const catTables = KOPERASI_DETAIL_TABS.map(([t]) => t);
      const catResults = await Promise.all(
        catTables.map(async (tabel) => {
          try {
            const { data: rows, error: tErr } = await tpSemua<{ id_koperasi: string }>(() =>
              supabaseClient.from(tabel).select('id_koperasi')
            );
            if (tErr) throw tErr;
            const ids = new Set((rows || []).map((x) => x.id_koperasi).filter(Boolean));
            return { tabel, ids, failed: false };
          } catch {
            return { tabel, ids: new Set<string>(), failed: true };
          }
        })
      );

      const failedTabs = catResults.filter((c) => c.failed).map((c) => c.tabel);
      if (failedTabs.length > 0) {
        setIncompleteWarning(
          'Sebagian kategori detail tidak dapat dibaca sehingga persentase kelengkapan mungkin belum lengkap.'
        );
      }

      const enriched = sorted.map((k) => {
        let filled = 0;
        for (const c of catResults) {
          if (!c.failed && c.ids.has(k.id_koperasi)) filled++;
        }
        return { ...k, jumlah_kategori_terisi: filled };
      });

      setKopRows(enriched);
    } catch (err) {
      showToast('error', 'Gagal Memuat Data Koperasi', safeErrorMessage(err));
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  // =========================================================================
  // 2. INPUT KOPERASI LENGKAP (13 TABEL) STATE
  // =========================================================================
  const [klValues, setKlValues] = useState<Record<string, string | boolean>>({});
  const [klWilayah, setKlWilayah] = useState<WilayahState>({
    provinsi: '',
    kabupaten_kota: '',
    kecamatan: '',
    desa_kelurahan: '',
  });
  const [openSecIdx, setOpenSecIdx] = useState<number[]>([0]);
  const [savingInputKop, setSavingInputKop] = useState(false);

  useEffect(() => {
    if (mode !== 'input') return;
    fetchDefaultWilayah().then((d) => {
      setKlWilayah((prev) =>
        prev.provinsi ? prev : { provinsi: d.prov, kabupaten_kota: d.kab, kecamatan: '', desa_kelurahan: '' }
      );
    });
  }, [mode]);

  const toggleSection = (idx: number) => {
    setOpenSecIdx((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const generateNextKopId = async (): Promise<string> => {
    const { data, error } = await tpSemua<{ id_koperasi: string }>(() =>
      supabaseClient.from('master_koperasi').select('id_koperasi')
    );
    if (error) throw error;
    const ids = (data || []).map((d) => String(d.id_koperasi));
    const matches = ids.map((id) => /^(\D*)(\d+)$/.exec(id)).filter(Boolean) as RegExpExecArray[];
    const counts: Record<string, number> = {};
    matches.forEach((m) => {
      counts[m[1]] = (counts[m[1]] || 0) + 1;
    });
    const topPrefix = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'KOP-';
    let maxNum = 0;
    let width = 0;
    matches
      .filter((m) => m[1] === topPrefix)
      .forEach((m) => {
        maxNum = Math.max(maxNum, Number(m[2]));
        width = Math.max(width, m[2].length);
      });
    return topPrefix + String(maxNum + 1).padStart(width || 4, '0');
  };

  const buildKoperasiPayload = (id: string) => {
    const getRaw = (n: string) => {
      if (n === 'provinsi') return klWilayah.provinsi;
      if (n === 'kabupaten_kota') return klWilayah.kabupaten_kota;
      if (n === 'kecamatan') return klWilayah.kecamatan;
      if (n === 'desa_kelurahan') return klWilayah.desa_kelurahan;
      return klValues[n];
    };
    const v = (n: string): string | null => {
      const raw = getRaw(n);
      if (typeof raw === 'boolean') return raw ? 'true' : null;
      const s = String(raw ?? '').trim();
      return s || null;
    };
    const num = (n: string): number | null => {
      const s = v(n);
      if (s === null) return null;
      const x = Number(s);
      return Number.isFinite(x) ? x : null;
    };
    const clean = (o: Record<string, unknown>) =>
      Object.fromEntries(
        Object.entries(o).filter(
          ([, x]) => x !== null && x !== undefined && x !== '' && !Number.isNaN(x)
        )
      );
    const hasAny = (o: Record<string, unknown>) => Object.keys(clean(o)).length > 0;
    const R = (o: Record<string, unknown>) => ({ id_koperasi: id, ...clean(o) });
    const joinDot = (...parts: Array<string | null | false | undefined>) =>
      parts.filter(Boolean).join(' · ') || null;

    const today = new Date().toISOString().slice(0, 10);
    const tglData = v('tanggal_pendataan') || today;
    const thnData = Number(tglData.slice(0, 4));
    const sk = v('status_kelembagaan');

    const P: Record<string, unknown[]> = {};
    P.master_koperasi = [
      clean({
        id_koperasi: id,
        nama_koperasi: v('nama_koperasi'),
        kecamatan: v('kecamatan'),
        desa_kelurahan: v('desa_kelurahan'),
        status:
          sk === 'Aktif'
            ? 'AKTIF'
            : /^(Tidak aktif|Belum aktif|Ditutup)/.test(sk || '')
              ? 'TIDAK AKTIF'
              : null,
        tanggal_status: today,
        update_terakhir: today,
      }),
    ];

    P.koperasi_profil = [
      R({
        jenis_koperasi: v('jenis_koperasi'),
        bentuk_koperasi: v('bentuk_koperasi'),
        tahun_berdiri: num('tahun_berdiri'),
        tanggal_berdiri: v('tanggal_pendirian'),
        keterangan: v('profil_singkat'),
        nama_singkat: v('nama_singkat'),
        nomor_identitas_koperasi: v('nomor_identitas_koperasi'),
        provinsi: v('provinsi'),
        kabupaten_kota: v('kabupaten_kota'),
        kode_pos: v('kode_pos'),
        latitude: num('latitude'),
        longitude: num('longitude'),
        sektor_usaha: v('bidang_usaha_utama'),
        cakupan_usaha: v('wilayah_pemasaran'),
        deskripsi_kegiatan: v('deskripsi_usaha'),
        jenis_kegiatan_usaha: v('jenis_kegiatan_usaha'),
        komoditas_unggulan: v('komoditas_unggulan'),
        jumlah_unit_usaha: num('jumlah_unit_usaha'),
        jumlah_pengurus: num('jumlah_pengurus'),
        jumlah_pengawas: num('jumlah_pengawas'),
        status_operasional: v('status_operasional'),
      }),
    ];

    P.koperasi_pengurus_pengawas = (
      [
        ['Pengurus', 'Ketua', 'nama_ketua', 'hp_ketua'],
        ['Pengurus', 'Sekretaris', 'nama_sekretaris', 'hp_sekretaris'],
        ['Pengurus', 'Bendahara', 'nama_bendahara', 'hp_bendahara'],
        ['Pengawas', 'Ketua Pengawas', 'nama_ketua_pengawas', null],
      ] as const
    )
      .filter((r) => v(r[2]))
      .map(([jenis, jabatan, nama, hp]) =>
        R({
          jenis_personalia: jenis,
          jabatan,
          nama_lengkap: v(nama),
          nomor_telepon: hp ? v(hp) : null,
          status_jabatan: 'Aktif',
          nomor_sk: jenis === 'Pengurus' ? v('nomor_sk_pengurus') : null,
          tanggal_sk: jenis === 'Pengurus' ? v('tanggal_sk_pengurus') : null,
          keterangan: joinDot(
            v('periode_pengurus') && `Periode ${v('periode_pengurus')}`,
            v('catatan_pengurus')
          ),
        })
      );

    const ang = {
      jumlah_anggota: num('jumlah_anggota'),
      anggota_aktif: num('anggota_aktif'),
      anggota_tidak_aktif: num('anggota_tidak_aktif'),
      anggota_laki_laki: num('anggota_laki_laki'),
      anggota_perempuan: num('anggota_perempuan'),
      keterangan: v('catatan_anggota'),
    };
    P.koperasi_keanggotaan = hasAny(ang)
      ? [
          R({
            tanggal_pendataan: tglData,
            tahun: num('tahun_data_anggota') || thnData,
            calon_anggota: 0,
            jumlah_anggota: 0,
            anggota_aktif: 0,
            anggota_tidak_aktif: 0,
            anggota_laki_laki: 0,
            anggota_perempuan: 0,
            ...clean(ang),
            sumber_data: 'Input TARAPTI',
          }),
        ]
      : [];

    P.koperasi_legalitas = (
      [
        ['Badan Hukum', 'nomor_badan_hukum', 'tanggal_badan_hukum'],
        ['Nomor Induk Koperasi', 'nomor_induk_koperasi', null],
        ['NIB', 'nib_koperasi', null],
        ['NPWP', 'npwp_koperasi', null],
        ['Akta Pendirian', 'nomor_akta_pendirian', null],
        ['Akta Perubahan', 'nomor_akta_perubahan', null],
      ] as const
    )
      .filter((r) => v(r[1]))
      .map(([jenis, nomor, tgl]) =>
        R({
          jenis_legalitas: jenis,
          nomor_dokumen: v(nomor),
          tanggal_terbit: tgl ? v(tgl) : null,
          instansi_penerbit: jenis === 'Akta Pendirian' ? v('nama_notaris') : null,
          status_legalitas:
            jenis === 'NIB' ? v('status_nib') || v('status_legalitas') : v('status_legalitas'),
          keterangan: v('catatan_legalitas'),
        })
      );

    P.koperasi_unit_usaha = v('produk_jasa_utama')
      ? [
          R({
            nama_unit_usaha: 'Usaha utama',
            bidang_usaha: v('bidang_usaha_utama'),
            produk_atau_jasa: v('produk_jasa_utama'),
            jenis_unit_usaha: v('jenis_kegiatan_usaha'),
            deskripsi_usaha: v('deskripsi_usaha'),
          }),
        ]
      : [];

    const uang = {
      simpanan_pokok: num('simpanan_pokok'),
      simpanan_wajib: num('simpanan_wajib'),
      simpanan_sukarela: num('simpanan_sukarela'),
      modal_sendiri: num('modal_sendiri'),
      modal_luar: num('modal_luar'),
      total_aset: num('total_aset'),
      omzet: num('omzet_tahunan'),
      volume_usaha: num('volume_usaha'),
      shu: num('shu_terakhir'),
    };
    const adaKeuangan =
      hasAny(uang) || Boolean(v('tahun_laporan_keuangan')) || Boolean(v('status_laporan_keuangan'));
    P.koperasi_permodalan_keuangan = adaKeuangan
      ? [
          R({
            tahun: num('tahun_laporan_keuangan') || thnData,
            jenis_periode: 'Tahunan',
            tanggal_pencatatan: tglData,
            ...uang,
            keterangan:
              v('status_laporan_keuangan') &&
              `Status laporan keuangan: ${v('status_laporan_keuangan')}`,
            sumber_data: 'Input TARAPTI',
          }),
        ]
      : [];

    const tr = v('tanggal_rat_terakhir');
    P.koperasi_rapat_anggota = tr
      ? [
          R({
            jenis_rapat: 'Rapat Anggota Tahunan',
            tahun_buku: num('tahun_rat_terakhir') || Number(tr.slice(0, 4)),
            tanggal_rapat: tr,
            status_pelaksanaan: v('status_rat_tahun_berjalan'),
            sumber_data: 'Input TARAPTI',
            keterangan: joinDot(
              v('catatan_rat'),
              v('jumlah_rapat_anggota') && `Jumlah rapat anggota: ${v('jumlah_rapat_anggota')}`,
              v('tahun_data_rat') && `Tahun data RAT: ${v('tahun_data_rat')}`
            ),
          }),
        ]
      : [];

    const ad = v('status_ad_art');
    P.koperasi_kelembagaan_operasional = [
      R({
        tanggal_pendataan: tglData,
        tahun_pendataan: thnData,
        status_kelembagaan: sk,
        status_kantor: v('status_kantor'),
        alamat_kantor: v('alamat_kantor'),
        sarana_prasarana: v('kondisi_tempat_usaha'),
        keterangan_kelembagaan: joinDot(
          v('catatan_operasional'),
          v('status_nib') && `Status NIB: ${v('status_nib')}`,
          v('status_ad_art') && `Status AD/ART: ${v('status_ad_art')}`,
          v('status_legalitas') && `Status legalitas: ${v('status_legalitas')}`
        ),
        jumlah_karyawan: num('jumlah_karyawan'),
        jam_operasional: v('jam_operasional'),
        memiliki_ad_art: ad ? ad === 'Tersedia dan berlaku' : null,
        tanggal_verifikasi: v('tanggal_verifikasi'),
        petugas_pendata: v('petugas_pendata'),
        sumber_data: 'Input TARAPTI',
      }),
    ];

    const bina = {
      nama_pendamping: v('petugas_pembina'),
      jenis_pembinaan: v('fokus_pembinaan'),
      kebutuhan_koperasi: v('kebutuhan_pembinaan'),
      permasalahan: v('permasalahan_koperasi'),
      rekomendasi: v('rekomendasi_pembinaan'),
      hasil_pembinaan: v('kondisi_perkembangan'),
      keterangan:
        v('status_binaan_koperasi') && `Status binaan: ${v('status_binaan_koperasi')}`,
    };
    const tb = v('tanggal_mulai_pembinaan') || tglData;
    P.koperasi_pembinaan = hasAny({ ...bina, t: v('tanggal_mulai_pembinaan') })
      ? [
          R({
            tanggal_pembinaan: tb,
            tahun_pembinaan: Number(tb.slice(0, 4)),
            ...bina,
            jenis_pembinaan: bina.jenis_pembinaan || 'Pembinaan awal',
            sumber_data: 'Input TARAPTI',
          }),
        ]
      : [];

    P.koperasi_kontak_digital = [
      hasAny({
        a: v('telepon_koperasi'),
        b: v('whatsapp_koperasi'),
        c: v('email_koperasi'),
        d: v('website_koperasi'),
      })
        ? R({
            jenis_kontak: 'Kontak Utama',
            nomor_telepon: v('telepon_koperasi'),
            nomor_whatsapp: v('whatsapp_koperasi'),
            email: v('email_koperasi'),
            website_resmi: v('website_koperasi'),
          })
        : null,
      v('media_sosial_koperasi')
        ? R({
            jenis_kontak: 'Media Sosial',
            jenis_platform: 'Media Sosial',
            url_akun: v('media_sosial_koperasi'),
          })
        : null,
      v('nama_kontak_operasional') || v('hp_kontak_operasional')
        ? R({
            jenis_kontak: 'Kontak Operasional',
            nama_kontak: v('nama_kontak_operasional'),
            nomor_telepon: v('hp_kontak_operasional'),
          })
        : null,
    ].filter(Boolean) as Record<string, unknown>[];

    P.koperasi_dokumen = KOPERASI_DOK.filter(([k]) => Boolean(getRaw(`dok_${k}`))).map(
      ([, lbl], i) =>
        R({
          kategori_dokumen: 'Checklist Ketersediaan',
          jenis_dokumen: lbl,
          nama_dokumen: lbl,
          status_dokumen: 'Ada',
          tanggal_dokumen: null,
          keterangan: i === 0 ? v('catatan_dokumen') : null,
        })
    );

    P.koperasi_status_verifikasi = [
      R({
        tanggal_pendataan: tglData,
        tahun_pendataan: thnData,
        hasil_verifikasi: v('status_data_koperasi') || 'Data awal',
        status_kelembagaan: sk,
        nama_petugas: v('petugas_pendata'),
        catatan_petugas: v('catatan_internal'),
        sumber_data: 'Input TARAPTI',
      }),
    ];

    return P;
  };

  const handleSubmitInputKop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!String(klValues.nama_koperasi || '').trim()) {
      showToast('error', 'Data Wajib', 'Nama resmi koperasi wajib diisi.');
      return;
    }
    if (!String(klValues.jenis_koperasi || '').trim() || !String(klValues.status_kelembagaan || '').trim()) {
      showToast('error', 'Data Wajib', 'Jenis koperasi dan status kelembagaan wajib dipilih.');
      return;
    }

    setSavingInputKop(true);
    const saveOnce = async (retried: boolean): Promise<string> => {
      const id = await generateNextKopId();
      const { data, error } = await supabaseClient.rpc('simpan_koperasi_lengkap', {
        p: buildKoperasiPayload(id),
      });
      if (error && error.code === '23505' && !retried) return saveOnce(true);
      if (error) throw error;
      return String(data || id);
    };

    try {
      const savedId = await saveOnce(false);
      setKlValues({});
      const defWil = await fetchDefaultWilayah();
      setKlWilayah({
        provinsi: defWil.prov,
        kabupaten_kota: defWil.kab,
        kecamatan: '',
        desa_kelurahan: '',
      });
      setPreselectedKopId(savedId);
      onExternalSelectKopId?.(savedId);
      showToast(
        'success',
        'Koperasi Tersimpan',
        `Koperasi tersimpan dengan ID ${savedId}. Anda dapat melengkapinya di Detail Koperasi.`
      );
      loadDataKoperasi();
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Koperasi', safeErrorMessage(err));
    } finally {
      setSavingInputKop(false);
    }
  };

  // =========================================================================
  // 3. DETAIL KOPERASI STATE (skema_koperasi)
  // =========================================================================
  const [skema, setSkema] = useState<SkemaCol[] | null>(null);
  const [kopChoices, setKopChoices] = useState<
    Array<{ id_koperasi: string; nama_koperasi: string | null }>
  >([]);
  const [selectedKopId, setSelectedKopId] = useState('');
  const [activeDetailTab, setActiveDetailTab] = useState<string>(KOPERASI_DETAIL_TABS[0][0]);
  const [detailRows, setDetailRows] = useState<Record<string, unknown>[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [completeness, setCompleteness] = useState<TabCompleteness[]>([]);
  const [editPk, setEditPk] = useState<string | number | null>(null);
  const [dkValues, setDkValues] = useState<Record<string, string>>({});
  const [savingDk, setSavingDk] = useState(false);

  const isOtomatisCol = useCallback(
    (c: SkemaCol) =>
      c.otomatis || c.kolom === 'id_koperasi' || c.tipe.startsWith('timestamp'),
    []
  );

  const getRequiredCols = useCallback(
    (namaTabel: string) => {
      if (!skema) return [];
      const bisnis = (KOPERASI_WAJIB_BISNIS[namaTabel] || []).filter((col) =>
        skema.some((s) => s.tabel === namaTabel && s.kolom === col)
      );
      const dbReq = skema
        .filter((s) => s.tabel === namaTabel && s.wajib && !isOtomatisCol(s))
        .map((s) => s.kolom);
      return Array.from(new Set([...bisnis, ...dbReq]));
    },
    [skema, isOtomatisCol]
  );

  const getMissingRequiredCols = useCallback(
    (namaTabel: string, record: Record<string, unknown>) => {
      const missing = getRequiredCols(namaTabel).filter((col) => !hasValue(record[col]));
      if (namaTabel === 'koperasi_kontak_digital') {
        const hasChannel = [
          'nomor_telepon',
          'nomor_whatsapp',
          'email',
          'website_resmi',
          'url_akun',
        ].some((k) => hasValue(record[k]));
        if (!hasChannel) {
          missing.push('nomor_telepon/nomor_whatsapp/email/website_resmi/url_akun (minimal satu)');
        }
      }
      return missing;
    },
    [getRequiredCols]
  );

  const initDetailSchemaAndList = useCallback(async () => {
    try {
      if (!skema) {
        const { data: sData, error: sErr } = await supabaseClient.rpc('skema_koperasi');
        if (sErr) throw sErr;
        setSkema((sData as SkemaCol[]) || []);
      }
      const { data: kList, error: kErr } = await tpSemua<{
        id_koperasi: string;
        nama_koperasi: string | null;
      }>(() =>
        supabaseClient
          .from('master_koperasi')
          .select('id_koperasi,nama_koperasi')
          .order('nama_koperasi')
      );
      if (kErr) throw kErr;
      setKopChoices(kList || []);
    } catch (err) {
      showToast('error', 'Gagal Memuat Skema Koperasi', safeErrorMessage(err));
    }
  }, [skema, showToast]);

  const fetchTabRecords = useCallback(
    async (namaTabel: string, idKoperasi: string) => {
      if (!skema) return [];
      const pkCol = skema.find((s) => s.tabel === namaTabel && s.pk)?.kolom;
      if (!pkCol) throw new Error(`Primary key tabel ${namaTabel} tidak ditemukan pada skema.`);
      const { data, error } = await tpSemua<Record<string, unknown>>(
        () =>
          supabaseClient
            .from(namaTabel)
            .select('*')
            .eq('id_koperasi', idKoperasi)
            .order(pkCol, { ascending: true }),
        500
      );
      if (error) throw error;
      return data || [];
    },
    [skema]
  );

  const loadCompletenessAndRows = useCallback(
    async (idKoperasi: string, namaTabel: string) => {
      if (!idKoperasi || !skema) {
        setCompleteness([]);
        setDetailRows([]);
        return;
      }
      setLoadingDetail(true);
      try {
        const compList = await Promise.all(
          KOPERASI_DETAIL_TABS.map(async ([tName, label]) => {
            try {
              const rows = await fetchTabRecords(tName, idKoperasi);
              if (rows.length === 0) {
                return {
                  namaTabel: tName,
                  namaKategori: label,
                  status: 'belum_diisi' as const,
                  kolomKosong: [],
                  jumlahRecordKurang: 0,
                };
              }
              const missingPerRow = rows
                .map((r) => getMissingRequiredCols(tName, r))
                .filter((arr) => arr.length > 0);
              const uniqueMissing = Array.from(new Set(missingPerRow.flat()));
              return {
                namaTabel: tName,
                namaKategori: label,
                status:
                  missingPerRow.length > 0
                    ? ('belum_lengkap' as const)
                    : ('lengkap' as const),
                kolomKosong: uniqueMissing,
                jumlahRecordKurang: missingPerRow.length,
              };
            } catch {
              return {
                namaTabel: tName,
                namaKategori: label,
                status: 'gagal' as const,
                kolomKosong: [],
                jumlahRecordKurang: 0,
              };
            }
          })
        );
        setCompleteness(compList);

        const rows = await fetchTabRecords(namaTabel, idKoperasi);
        const pkCol = skema.find((s) => s.tabel === namaTabel && s.pk)?.kolom;
        if (pkCol) {
          rows.sort((a, b) => Number(b[pkCol] ?? 0) - Number(a[pkCol] ?? 0));
        }
        setDetailRows(rows);
      } catch (err) {
        showToast('error', 'Gagal Memuat Detail Koperasi', safeErrorMessage(err));
      } finally {
        setLoadingDetail(false);
      }
    },
    [skema, fetchTabRecords, getMissingRequiredCols, showToast]
  );

  // =========================================================================
  // 4. RIWAYAT KOPERASI STATE
  // =========================================================================
  const [riwayatRows, setRiwayatRows] = useState<RiwayatKoperasiRow[]>([]);
  const [loadingRiwayat, setLoadingRiwayat] = useState(false);

  const loadRiwayatKoperasi = useCallback(async () => {
    setLoadingRiwayat(true);
    try {
      const { data, error } = await tpSemua<RiwayatKoperasiRow>(() =>
        supabaseClient
          .from('riwayat_koperasi')
          .select('no,tanggal_status,nama_koperasi,kecamatan,desa_kelurahan,status,keterangan')
      );
      if (error) throw error;
      const sorted = (data || []).sort((a, b) => (Number(b.no) || 0) - (Number(a.no) || 0));
      setRiwayatRows(sorted);
    } catch (err) {
      showToast('error', 'Gagal Memuat Riwayat Koperasi', safeErrorMessage(err));
    } finally {
      setLoadingRiwayat(false);
    }
  }, [showToast]);

  // Mode lifecycle effects
  useEffect(() => {
    if (mode === 'data') loadDataKoperasi();
    if (mode === 'riwayat') loadRiwayatKoperasi();
    if (mode === 'detail') initDetailSchemaAndList();
  }, [mode, loadDataKoperasi, loadRiwayatKoperasi, initDetailSchemaAndList]);

  useEffect(() => {
    const activePreselect = externalSelectedKopId || preselectedKopId;
    if (mode === 'detail' && activePreselect && kopChoices.length > 0 && skema) {
      if (selectedKopId !== activePreselect) {
        setSelectedKopId(activePreselect);
        setEditPk(null);
        setDkValues({});
        loadCompletenessAndRows(activePreselect, activeDetailTab);
      }
      setPreselectedKopId('');
      onExternalSelectKopId?.('');
    }
  }, [
    mode,
    externalSelectedKopId,
    preselectedKopId,
    kopChoices.length,
    skema,
    selectedKopId,
    activeDetailTab,
    loadCompletenessAndRows,
    onExternalSelectKopId,
  ]);

  // Data Koperasi handlers
  const handleSaveEditKop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editKopRow) return;
    if (!editKopForm.nama_koperasi.trim()) {
      showToast('error', 'Nama Wajib', 'Nama koperasi wajib diisi.');
      return;
    }
    setSavingEditKop(true);
    try {
      const { data, error } = await supabaseClient
        .from('master_koperasi')
        .update({
          nama_koperasi: editKopForm.nama_koperasi.trim(),
          kecamatan: editKopWilayah.kecamatan.trim() || null,
          desa_kelurahan: editKopWilayah.desa_kelurahan.trim() || null,
          status: editKopForm.status || null,
          tanggal_status: editKopForm.tanggal_status.trim() || null,
          update_terakhir: new Date().toISOString().slice(0, 10),
        })
        .eq('id_koperasi', editKopRow.id_koperasi)
        .select('id_koperasi');
      if (error || !data || data.length === 0) {
        throw error || new Error('Tidak ada baris yang diubah.');
      }
      setEditKopRow(null);
      showToast('success', 'Koperasi Diperbarui', editKopForm.nama_koperasi.trim());
      await loadDataKoperasi();
    } catch (err) {
      showToast('error', 'Gagal Memperbarui Koperasi', safeErrorMessage(err));
    } finally {
      setSavingEditKop(false);
    }
  };

  const handleDeleteKop = async (row: MasterKoperasiRow) => {
    const ok = await typedConfirm({
      title: 'Hapus Koperasi Permanen',
      message: `Menghapus koperasi "${row.nama_koperasi || row.id_koperasi}" juga menghapus SEMUA data detailnya (profil, pengurus, keuangan, dokumen, dll.). Tindakan ini tidak dapat dibatalkan.`,
      expectedValue: row.id_koperasi,
      confirmLabel: 'Hapus Permanen',
    });
    if (!ok) return;

    try {
      const { error } = await supabaseClient.rpc('hapus_koperasi', {
        p_id: row.id_koperasi,
      });
      if (error) throw error;
      showToast('success', 'Koperasi Dihapus', `${row.nama_koperasi || row.id_koperasi} dihapus.`);
      await loadDataKoperasi();
    } catch (err) {
      showToast('error', 'Gagal Menghapus Koperasi', safeErrorMessage(err));
    }
  };

  // Detail Koperasi dynamic form & submit
  const activeCols = useMemo(() => {
    if (!skema) return [];
    return skema.filter((s) => s.tabel === activeDetailTab && !isOtomatisCol(s));
  }, [skema, activeDetailTab, isOtomatisCol]);

  const activePkCol = useMemo(() => {
    if (!skema) return '';
    return skema.find((s) => s.tabel === activeDetailTab && s.pk)?.kolom || '';
  }, [skema, activeDetailTab]);

  const hasWilayahFieldsInActiveTab = useMemo(
    () =>
      activeCols.some((c) =>
        ['provinsi', 'kabupaten_kota', 'kecamatan', 'desa_kelurahan'].includes(c.kolom)
      ),
    [activeCols]
  );

  const handleSaveDetailForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKopId || !skema) {
      showToast('error', 'Pilih Koperasi', 'Cari dan pilih koperasi terlebih dahulu.');
      return;
    }

    if (activeDetailTab === 'koperasi_kontak_digital') {
      const hasChannel = [
        'nomor_telepon',
        'nomor_whatsapp',
        'email',
        'website_resmi',
        'url_akun',
      ].some((k) => String(dkValues[k] || '').trim() !== '');
      if (!hasChannel) {
        showToast(
          'error',
          'Kanal Kontak Wajib',
          'Isi minimal salah satu: nomor telepon, WhatsApp, email, website resmi, atau URL akun.'
        );
        return;
      }
    }

    if (editPk === null && activeDetailTab === 'koperasi_profil') {
      const { data: existing, error: exErr } = await supabaseClient
        .from('koperasi_profil')
        .select('id_koperasi')
        .eq('id_koperasi', selectedKopId)
        .maybeSingle();
      if (exErr) {
        showToast('error', 'Gagal Memeriksa Profil', safeErrorMessage(exErr));
        return;
      }
      if (existing) {
        showToast(
          'error',
          'Profil Sudah Ada',
          'Satu koperasi hanya memiliki satu record Profil. Klik Edit pada data di bawah untuk memperbaruinya.'
        );
        return;
      }
    }

    const payload: Record<string, unknown> = { id_koperasi: selectedKopId };
    activeCols.forEach((col) => {
      const raw = String(dkValues[col.kolom] ?? '').trim();
      payload[col.kolom] =
        raw === ''
          ? null
          : col.tipe === 'boolean'
            ? raw === 'true'
            : NUMERIC_TYPES.includes(col.tipe)
              ? Number(raw)
              : raw;
    });

    setSavingDk(true);
    try {
      if (editPk !== null) {
        if (!activePkCol) throw new Error('Kolom kunci record tidak ditemukan.');
        const { error } = await supabaseClient
          .from(activeDetailTab)
          .update(payload)
          .eq(activePkCol, editPk);
        if (error) throw error;
        showToast('success', 'Data Diperbarui', 'Perubahan detail koperasi tersimpan.');
      } else {
        const { error } = await supabaseClient.from(activeDetailTab).insert(payload);
        if (error) throw error;
        showToast('success', 'Data Ditambahkan', 'Record baru tersimpan ke database.');
      }

      setEditPk(null);
      setDkValues({});
      await loadCompletenessAndRows(selectedKopId, activeDetailTab);
    } catch (err) {
      showToast('error', 'Gagal Menyimpan Detail', safeErrorMessage(err));
    } finally {
      setSavingDk(false);
    }
  };

  const handleDeleteDetailRow = async (row: Record<string, unknown>) => {
    if (!activePkCol || row[activePkCol] == null) return;
    const ok = await confirmAction({
      title: 'Hapus Record Detail?',
      message: `Hapus data ini secara permanen dari ${activeDetailTab}?`,
      confirmLabel: 'Hapus',
      danger: true,
    });
    if (!ok) return;

    try {
      const { error } = await supabaseClient
        .from(activeDetailTab)
        .delete()
        .eq(activePkCol, row[activePkCol]);
      if (error) throw error;
      if (editPk === row[activePkCol]) {
        setEditPk(null);
        setDkValues({});
      }
      showToast('success', 'Record Dihapus', 'Data detail berhasil dihapus.');
      await loadCompletenessAndRows(selectedKopId, activeDetailTab);
    } catch (err) {
      showToast('error', 'Gagal Menghapus Record', safeErrorMessage(err));
    }
  };

  // Columns for Data Koperasi
  const dataKopColumns: ColumnDef<MasterKoperasiRow>[] = useMemo(
    () => [
      {
        key: 'id',
        header: 'ID',
        searchableText: (r) => r.id_koperasi,
        render: (r) => (
          <span className="font-mono text-xs font-bold text-[#0F4C81]">{r.id_koperasi}</span>
        ),
      },
      {
        key: 'nama',
        header: 'Nama Koperasi',
        searchableText: (r) =>
          `${r.nama_koperasi || ''} ${r.kecamatan || ''} ${r.desa_kelurahan || ''}`,
        render: (r) => (
          <div>
            <p className="font-bold text-slate-900">{r.nama_koperasi || '-'}</p>
            <p className="text-xs text-slate-500">
              {[r.kecamatan, r.desa_kelurahan].filter(Boolean).join(' · ') || '-'}
            </p>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        filterLabel: 'Status',
        filterValue: (r) => r.status || 'Lainnya',
        render: (r) => <StatusBadge status={r.status || '-'} />,
      },
      {
        key: 'tgl',
        header: 'Tgl Status',
        render: (r) => (
          <span className="text-xs text-slate-600">{r.tanggal_status || '-'}</span>
        ),
      },
      {
        key: 'kelengkapan',
        header: 'Kelengkapan (12 Kat.)',
        render: (r) => {
          const jml = r.jumlah_kategori_terisi || 0;
          const pct = Math.round((jml / 12) * 100);
          return (
            <div className="min-w-[130px] space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{pct}%</span>
                <span className="text-[11px] font-normal text-slate-500">{jml}/12</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    jml === 12
                      ? 'bg-emerald-500'
                      : jml > 0
                        ? 'bg-amber-500'
                        : 'bg-slate-300'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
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
              onClick={() => {
                setPreselectedKopId(r.id_koperasi);
                onExternalSelectKopId?.(r.id_koperasi);
                onNavigate('detail-koperasi');
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition"
            >
              <Eye className="h-3.5 w-3.5" />
              Detail
            </button>
            {!isPetugas && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditKopRow(r);
                    setEditKopForm({
                      nama_koperasi: r.nama_koperasi || '',
                      status: r.status || '',
                      tanggal_status: r.tanggal_status || '',
                    });
                    setEditKopWilayah({
                      provinsi: 'Jawa Barat',
                      kabupaten_kota: 'Sukabumi',
                      kecamatan: r.kecamatan || '',
                      desa_kelurahan: r.desa_kelurahan || '',
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteKop(r)}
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
    [isPetugas, onNavigate]
  );

  // Columns for Riwayat Koperasi
  const riwayatColumns: ColumnDef<RiwayatKoperasiRow>[] = useMemo(
    () => [
      {
        key: 'tgl',
        header: 'Tanggal Status',
        render: (r) => (
          <span className="text-xs font-semibold text-slate-700">{r.tanggal_status || '-'}</span>
        ),
      },
      {
        key: 'nama',
        header: 'Nama Koperasi',
        searchableText: (r) =>
          `${r.nama_koperasi || ''} ${r.kecamatan || ''} ${r.desa_kelurahan || ''}`,
        render: (r) => <span className="font-bold text-slate-900">{r.nama_koperasi || '-'}</span>,
      },
      {
        key: 'kec',
        header: 'Kecamatan',
        filterLabel: 'Kecamatan',
        filterValue: (r) => r.kecamatan || '-',
        render: (r) => <span className="text-xs text-slate-700">{r.kecamatan || '-'}</span>,
      },
      {
        key: 'desa',
        header: 'Desa/Kelurahan',
        render: (r) => <span className="text-xs text-slate-600">{r.desa_kelurahan || '-'}</span>,
      },
      {
        key: 'status',
        header: 'Status',
        filterLabel: 'Status',
        filterValue: (r) => r.status || '-',
        render: (r) => <StatusBadge status={r.status || '-'} />,
      },
      {
        key: 'ket',
        header: 'Keterangan',
        searchableText: (r) => r.keterangan || '',
        render: (r) => <span className="text-xs text-slate-600">{r.keterangan || '-'}</span>,
      },
    ],
    []
  );

  // =========================================================================
  // RENDER PER MODE
  // =========================================================================
  if (mode === 'input') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Input Koperasi Lengkap (13 Bagian)"
          description="Formulir terpadu untuk mendaftarkan koperasi baru beserta profil, pengurus, anggota, keuangan, legalitas, dan dokumennya sekaligus."
          icon={<FilePlus2 className="h-5 w-5" />}
        />

        <form onSubmit={handleSubmitInputKop} className="space-y-4">
          {KOPERASI_SEC.map(([judul, fields], idx) => {
            const isOpen = openSecIdx.includes(idx);
            return (
              <div
                key={judul}
                className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleSection(idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left font-bold text-slate-900 hover:bg-slate-50 transition"
                >
                  <span className="text-sm">{judul}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 p-5 space-y-4">
                    {idx === 1 && (
                      <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-4">
                        <WilayahSelector value={klWilayah} onChange={setKlWilayah} />
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {fields
                        .filter((def) => {
                          if (idx !== 1) return true;
                          const name = def.split('|')[0];
                          return ![
                            'provinsi',
                            'kabupaten_kota',
                            'kecamatan',
                            'desa_kelurahan',
                          ].includes(name);
                        })
                        .map((def) => {
                          const [nama, labelText, kode] = def.split('|');
                          const m = /^([a-z])(!?)(?::(.*))?$/.exec(kode || '');
                          const tipe = m?.[1] || 't';
                          const wajib = m?.[2] === '!';
                          const options = m?.[3] ? m[3].split(';') : [];

                          if (tipe === 'c') {
                            return (
                              <label
                                key={nama}
                                className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(klValues[nama])}
                                  onChange={(e) =>
                                    setKlValues((p) => ({ ...p, [nama]: e.target.checked }))
                                  }
                                  className="h-4 w-4 rounded border-slate-300 text-[#0F4C81]"
                                />
                                <span>{labelText}</span>
                              </label>
                            );
                          }

                          return (
                            <div
                              key={nama}
                              className={tipe === 'a' ? 'md:col-span-2' : undefined}
                            >
                              <label className="block text-xs font-bold text-slate-700 mb-1">
                                {labelText}
                                {wajib && <span className="text-rose-500"> *</span>}
                              </label>
                              {tipe === 's' ? (
                                <select
                                  required={wajib}
                                  value={String(klValues[nama] || '')}
                                  onChange={(e) =>
                                    setKlValues((p) => ({ ...p, [nama]: e.target.value }))
                                  }
                                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                  <option value="">Pilih...</option>
                                  {options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : tipe === 'a' ? (
                                <textarea
                                  rows={2}
                                  required={wajib}
                                  value={String(klValues[nama] || '')}
                                  onChange={(e) =>
                                    setKlValues((p) => ({ ...p, [nama]: e.target.value }))
                                  }
                                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                              ) : (
                                <input
                                  type={
                                    (
                                      {
                                        t: 'text',
                                        n: 'number',
                                        d: 'date',
                                        e: 'email',
                                        p: 'tel',
                                        u: 'url',
                                      } as Record<string, string>
                                    )[tipe] || 'text'
                                  }
                                  step={tipe === 'n' ? 'any' : undefined}
                                  min={tipe === 'n' ? 0 : undefined}
                                  required={wajib}
                                  value={String(klValues[nama] || '')}
                                  onChange={(e) =>
                                    setKlValues((p) => ({ ...p, [nama]: e.target.value }))
                                  }
                                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                                />
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={async () => {
                setKlValues({});
                const d = await fetchDefaultWilayah();
                setKlWilayah({
                  provinsi: d.prov,
                  kabupaten_kota: d.kab,
                  kecamatan: '',
                  desa_kelurahan: '',
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              Kosongkan Form
            </button>
            <button
              type="submit"
              disabled={savingInputKop}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F4C81] px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#0B3860] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {savingInputKop ? 'Menyimpan...' : 'Simpan Koperasi'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (mode === 'data') {
    const lengkapCount = kopRows.filter((r) => (r.jumlah_kategori_terisi || 0) === 12).length;
    const partialCount = kopRows.filter(
      (r) => (r.jumlah_kategori_terisi || 0) > 0 && (r.jumlah_kategori_terisi || 0) < 12
    ).length;
    const emptyCount = kopRows.filter((r) => (r.jumlah_kategori_terisi || 0) === 0).length;

    return (
      <div className="space-y-6">
        <PageHeader
          title="Data Koperasi"
          description="Daftar koperasi terdaftar beserta pemantauan kelengkapan 12 kategori data detail."
          icon={<Building2 className="h-5 w-5" />}
          actions={
            <button
              type="button"
              onClick={loadDataKoperasi}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          }
        />

        {incompleteWarning && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800">
            {incompleteWarning}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
            <span className="text-emerald-700 font-semibold">12/12 Lengkap</span>
            <p className="text-xl font-extrabold text-emerald-900 mt-0.5">{lengkapCount}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs">
            <span className="text-amber-700 font-semibold">Belum Lengkap</span>
            <p className="text-xl font-extrabold text-amber-900 mt-0.5">{partialCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
            <span className="text-slate-500 font-semibold">Belum Diisi Detail</span>
            <p className="text-xl font-extrabold text-slate-900 mt-0.5">{emptyCount}</p>
          </div>
        </div>

        <DataTable
          data={kopRows}
          columns={dataKopColumns}
          keyField={(r) => r.id_koperasi}
          loading={loadingData}
          searchPlaceholder="Cari ID, nama koperasi, kecamatan, atau desa..."
        />

        <Modal
          open={Boolean(editKopRow)}
          onClose={() => setEditKopRow(null)}
          title={`Ubah Koperasi ${editKopRow?.id_koperasi || ''}`}
          maxWidthClass="max-w-lg"
        >
          <form onSubmit={handleSaveEditKop} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Koperasi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editKopForm.nama_koperasi}
                onChange={(e) =>
                  setEditKopForm((f) => ({ ...f, nama_koperasi: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <WilayahSelector value={editKopWilayah} onChange={setEditKopWilayah} compact />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                <select
                  value={editKopForm.status}
                  onChange={(e) => setEditKopForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-</option>
                  <option value="AKTIF">AKTIF</option>
                  <option value="TIDAK AKTIF">TIDAK AKTIF</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Status
                </label>
                <input
                  type="text"
                  value={editKopForm.tanggal_status}
                  onChange={(e) =>
                    setEditKopForm((f) => ({ ...f, tanggal_status: e.target.value }))
                  }
                  placeholder="YYYY-MM-DD"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditKopRow(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEditKop}
                className="rounded-xl bg-[#0F4C81] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-60"
              >
                {savingEditKop ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  if (mode === 'detail') {
    const completeCount = completeness.filter((c) => c.status === 'lengkap').length;
    const totalTabs = KOPERASI_DETAIL_TABS.length;
    const failedAny = completeness.some((c) => c.status === 'gagal');
    const pct = failedAny || completeness.length === 0 ? 0 : Math.round((completeCount / totalTabs) * 100);
    const previewCols = activeCols.slice(0, 6);

    return (
      <div className="space-y-6">
        <PageHeader
          title="Detail Koperasi"
          description="Lihat dan perbarui 12 kategori data detail koperasi (profil, pengurus, keanggotaan, keuangan, RAT, pembinaan, hingga dokumen)."
          icon={<CheckCircle2 className="h-5 w-5" />}
        />

        {/* Selector Koperasi */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
            Cari &amp; Pilih Koperasi ({kopChoices.length} terdaftar)
          </label>
          <SearchableSelect
            options={kopChoices.map((k) => ({
              value: k.id_koperasi,
              label: `${k.nama_koperasi || '(Tanpa Nama)'} (${k.id_koperasi})`,
              sublabel: k.id_koperasi,
            }))}
            value={selectedKopId}
            onChange={(val) => {
              setSelectedKopId(val);
              setEditPk(null);
              setDkValues({});
              loadCompletenessAndRows(val, activeDetailTab);
            }}
            placeholder="Ketik nama koperasi atau ID (contoh: KOP-1261)..."
          />
        </div>

        {selectedKopId && (
          <>
            {/* Completeness Panel */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Kelengkapan Data Detail</h2>
                  <p className="text-xs text-slate-500">
                    {completeCount} dari {totalTabs} kategori memenuhi seluruh kolom wajib. Klik kartu untuk langsung membuka tab terkait.
                  </p>
                </div>
                <span className="text-lg font-extrabold text-[#0F4C81]">{pct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0F4C81] to-[#0F766E] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {completeness.map((c) => (
                  <button
                    key={c.namaTabel}
                    type="button"
                    disabled={c.status === 'gagal'}
                    onClick={() => {
                      setActiveDetailTab(c.namaTabel);
                      setEditPk(null);
                      setDkValues({});
                      loadCompletenessAndRows(selectedKopId, c.namaTabel);
                    }}
                    className={`flex flex-col justify-between gap-1.5 rounded-xl border p-3 text-left transition ${
                      activeDetailTab === c.namaTabel
                        ? 'border-[#0F4C81] bg-sky-50/70'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-sky-50/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">{c.namaKategori}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          c.status === 'lengkap'
                            ? 'bg-emerald-100 text-emerald-700'
                            : c.status === 'belum_lengkap'
                              ? 'bg-orange-100 text-orange-700'
                              : c.status === 'gagal'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {c.status === 'lengkap'
                          ? 'Lengkap'
                          : c.status === 'belum_lengkap'
                            ? 'Belum lengkap'
                            : c.status === 'gagal'
                              ? 'Gagal'
                              : 'Belum diisi'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      {c.status === 'lengkap'
                        ? 'Kolom wajib terpenuhi.'
                        : c.status === 'belum_diisi'
                          ? 'Belum ada record.'
                          : c.kolomKosong.length > 0
                            ? `Kosong: ${c.kolomKosong.map(formatColLabel).join(', ')}`
                            : 'Periksa rincian kategori.'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Tab Strip */}
            <div className="flex flex-wrap gap-1.5">
              {KOPERASI_DETAIL_TABS.map(([tKey, tLabel]) => (
                <button
                  key={tKey}
                  type="button"
                  onClick={() => {
                    setActiveDetailTab(tKey);
                    setEditPk(null);
                    setDkValues({});
                    loadCompletenessAndRows(selectedKopId, tKey);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                    activeDetailTab === tKey
                      ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {tLabel}
                </button>
              ))}
            </div>

            {/* Dynamic Form (hidden for read-only petugas) */}
            {!isPetugas && (
              <form
                onSubmit={handleSaveDetailForm}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    {editPk !== null ? 'Edit Data' : 'Tambah Data'} ·{' '}
                    {KOPERASI_DETAIL_TABS.find(([k]) => k === activeDetailTab)?.[1]}
                  </h3>
                  {editPk !== null && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditPk(null);
                        setDkValues({});
                      }}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                {hasWilayahFieldsInActiveTab && (
                  <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-4">
                    <WilayahSelector
                      compact
                      value={{
                        provinsi: dkValues.provinsi || '',
                        kabupaten_kota: dkValues.kabupaten_kota || '',
                        kecamatan: dkValues.kecamatan || '',
                        desa_kelurahan: dkValues.desa_kelurahan || '',
                      }}
                      onChange={(w) =>
                        setDkValues((prev) => ({
                          ...prev,
                          provinsi: w.provinsi,
                          kabupaten_kota: w.kabupaten_kota,
                          kecamatan: w.kecamatan,
                          desa_kelurahan: w.desa_kelurahan,
                        }))
                      }
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeCols
                    .filter(
                      (c) =>
                        !['provinsi', 'kabupaten_kota', 'kecamatan', 'desa_kelurahan'].includes(
                          c.kolom
                        )
                    )
                    .map((col) => {
                      const req =
                        col.wajib ||
                        (KOPERASI_WAJIB_BISNIS[activeDetailTab] || []).includes(col.kolom);
                      const selectOpts = KOPERASI_SELECT_OPTIONS[col.kolom];
                      const val = dkValues[col.kolom] ?? '';
                      const isLong = col.tipe === 'text' && PANJANG_REGEX.test(col.kolom);

                      return (
                        <div key={col.kolom} className={isLong ? 'md:col-span-2' : undefined}>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            {formatColLabel(col.kolom)}
                            {req && <span className="text-rose-500"> *</span>}
                          </label>

                          {selectOpts ? (
                            <select
                              required={req}
                              value={val}
                              onChange={(e) =>
                                setDkValues((p) => ({ ...p, [col.kolom]: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                            >
                              <option value="">Pilih...</option>
                              {[...new Set([...selectOpts, ...(val ? [val] : [])])].map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : col.tipe === 'boolean' ? (
                            <select
                              required={req}
                              value={val}
                              onChange={(e) =>
                                setDkValues((p) => ({ ...p, [col.kolom]: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                            >
                              <option value="">-</option>
                              <option value="true">Ya</option>
                              <option value="false">Tidak</option>
                            </select>
                          ) : isLong ? (
                            <textarea
                              rows={2}
                              required={req}
                              value={val}
                              onChange={(e) =>
                                setDkValues((p) => ({ ...p, [col.kolom]: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          ) : (
                            <input
                              type={
                                col.tipe === 'date'
                                  ? 'date'
                                  : col.tipe.startsWith('time')
                                    ? 'time'
                                    : NUMERIC_TYPES.includes(col.tipe)
                                      ? 'number'
                                      : 'text'
                              }
                              step={NUMERIC_TYPES.includes(col.tipe) ? 'any' : undefined}
                              required={req}
                              value={val}
                              onChange={(e) =>
                                setDkValues((p) => ({ ...p, [col.kolom]: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingDk}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-5 py-2 text-xs font-bold text-white hover:bg-[#0B3860] disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingDk ? 'Menyimpan...' : editPk !== null ? 'Perbarui Data' : 'Simpan Data'}
                  </button>
                </div>
              </form>
            )}

            {/* Existing Rows Table for Active Tab */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h4 className="text-sm font-bold text-slate-900 mb-3">
                Daftar Data ({detailRows.length})
              </h4>
              {loadingDetail ? (
                <p className="text-xs text-slate-500">Memuat daftar...</p>
              ) : detailRows.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada data pada kategori ini.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-slate-500">
                        {previewCols.map((c) => (
                          <th key={c.kolom} className="py-2 pr-3">
                            {formatColLabel(c.kolom)}
                          </th>
                        ))}
                        {!isPetugas && <th className="py-2">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {detailRows.map((row, idx) => (
                        <tr
                          key={String(row[activePkCol] ?? idx)}
                          className="border-b border-slate-100"
                        >
                          {previewCols.map((c) => (
                            <td key={c.kolom} className="py-2 pr-3 text-slate-700">
                              {row[c.kolom] == null ? '-' : String(row[c.kolom])}
                            </td>
                          ))}
                          {!isPetugas && (
                            <td className="py-2 whitespace-nowrap">
                              <div className="flex gap-3">
                                <button
                                  type="button"
                                  disabled={!activePkCol}
                                  onClick={() => {
                                    setEditPk(row[activePkCol] as string | number);
                                    const nextVals: Record<string, string> = {};
                                    activeCols.forEach((col) => {
                                      const v = row[col.kolom];
                                      nextVals[col.kolom] =
                                        v === null || v === undefined ? '' : String(v);
                                    });
                                    setDkValues(nextVals);
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                  className="font-semibold text-sky-700 hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={!activePkCol || row[activePkCol] == null}
                                  onClick={() => handleDeleteDetailRow(row)}
                                  className="font-semibold text-rose-600 hover:underline"
                                >
                                  Hapus
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // MODE === 'riwayat'
  return (
    <div className="space-y-6">
      <PageHeader
        title="Riwayat Status Koperasi"
        description="Catatan kronologis perubahan status keaktifan koperasi berdasarkan pendataan dan verifikasi."
        icon={<History className="h-5 w-5" />}
        actions={
          <button
            type="button"
            onClick={loadRiwayatKoperasi}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Clock className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        }
      />

      <DataTable
        data={riwayatRows}
        columns={riwayatColumns}
        keyField={(r) => String(r.no)}
        loading={loadingRiwayat}
        searchPlaceholder="Cari nama koperasi, kecamatan, desa, atau keterangan..."
      />
    </div>
  );
}
