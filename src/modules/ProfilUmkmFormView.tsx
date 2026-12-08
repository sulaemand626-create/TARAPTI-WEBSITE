import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  MapPin,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { supabaseClient, fetchDefaultWilayah, safeErrorMessage } from '../lib/supabase';
import {
  BENTUK_USAHA_OPTIONS,
  INSTANSI_PERUJUK_OPTIONS,
  JANGKAUAN_PEMASARAN_OPTIONS,
  KET_SUMBER_DATA_OPTIONS,
  METODE_PENJUALAN_OPTIONS,
  ViewId,
} from '../lib/constants';
import {
  buildPelayananId,
  formatAngkaID,
  formatInputRibuan,
  formatTanggalInput,
  parseInputRibuan,
  sanitizeSearch,
  todayWIB,
} from '../lib/formatters';
import { UserRole, WilayahState } from '../lib/types';
import { PageHeader } from '../components/ui/PageHeader';
import { WilayahSelector } from '../components/ui/WilayahSelector';
import { useToast } from '../components/ui/ToastProvider';

const MEDIA_SOSIAL_LIST = [
  'Facebook',
  'Instagram',
  'TikTok',
  'YouTube',
  'X (Twitter)',
  'LINE',
  'WhatsApp Business',
  'Website',
  'Lainnya',
];

const MARKETPLACE_LIST = [
  'Shopee',
  'Tokopedia',
  'TikTok Shop',
  'Lazada',
  'Bukalapak',
  'Blibli',
  'Facebook Marketplace',
  'Lainnya',
];

interface RefItem {
  id: string;
  nama: string;
}

interface KbliItem {
  id_kbli: string;
  kode_kbli: string;
  nama_kbli: string;
  uraian?: string | null;
  versi_kbli: string;
}

interface FormState {
  nama_pelaku_usaha: string;
  nik: string;
  tempat_lahir: string;
  tanggal_lahir: string;
  jenis_kelamin: string;
  no_hp_wa: string;
  email_pemilik: string;
  alamat_ktp: string;
  rt_ktp: string;
  rw_ktp: string;

  nama_usaha: string;
  nama_merek_usaha: string;
  jenis_lokasi_usaha: string;
  alamat_usaha: string;
  rt_usaha: string;
  rw_usaha: string;
  wilayah_operasi: string;

  sektor_usaha_id: string;
  jenis_usaha_id: string;
  jenis_usaha_lainnya: string;
  kategori_usaha_id: string;
  bentuk_usaha: string;
  bentuk_usaha_lainnya: string;
  tahun_mulai_usaha: string;

  status_umkm: string;
  status_binaan: string;
  tanggal_mulai_binaan: string;
  petugas_pendamping: string;

  jenis_produk: string;
  bahan_baku_utama: string;
  kegiatan_usaha: string;
  pelatihan_pernah_diikuti: string;
  pelatihan_diharapkan: string;

  modal_sendiri: string;
  modal_utang: string;
  aset_usaha: string;
  omzet_bulanan: string;
  omzet_tahunan: string;
  tenaga_kerja_laki_laki: string;
  tenaga_kerja_perempuan: string;

  pemasaran: string;
  metode_penjualan: string;
  jangkauan_pemasaran: string;
  media_sosial: string[];
  marketplace: string[];

  sumber_data: string;
  tanggal_pendataan: string;
  petugas_pendata: string;
  instansi_perujuk: string;
  keterangan_sumber_data: string;
  keterangan: string;
}

const INITIAL_FORM: FormState = {
  nama_pelaku_usaha: '',
  nik: '',
  tempat_lahir: '',
  tanggal_lahir: '',
  jenis_kelamin: '',
  no_hp_wa: '',
  email_pemilik: '',
  alamat_ktp: '',
  rt_ktp: '',
  rw_ktp: '',

  nama_usaha: '',
  nama_merek_usaha: '',
  jenis_lokasi_usaha: '',
  alamat_usaha: '',
  rt_usaha: '',
  rw_usaha: '',
  wilayah_operasi: '',

  sektor_usaha_id: '',
  jenis_usaha_id: '',
  jenis_usaha_lainnya: '',
  kategori_usaha_id: '',
  bentuk_usaha: '',
  bentuk_usaha_lainnya: '',
  tahun_mulai_usaha: '',

  status_umkm: 'Aktif',
  status_binaan: 'Bukan Binaan',
  tanggal_mulai_binaan: '',
  petugas_pendamping: '',

  jenis_produk: '',
  bahan_baku_utama: '',
  kegiatan_usaha: '',
  pelatihan_pernah_diikuti: '',
  pelatihan_diharapkan: '',

  modal_sendiri: '',
  modal_utang: '',
  aset_usaha: '',
  omzet_bulanan: '',
  omzet_tahunan: '',
  tenaga_kerja_laki_laki: '',
  tenaga_kerja_perempuan: '',

  pemasaran: '',
  metode_penjualan: '',
  jangkauan_pemasaran: '',
  media_sosial: [],
  marketplace: [],

  sumber_data: '',
  tanggal_pendataan: '',
  petugas_pendata: '',
  instansi_perujuk: '',
  keterangan_sumber_data: '',
  keterangan: '',
};

const EMPTY_WILAYAH: WilayahState = {
  provinsi: '',
  kabupaten_kota: '',
  kecamatan: '',
  desa_kelurahan: '',
};

interface PelayananPertamaDraft {
  kunci: string;
  payload: Record<string, unknown>;
}

export function ProfilUmkmFormView({
  editingUmkmId,
  onClearEditing,
  onNavigate,
  role,
}: {
  editingUmkmId: string | null;
  onClearEditing: () => void;
  onNavigate: (view: ViewId) => void;
  role: UserRole;
}) {
  const { showToast } = useToast();
  const topRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [wilayahKtp, setWilayahKtp] = useState<WilayahState>(EMPTY_WILAYAH);
  const [wilayahUsaha, setWilayahUsaha] = useState<WilayahState>({
    provinsi: 'Jawa Barat',
    kabupaten_kota: 'Sukabumi',
    kecamatan: '',
    desa_kelurahan: '',
  });

  // Klasifikasi references
  const [sektorList, setSektorList] = useState<RefItem[]>([]);
  const [jenisList, setJenisList] = useState<RefItem[]>([]);
  const [kategoriList, setKategoriList] = useState<RefItem[]>([]);
  const [loadingSektor, setLoadingSektor] = useState(false);
  const [loadingJenis, setLoadingJenis] = useState(false);
  const [loadingKategori, setLoadingKategori] = useState(false);

  // KBLI state
  const [kbliVersi, setKbliVersi] = useState('2025');
  const [kbliQuery, setKbliQuery] = useState('');
  const [kbliResults, setKbliResults] = useState<KbliItem[]>([]);
  const [kbliLoading, setKbliLoading] = useState(false);
  const [kbliStatus, setKbliStatus] = useState('Referensi KBLI dibaca dari database TARAPTI.');
  const [selectedKbli, setSelectedKbli] = useState<KbliItem[]>([]);

  // Pelayanan Pertama (only on create)
  const [adaPelayanan, setAdaPelayanan] = useState<'' | 'Ya' | 'Tidak'>('');
  const [pelTanggal, setPelTanggal] = useState(() => todayWIB());
  const [pelServices, setPelServices] = useState({
    nib: false,
    pirt: false,
    halal: false,
    pendampingan: false,
  });
  const [pelKet, setPelKet] = useState('');
  const [drafPelayanan, setDrafPelayanan] = useState<PelayananPertamaDraft | null>(null);
  const [savedEditUmkmId, setSavedEditUmkmId] = useState<string | null>(null);

  const [loadingEdit, setLoadingEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formBanner, setFormBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const totalPekerja = useMemo(() => {
    const l = Number(form.tenaga_kerja_laki_laki || 0);
    const p = Number(form.tenaga_kerja_perempuan || 0);
    return (Number.isFinite(l) ? l : 0) + (Number.isFinite(p) ? p : 0);
  }, [form.tenaga_kerja_laki_laki, form.tenaga_kerja_perempuan]);

  const effectiveEditId = editingUmkmId || savedEditUmkmId;

  // Load default wilayah on create
  useEffect(() => {
    if (editingUmkmId) return;
    fetchDefaultWilayah().then((def) => {
      setWilayahKtp((prev) =>
        prev.provinsi ? prev : { ...prev, provinsi: def.prov, kabupaten_kota: def.kab }
      );
      setWilayahUsaha((prev) =>
        prev.kecamatan
          ? prev
          : {
              ...prev,
              provinsi: def.prov || 'Jawa Barat',
              kabupaten_kota: def.kab || 'Kabupaten Sukabumi',
            }
      );
    });
  }, [editingUmkmId]);

  // Load Sektor reference
  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingSektor(true);
      try {
        const { data, error } = await supabaseClient
          .from('ref_sektor_usaha')
          .select('id_sektor, nama_sektor')
          .eq('status', 'Aktif')
          .order('nama_sektor', { ascending: true });
        if (!active) return;
        if (error) {
          showToast('Gagal memuat sektor usaha: ' + error.message, 'error');
          return;
        }
        setSektorList(
          (data || []).map((d) => ({
            id: String(d.id_sektor),
            nama: String(d.nama_sektor),
          }))
        );
      } finally {
        if (active) setLoadingSektor(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  // Load Jenis when Sektor changes
  useEffect(() => {
    if (!form.sektor_usaha_id) {
      setJenisList([]);
      return;
    }
    let active = true;
    (async () => {
      setLoadingJenis(true);
      try {
        const { data, error } = await supabaseClient
          .from('ref_jenis_usaha')
          .select('id_jenis, nama_jenis')
          .eq('id_sektor', form.sektor_usaha_id)
          .eq('status', 'Aktif')
          .order('nama_jenis', { ascending: true });
        if (!active) return;
        if (!error) {
          setJenisList(
            (data || []).map((d) => ({
              id: String(d.id_jenis),
              nama: String(d.nama_jenis),
            }))
          );
        }
      } finally {
        if (active) setLoadingJenis(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [form.sektor_usaha_id]);

  // Load Kategori when Jenis changes
  useEffect(() => {
    if (!form.jenis_usaha_id || form.jenis_usaha_id === '__lainnya__') {
      setKategoriList([]);
      return;
    }
    let active = true;
    (async () => {
      setLoadingKategori(true);
      try {
        const { data, error } = await supabaseClient
          .from('ref_kategori_usaha')
          .select('id_kategori, nama_kategori')
          .eq('id_jenis', form.jenis_usaha_id)
          .eq('status', 'Aktif')
          .order('nama_kategori', { ascending: true });
        if (!active) return;
        if (!error) {
          setKategoriList(
            (data || []).map((d) => ({
              id: String(d.id_kategori),
              nama: String(d.nama_kategori),
            }))
          );
        }
      } finally {
        if (active) setLoadingKategori(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [form.jenis_usaha_id]);

  // Load editing data when editingUmkmId changes
  useEffect(() => {
    if (!editingUmkmId) {
      setSavedEditUmkmId(null);
      return;
    }
    let active = true;
    setLoadingEdit(true);
    setDrafPelayanan(null);

    (async () => {
      try {
        const [{ data, error }, { data: relKbli }] = await Promise.all([
          supabaseClient
            .from('master_umkm')
            .select('*')
            .eq('id_umkm', editingUmkmId)
            .single(),
          supabaseClient
            .from('umkm_kbli')
            .select('id_kbli')
            .eq('id_umkm', editingUmkmId),
        ]);

        if (error) throw error;
        if (!active || !data) return;

        // Bentuk usaha handling including 'Lainnya: ...'
        const rawBentuk = String(data.bentuk_usaha || '');
        let bentuk = '';
        let bentukLainnya = '';
        if (rawBentuk.startsWith('Lainnya: ')) {
          bentuk = 'Lainnya';
          bentukLainnya = rawBentuk.slice('Lainnya: '.length);
        } else if (BENTUK_USAHA_OPTIONS.includes(rawBentuk)) {
          bentuk = rawBentuk;
        } else if (rawBentuk) {
          bentuk = 'Lainnya';
          bentukLainnya = rawBentuk;
        }

        const fmtRibuanOrEmpty = (v: unknown) => {
          if (v === null || v === undefined || v === '') return '';
          const digits = String(v).replace(/\D/g, '');
          return digits ? formatAngkaID.format(Number(digits)) : '';
        };

        setForm({
          nama_pelaku_usaha: data.nama_pelaku_usaha || '',
          nik: data.nik || '',
          tempat_lahir: data.tempat_lahir || '',
          tanggal_lahir: formatTanggalInput(data.tanggal_lahir),
          jenis_kelamin: data.jenis_kelamin || '',
          no_hp_wa: data.no_hp_wa || '',
          email_pemilik: data.email_pemilik || '',
          alamat_ktp: data.alamat_ktp || '',
          rt_ktp: data.rt_ktp || '',
          rw_ktp: data.rw_ktp || '',

          nama_usaha: data.nama_usaha || '',
          nama_merek_usaha: data.nama_merek_usaha || '',
          jenis_lokasi_usaha: data.jenis_lokasi_usaha || '',
          alamat_usaha: data.alamat_usaha || '',
          rt_usaha: data.rt_usaha || '',
          rw_usaha: data.rw_usaha || '',
          wilayah_operasi: data.wilayah_operasi || '',

          sektor_usaha_id: data.sektor_usaha_id ? String(data.sektor_usaha_id) : '',
          jenis_usaha_id: data.jenis_usaha_lainnya
            ? '__lainnya__'
            : data.jenis_usaha_id
              ? String(data.jenis_usaha_id)
              : '',
          jenis_usaha_lainnya: data.jenis_usaha_lainnya || '',
          kategori_usaha_id: data.kategori_usaha_id ? String(data.kategori_usaha_id) : '',
          bentuk_usaha: bentuk,
          bentuk_usaha_lainnya: bentukLainnya,
          tahun_mulai_usaha: data.tahun_mulai_usaha != null ? String(data.tahun_mulai_usaha) : '',

          status_umkm: data.status_umkm || 'Aktif',
          status_binaan: data.status_binaan || 'Bukan Binaan',
          tanggal_mulai_binaan: formatTanggalInput(data.tanggal_mulai_binaan),
          petugas_pendamping: data.petugas_pendamping || '',

          jenis_produk: data.jenis_produk || '',
          bahan_baku_utama: data.bahan_baku_utama || '',
          kegiatan_usaha: data.kegiatan_usaha || '',
          pelatihan_pernah_diikuti: data.pelatihan_pernah_diikuti || '',
          pelatihan_diharapkan: data.pelatihan_diharapkan || '',

          modal_sendiri: fmtRibuanOrEmpty(data.modal_sendiri),
          modal_utang: fmtRibuanOrEmpty(data.modal_utang),
          aset_usaha: fmtRibuanOrEmpty(data.aset_usaha),
          omzet_bulanan: fmtRibuanOrEmpty(data.omzet_bulanan),
          omzet_tahunan: fmtRibuanOrEmpty(data.omzet_tahunan),
          tenaga_kerja_laki_laki:
            data.tenaga_kerja_laki_laki != null ? String(data.tenaga_kerja_laki_laki) : '',
          tenaga_kerja_perempuan:
            data.tenaga_kerja_perempuan != null ? String(data.tenaga_kerja_perempuan) : '',

          pemasaran: data.pemasaran || '',
          metode_penjualan: data.metode_penjualan || '',
          jangkauan_pemasaran: data.jangkauan_pemasaran || '',
          media_sosial: Array.isArray(data.media_sosial) ? data.media_sosial : [],
          marketplace: Array.isArray(data.marketplace) ? data.marketplace : [],

          sumber_data: data.sumber_data || '',
          tanggal_pendataan: formatTanggalInput(data.tanggal_pendataan),
          petugas_pendata: data.petugas_pendata || '',
          instansi_perujuk: data.instansi_perujuk || '',
          keterangan_sumber_data: data.keterangan_sumber_data || '',
          keterangan: data.keterangan || '',
        });

        setWilayahKtp({
          provinsi: data.provinsi_ktp || '',
          kabupaten_kota: data.kabupaten_kota_ktp || '',
          kecamatan: data.kecamatan_ktp || '',
          desa_kelurahan: data.desa_kelurahan_ktp || '',
        });

        setWilayahUsaha({
          provinsi: data.provinsi || '',
          kabupaten_kota: data.kabupaten_kota || '',
          kecamatan: data.kecamatan || '',
          desa_kelurahan: data.desa_kelurahan || '',
        });

        const kbliIds = (relKbli || []).map((k) => k.id_kbli);
        if (kbliIds.length > 0) {
          const { data: refs } = await supabaseClient
            .from('ref_kbli')
            .select('id_kbli, kode_kbli, nama_kbli, uraian, versi_kbli')
            .in('id_kbli', kbliIds);
          if (active) setSelectedKbli((refs as KbliItem[]) || []);
        } else {
          setSelectedKbli([]);
        }

        setFormBanner({
          ok: true,
          text: `Mode edit aktif untuk "${data.nama_usaha || data.nama_pelaku_usaha}" (${editingUmkmId}). Perubahan akan memperbarui profil UMKM ini.`,
        });
        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        showToast('Gagal memuat profil untuk diedit: ' + safeErrorMessage(err), 'error');
      } finally {
        if (active) setLoadingEdit(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [editingUmkmId, showToast]);

  // Debounced KBLI search
  useEffect(() => {
    const q = kbliQuery.trim();
    if (!q) {
      setKbliResults([]);
      setKbliStatus('Masukkan kode atau nama kegiatan usaha untuk mencari KBLI.');
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setKbliLoading(true);
      setKbliStatus('Sedang mencari referensi KBLI...');
      try {
        const safe = sanitizeSearch(q);
        const { data, error } = await supabaseClient
          .from('ref_kbli')
          .select('id_kbli, kode_kbli, nama_kbli, uraian, versi_kbli')
          .eq('versi_kbli', kbliVersi)
          .eq('status', 'Aktif')
          .or(`kode_kbli.ilike.%${safe}%,nama_kbli.ilike.%${safe}%`)
          .order('kode_kbli')
          .limit(100);
        if (error) throw error;
        if (!active) return;
        const rows = (data as KbliItem[]) || [];
        setKbliResults(rows);
        setKbliStatus(`${rows.length} referensi KBLI ditemukan.`);
      } catch (err) {
        if (!active) return;
        setKbliResults([]);
        setKbliStatus('Gagal mencari KBLI: ' + safeErrorMessage(err));
      } finally {
        if (active) setKbliLoading(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [kbliQuery, kbliVersi]);

  const setField = <K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const toggleArrayField = (key: 'media_sosial' | 'marketplace', item: string) => {
    setForm((prev) => {
      const exists = prev[key].includes(item);
      return {
        ...prev,
        [key]: exists ? prev[key].filter((x) => x !== item) : [...prev[key], item],
      };
    });
  };

  const toggleKbli = (item: KbliItem) => {
    setSelectedKbli((prev) => {
      const exists = prev.some((k) => k.id_kbli === item.id_kbli);
      return exists ? prev.filter((k) => k.id_kbli !== item.id_kbli) : [...prev, item];
    });
  };

  const resetAll = async () => {
    onClearEditing();
    setSavedEditUmkmId(null);
    setForm(INITIAL_FORM);
    setWilayahKtp(EMPTY_WILAYAH);
    setSelectedKbli([]);
    setKbliQuery('');
    setKbliResults([]);
    setAdaPelayanan('');
    setPelTanggal(todayWIB());
    setPelServices({ nib: false, pirt: false, halal: false, pendampingan: false });
    setPelKet('');
    setDrafPelayanan(null);
    setFormBanner(null);

    const def = await fetchDefaultWilayah();
    setWilayahKtp({
      provinsi: def.prov,
      kabupaten_kota: def.kab,
      kecamatan: '',
      desa_kelurahan: '',
    });
    setWilayahUsaha({
      provinsi: def.prov || 'Jawa Barat',
      kabupaten_kota: def.kab || 'Kabupaten Sukabumi',
      kecamatan: '',
      desa_kelurahan: '',
    });
  };

  const syncKbli = async (idUmkm: string) => {
    const { data: oldRel, error: readErr } = await supabaseClient
      .from('umkm_kbli')
      .select('id_kbli')
      .eq('id_umkm', idUmkm);
    if (readErr) throw readErr;

    const oldIds = (oldRel || []).map((r) => r.id_kbli);
    const newIds = selectedKbli.map((k) => k.id_kbli);

    const toInsert = newIds
      .filter((id) => !oldIds.includes(id))
      .map((id_kbli) => ({ id_umkm: idUmkm, id_kbli }));
    const toDelete = oldIds.filter((id) => !newIds.includes(id));

    if (toInsert.length > 0) {
      const { error } = await supabaseClient.from('umkm_kbli').insert(toInsert);
      if (error) throw error;
    }
    if (toDelete.length > 0) {
      const { error } = await supabaseClient
        .from('umkm_kbli')
        .delete()
        .eq('id_umkm', idUmkm)
        .in('id_kbli', toDelete);
      if (error) throw error;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || role === 'tanpa') return;

    const trimOrNull = (s: string) => {
      const t = s.trim();
      return t === '' ? null : t;
    };
    const numOrNull = (s: string) => {
      const t = s.trim();
      if (!t) return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };

    if (!form.nama_pelaku_usaha.trim() || !form.nama_usaha.trim()) {
      setFormBanner({ ok: false, text: 'Nama pelaku usaha dan nama usaha wajib diisi.' });
      showToast('Lengkapi nama pelaku usaha dan nama usaha.', 'warning');
      return;
    }

    // Validate Pelayanan Pertama on pure create mode (not edit mode)
    let pelayananPertama: {
      tanggal: string;
      nib: boolean;
      pirt: boolean;
      halal: boolean;
      pendampingan: boolean;
      keterangan: string | null;
    } | null = null;

    if (!effectiveEditId) {
      if (!adaPelayanan) {
        setFormBanner({
          ok: false,
          text: 'Pilih Ya atau Tidak pada bagian Pelayanan pada Pendataan Ini.',
        });
        showToast('Jawab pertanyaan pelayanan terlebih dahulu.', 'warning');
        return;
      }
      if (adaPelayanan === 'Ya') {
        const anySvc = Object.values(pelServices).some(Boolean);
        if (!anySvc) {
          setFormBanner({
            ok: false,
            text: 'Pilih minimal satu jenis layanan (NIB, P-IRT, Halal, atau Pendampingan).',
          });
          showToast('Pilih minimal satu jenis layanan.', 'warning');
          return;
        }
        if (!pelTanggal) {
          setFormBanner({ ok: false, text: 'Tanggal pelayanan wajib diisi.' });
          return;
        }
        pelayananPertama = {
          tanggal: pelTanggal,
          nib: pelServices.nib,
          pirt: pelServices.pirt,
          halal: pelServices.halal,
          pendampingan: pelServices.pendampingan,
          keterangan: trimOrNull(pelKet),
        };
      }
    }

    setSaving(true);
    setFormBanner({ ok: true, text: 'Sedang menyimpan profil UMKM ke database...' });

    try {
      const payload = {
        updated_at: new Date().toISOString(),
        nama_pelaku_usaha: trimOrNull(form.nama_pelaku_usaha),
        nama_usaha: trimOrNull(form.nama_usaha),

        provinsi: trimOrNull(wilayahUsaha.provinsi),
        kabupaten_kota: trimOrNull(wilayahUsaha.kabupaten_kota),
        kecamatan: trimOrNull(wilayahUsaha.kecamatan),
        desa_kelurahan: trimOrNull(wilayahUsaha.desa_kelurahan),
        alamat_usaha: trimOrNull(form.alamat_usaha),
        jenis_lokasi_usaha: trimOrNull(form.jenis_lokasi_usaha),
        rt_usaha: trimOrNull(form.rt_usaha),
        rw_usaha: trimOrNull(form.rw_usaha),
        wilayah_operasi: trimOrNull(form.wilayah_operasi),

        sektor_usaha_id: trimOrNull(form.sektor_usaha_id),
        jenis_usaha_id:
          form.jenis_usaha_id === '__lainnya__' ? null : trimOrNull(form.jenis_usaha_id),
        jenis_usaha_lainnya:
          form.jenis_usaha_id === '__lainnya__' ? trimOrNull(form.jenis_usaha_lainnya) : null,
        kategori_usaha_id: trimOrNull(form.kategori_usaha_id),

        status_umkm: trimOrNull(form.status_umkm) || 'Aktif',
        status_binaan: trimOrNull(form.status_binaan) || 'Bukan Binaan',
        tanggal_mulai_binaan:
          form.status_binaan === 'Binaan' ? trimOrNull(form.tanggal_mulai_binaan) : null,
        petugas_pendamping:
          form.status_binaan === 'Binaan' ? trimOrNull(form.petugas_pendamping) : null,
        keterangan: trimOrNull(form.keterangan),

        email_pemilik: trimOrNull(form.email_pemilik),
        tempat_lahir: trimOrNull(form.tempat_lahir),
        tanggal_lahir: trimOrNull(form.tanggal_lahir),
        nik: trimOrNull(form.nik),
        jenis_kelamin: trimOrNull(form.jenis_kelamin),
        no_hp_wa: trimOrNull(form.no_hp_wa),

        alamat_ktp: trimOrNull(form.alamat_ktp),
        rt_ktp: trimOrNull(form.rt_ktp),
        rw_ktp: trimOrNull(form.rw_ktp),
        provinsi_ktp: trimOrNull(wilayahKtp.provinsi),
        kabupaten_kota_ktp: trimOrNull(wilayahKtp.kabupaten_kota),
        kecamatan_ktp: trimOrNull(wilayahKtp.kecamatan),
        desa_kelurahan_ktp: trimOrNull(wilayahKtp.desa_kelurahan),

        tahun_mulai_usaha: numOrNull(form.tahun_mulai_usaha),
        jenis_produk: trimOrNull(form.jenis_produk),
        kegiatan_usaha: trimOrNull(form.kegiatan_usaha),
        pelatihan_pernah_diikuti: trimOrNull(form.pelatihan_pernah_diikuti),
        pelatihan_diharapkan: trimOrNull(form.pelatihan_diharapkan),

        tenaga_kerja: totalPekerja,
        modal_sendiri: parseInputRibuan(form.modal_sendiri),
        modal_utang: parseInputRibuan(form.modal_utang),
        aset_usaha: parseInputRibuan(form.aset_usaha),
        omzet_bulanan: parseInputRibuan(form.omzet_bulanan),
        omzet_tahunan: parseInputRibuan(form.omzet_tahunan),

        nama_merek_usaha: trimOrNull(form.nama_merek_usaha),
        pemasaran: trimOrNull(form.pemasaran),
        bentuk_usaha:
          form.bentuk_usaha === 'Lainnya'
            ? form.bentuk_usaha_lainnya.trim()
              ? `Lainnya: ${form.bentuk_usaha_lainnya.trim()}`
              : 'Lainnya'
            : trimOrNull(form.bentuk_usaha),
        bahan_baku_utama: trimOrNull(form.bahan_baku_utama),
        tenaga_kerja_laki_laki: numOrNull(form.tenaga_kerja_laki_laki),
        tenaga_kerja_perempuan: numOrNull(form.tenaga_kerja_perempuan),
        metode_penjualan: trimOrNull(form.metode_penjualan),
        media_sosial: form.media_sosial,
        marketplace: form.marketplace,
        jangkauan_pemasaran: trimOrNull(form.jangkauan_pemasaran),

        sumber_data: trimOrNull(form.sumber_data),
        tanggal_pendataan: trimOrNull(form.tanggal_pendataan),
        petugas_pendata: trimOrNull(form.petugas_pendata),
        instansi_perujuk: trimOrNull(form.instansi_perujuk),
        keterangan_sumber_data: trimOrNull(form.keterangan_sumber_data),
      };

      const isEdit = Boolean(effectiveEditId);
      const res = effectiveEditId
        ? await supabaseClient
            .from('master_umkm')
            .update(payload)
            .eq('id_umkm', effectiveEditId)
            .select('id_umkm, nama_pelaku_usaha, nama_usaha')
            .single()
        : await supabaseClient
            .from('master_umkm')
            .insert(payload)
            .select('id_umkm, nama_pelaku_usaha, nama_usaha')
            .single();

      if (res.error) throw res.error;
      const saved = res.data;
      setSavedEditUmkmId(saved.id_umkm);

      const kbliCount = selectedKbli.length;
      await syncKbli(saved.id_umkm);

      if (pelayananPertama) {
        const kunci = JSON.stringify([saved.id_umkm, pelayananPertama]);
        let pelPayload = drafPelayanan?.kunci === kunci ? drafPelayanan.payload : null;
        if (!pelPayload) {
          const idMeta = buildPelayananId(pelayananPertama.tanggal);
          pelPayload = {
            ...idMeta,
            tanggal_pelayanan: pelayananPertama.tanggal,
            provinsi: payload.provinsi,
            kabupaten_kota: payload.kabupaten_kota,
            kecamatan: payload.kecamatan,
            desa_kelurahan: payload.desa_kelurahan,
            nama_pelaku_usaha: saved.nama_pelaku_usaha || payload.nama_pelaku_usaha,
            nama_usaha: saved.nama_usaha || payload.nama_usaha,
            nib: pelayananPertama.nib ? 'Ya' : null,
            p_irt: pelayananPertama.pirt ? 'Ya' : null,
            halal: pelayananPertama.halal ? 'Ya' : null,
            pendampingan: pelayananPertama.pendampingan ? 'Ya' : null,
            keterangan: pelayananPertama.keterangan,
            id_umkm: saved.id_umkm,
          };
          setDrafPelayanan({ kunci, payload: pelPayload });
        }

        const { error: pelErr } = await supabaseClient
          .from('master_pelayanan')
          .insert(pelPayload);

        if (pelErr) {
          let alreadySaved = false;
          if (pelErr.code === '23505') {
            const check = await supabaseClient
              .from('master_pelayanan')
              .select('id_pelayanan')
              .eq('id_pelayanan', String(pelPayload.id_pelayanan))
              .eq('id_umkm', saved.id_umkm)
              .maybeSingle();
            if (check.data && !check.error) alreadySaved = true;
          }
          if (!alreadySaved) {
            setFormBanner({
              ok: false,
              text: `Profil sudah tersimpan (ID: ${saved.id_umkm}). Pelayanan belum terkonfirmasi: ${pelErr.message}. Klik Simpan Perubahan untuk mencoba kembali.`,
            });
            showToast('Profil tersimpan, namun pelayanan gagal dicatat.', 'warning');
            return;
          }
        }
      }

      const successText = `${
        isEdit ? 'Profil UMKM berhasil diperbarui.' : 'Profil UMKM berhasil disimpan.'
      } ID UMKM: ${saved.id_umkm} | KBLI: ${kbliCount} kode diproses.${
        pelayananPertama ? ' Pelayanan pertama berhasil disimpan.' : ''
      }`;

      await resetAll();
      setFormBanner({ ok: true, text: successText });
      showToast(
        isEdit ? 'Profil UMKM berhasil diperbarui.' : 'Profil UMKM berhasil disimpan.',
        'success'
      );
    } catch (err) {
      const msg = 'Gagal menyimpan profil UMKM: ' + safeErrorMessage(err);
      setFormBanner({ ok: false, text: msg });
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15';

  const mediaSosialMerged = useMemo(
    () => Array.from(new Set([...MEDIA_SOSIAL_LIST, ...form.media_sosial])),
    [form.media_sosial]
  );

  const marketplaceMerged = useMemo(
    () => Array.from(new Set([...MARKETPLACE_LIST, ...form.marketplace])),
    [form.marketplace]
  );

  return (
    <div ref={topRef} className="space-y-6">
      <PageHeader
        title={effectiveEditId ? 'Edit Profil UMKM' : 'Tambah Profil UMKM'}
        description="Pendaftaran dan pemutakhiran identitas pelaku usaha, KBLI, finansial, pemasaran, serta pelayanan awal."
        icon={<FilePlus2 className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {effectiveEditId && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                <RotateCcw className="h-4 w-4" />
                Keluar Mode Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('data-profil-umkm')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Lihat Daftar Profil UMKM
            </button>
          </div>
        }
      />

      {loadingEdit && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-5 py-4 text-sm font-medium text-sky-900">
          Sedang memuat data profil UMKM yang dipilih...
        </div>
      )}

      {formBanner && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-2xl border px-5 py-3.5 text-sm font-medium ${
            formBanner.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {formBanner.text}
        </motion.div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Identitas Pelaku Usaha */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#0F4C81]/10 text-[#0F4C81]">
              <User className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Identitas Pelaku Usaha</h2>
              <p className="text-xs text-slate-500">
                Isi identitas sesuai KTP dan kontak aktif pelaku usaha.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Nama Pelaku Usaha <span className="text-rose-500">*</span>
              <input
                type="text"
                required
                value={form.nama_pelaku_usaha}
                onChange={(e) => setField('nama_pelaku_usaha', e.target.value)}
                placeholder="Nama lengkap sesuai KTP"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              NIK
              <input
                type="text"
                inputMode="numeric"
                maxLength={16}
                value={form.nik}
                onChange={(e) => setField('nik', e.target.value)}
                placeholder="16 digit NIK"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tempat Lahir
              <input
                type="text"
                value={form.tempat_lahir}
                onChange={(e) => setField('tempat_lahir', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Lahir
              <input
                type="date"
                value={form.tanggal_lahir}
                onChange={(e) => setField('tanggal_lahir', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Jenis Kelamin
              <select
                value={form.jenis_kelamin}
                onChange={(e) => setField('jenis_kelamin', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih jenis kelamin</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Nomor HP / WhatsApp
              <input
                type="tel"
                value={form.no_hp_wa}
                onChange={(e) => setField('no_hp_wa', e.target.value)}
                placeholder="Nomor aktif untuk dihubungi"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Email Pemilik
              <input
                type="email"
                value={form.email_pemilik}
                onChange={(e) => setField('email_pemilik', e.target.value)}
                placeholder="Email aktif"
                className={inputClass}
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Alamat sesuai KTP
            </h3>
            <label className="block text-sm font-medium text-slate-700">
              Jalan / Gang / Kampung
              <input
                type="text"
                value={form.alamat_ktp}
                onChange={(e) => setField('alamat_ktp', e.target.value)}
                placeholder="Contoh: Jalan Suryakencana"
                className={inputClass}
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="text-sm font-medium text-slate-700">
                RT
                <input
                  type="text"
                  value={form.rt_ktp}
                  onChange={(e) => setField('rt_ktp', e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                RW
                <input
                  type="text"
                  value={form.rw_ktp}
                  onChange={(e) => setField('rw_ktp', e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
            <WilayahSelector value={wilayahKtp} onChange={setWilayahKtp} compact />
          </div>
        </section>

        {/* 2. Identitas & Lokasi Usaha */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-teal-50 text-[#0F766E]">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">2. Identitas dan Lokasi Usaha</h2>
              <p className="text-xs text-slate-500">
                Informasi nama dan alamat tempat kegiatan usaha.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Nama Usaha <span className="text-rose-500">*</span>
              <input
                type="text"
                required
                value={form.nama_usaha}
                onChange={(e) => setField('nama_usaha', e.target.value)}
                placeholder="Nama usaha"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Nama Merek Usaha
              <input
                type="text"
                value={form.nama_merek_usaha}
                onChange={(e) => setField('nama_merek_usaha', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Jenis Lokasi Usaha
              <select
                value={form.jenis_lokasi_usaha}
                onChange={(e) => setField('jenis_lokasi_usaha', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih jenis lokasi usaha</option>
                <option value="Menetap">Menetap</option>
                <option value="Berpindah-pindah">Berpindah-pindah</option>
              </select>
            </label>
          </div>

          <WilayahSelector value={wilayahUsaha} onChange={setWilayahUsaha} />

          <label className="block text-sm font-medium text-slate-700">
            Jalan / Gang / Keterangan Lokasi Usaha
            <textarea
              rows={2}
              value={form.alamat_usaha}
              onChange={(e) => setField('alamat_usaha', e.target.value)}
              placeholder="Contoh: Jalan, gang, pasar, atau lokasi berjualan"
              className={inputClass}
            />
          </label>

          {form.jenis_lokasi_usaha === 'Menetap' && (
            <div className="grid grid-cols-2 gap-4">
              <label className="text-sm font-medium text-slate-700">
                RT Usaha
                <input
                  type="text"
                  value={form.rt_usaha}
                  onChange={(e) => setField('rt_usaha', e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                RW Usaha
                <input
                  type="text"
                  value={form.rw_usaha}
                  onChange={(e) => setField('rw_usaha', e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          )}

          {form.jenis_lokasi_usaha === 'Berpindah-pindah' && (
            <label className="block text-sm font-medium text-slate-700">
              Wilayah Operasi / Tempat Biasa Berjualan
              <textarea
                rows={2}
                value={form.wilayah_operasi}
                onChange={(e) => setField('wilayah_operasi', e.target.value)}
                placeholder="Contoh: Berjualan keliling di sekitar Kecamatan Sukabumi"
                className={inputClass}
              />
            </label>
          )}
        </section>

        {/* 3. Klasifikasi Usaha */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">3. Klasifikasi Usaha</h2>
            <p className="text-xs text-slate-500">
              Klasifikasi usaha mengikuti data referensi TARAPTI.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Sektor Usaha
              <select
                disabled={loadingSektor}
                value={form.sektor_usaha_id}
                onChange={(e) => {
                  const next = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    sektor_usaha_id: next,
                    jenis_usaha_id: '',
                    jenis_usaha_lainnya: '',
                    kategori_usaha_id: '',
                  }));
                }}
                className={inputClass}
              >
                <option value="">
                  {loadingSektor ? 'Memuat sektor...' : 'Pilih sektor usaha'}
                </option>
                {sektorList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Jenis Usaha
                <select
                  disabled={!form.sektor_usaha_id || loadingJenis}
                  value={form.jenis_usaha_id}
                  onChange={(e) => {
                    const next = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      jenis_usaha_id: next,
                      jenis_usaha_lainnya: next === '__lainnya__' ? prev.jenis_usaha_lainnya : '',
                      kategori_usaha_id: '',
                    }));
                  }}
                  className={inputClass}
                >
                  <option value="">
                    {!form.sektor_usaha_id
                      ? 'Pilih sektor terlebih dahulu'
                      : loadingJenis
                        ? 'Memuat jenis usaha...'
                        : 'Pilih jenis usaha'}
                  </option>
                  {jenisList.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nama}
                    </option>
                  ))}
                  {form.sektor_usaha_id && <option value="__lainnya__">Lainnya</option>}
                </select>
              </label>

              {form.jenis_usaha_id === '__lainnya__' && (
                <label className="mt-2 block text-xs font-semibold text-slate-700">
                  Tulis jenis usaha lainnya
                  <input
                    type="text"
                    value={form.jenis_usaha_lainnya}
                    onChange={(e) => setField('jenis_usaha_lainnya', e.target.value)}
                    placeholder="Tuliskan jenis usaha"
                    className={inputClass}
                  />
                </label>
              )}
            </div>

            <label className="text-sm font-medium text-slate-700">
              Kategori Usaha
              <select
                disabled={
                  !form.jenis_usaha_id ||
                  form.jenis_usaha_id === '__lainnya__' ||
                  loadingKategori
                }
                value={form.kategori_usaha_id}
                onChange={(e) => setField('kategori_usaha_id', e.target.value)}
                className={inputClass}
              >
                <option value="">
                  {form.jenis_usaha_id === '__lainnya__'
                    ? 'Tidak dipilih untuk jenis manual'
                    : !form.jenis_usaha_id
                      ? 'Pilih jenis usaha terlebih dahulu'
                      : loadingKategori
                        ? 'Memuat kategori...'
                        : 'Pilih kategori usaha'}
                </option>
                {kategoriList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Bentuk Usaha
                <select
                  value={form.bentuk_usaha}
                  onChange={(e) => {
                    const next = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      bentuk_usaha: next,
                      bentuk_usaha_lainnya: next === 'Lainnya' ? prev.bentuk_usaha_lainnya : '',
                    }));
                  }}
                  className={inputClass}
                >
                  <option value="">Pilih Bentuk Usaha</option>
                  {BENTUK_USAHA_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              {form.bentuk_usaha === 'Lainnya' && (
                <label className="mt-2 block text-xs font-semibold text-slate-700">
                  Tulis bentuk usaha lainnya
                  <input
                    type="text"
                    value={form.bentuk_usaha_lainnya}
                    onChange={(e) => setField('bentuk_usaha_lainnya', e.target.value)}
                    placeholder="Tuliskan bentuk usaha"
                    className={inputClass}
                  />
                </label>
              )}
            </div>

            <label className="text-sm font-medium text-slate-700">
              Tahun Mulai Usaha
              <input
                type="number"
                min={1900}
                max={2100}
                value={form.tahun_mulai_usaha}
                onChange={(e) => setField('tahun_mulai_usaha', e.target.value)}
                placeholder="Contoh: 2020"
                className={inputClass}
              />
            </label>
          </div>
        </section>

        {/* 4. KBLI */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              4. Klasifikasi Baku Lapangan Usaha Indonesia (KBLI)
            </h2>
            <p className="text-xs text-slate-500">
              Pilih satu atau beberapa kode KBLI yang sesuai dengan kegiatan usaha UMKM.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Versi KBLI
              <select
                value={kbliVersi}
                onChange={(e) => {
                  setKbliVersi(e.target.value);
                  setKbliQuery('');
                }}
                className={inputClass}
              >
                <option value="2025">KBLI 2025</option>
                <option value="2020">KBLI 2020</option>
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Cari Kode atau Nama Kegiatan Usaha
              <div className="relative mt-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={kbliQuery}
                  onChange={(e) => setKbliQuery(e.target.value)}
                  placeholder="Contoh: 01111 atau pertanian jagung"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-800 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
                />
              </div>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <p className="text-xs font-bold text-slate-700">Hasil Pencarian KBLI</p>
              <span className="text-[11px] text-slate-500">{kbliStatus}</span>
            </div>
            <div className="p-3 space-y-2 max-h-64 overflow-y-auto">
              {kbliLoading ? (
                <p className="text-xs text-slate-500 py-3 text-center">Mencari KBLI...</p>
              ) : kbliResults.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">
                  {kbliQuery.trim()
                    ? 'Tidak ditemukan kode KBLI yang sesuai.'
                    : 'Masukkan kode atau nama kegiatan usaha untuk mencari referensi.'}
                </p>
              ) : (
                kbliResults.map((item) => {
                  const checked = selectedKbli.some((k) => k.id_kbli === item.id_kbli);
                  return (
                    <label
                      key={item.id_kbli}
                      className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                        checked
                          ? 'border-teal-300 bg-teal-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleKbli(item)}
                        className="mt-1 h-4 w-4 accent-[#0F766E]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800">
                          {item.kode_kbli} — {item.nama_kbli}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.uraian || 'Belum ada uraian kegiatan usaha.'}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-800">KBLI yang Dipilih</h3>
              <span className="rounded-lg bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                {selectedKbli.length} kode dipilih
              </span>
            </div>
            {selectedKbli.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada kode KBLI yang dipilih.</p>
            ) : (
              <div className="space-y-2">
                {selectedKbli.map((item) => (
                  <div
                    key={item.id_kbli}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800">
                        {item.kode_kbli} — {item.nama_kbli}
                      </p>
                      <p className="text-xs text-slate-500">KBLI {item.versi_kbli}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleKbli(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 5. Status dan Pembinaan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">5. Status dan Pembinaan</h2>
            <p className="text-xs text-slate-500">
              Status pencatatan dan pembinaan UMKM oleh UPTD PLUT.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Status UMKM
              <select
                value={form.status_umkm}
                onChange={(e) => setField('status_umkm', e.target.value)}
                className={inputClass}
              >
                <option value="Aktif">Aktif</option>
                <option value="Tidak Aktif">Tidak Aktif</option>
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Status Binaan
              <select
                value={form.status_binaan}
                onChange={(e) => setField('status_binaan', e.target.value)}
                className={inputClass}
              >
                <option value="Bukan Binaan">Bukan Binaan</option>
                <option value="Binaan">Binaan</option>
              </select>
            </label>

            {form.status_binaan === 'Binaan' && (
              <>
                <label className="text-sm font-medium text-slate-700">
                  Tanggal Mulai Binaan
                  <input
                    type="date"
                    value={form.tanggal_mulai_binaan}
                    onChange={(e) => setField('tanggal_mulai_binaan', e.target.value)}
                    className={inputClass}
                  />
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Petugas Pendamping
                  <input
                    type="text"
                    value={form.petugas_pendamping}
                    onChange={(e) => setField('petugas_pendamping', e.target.value)}
                    className={inputClass}
                  />
                </label>
              </>
            )}
          </div>
        </section>

        {/* 6. Produk, Kegiatan & Pelatihan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              6. Informasi Produk, Kegiatan & Pelatihan
            </h2>
            <p className="text-xs text-slate-500">
              Gambaran produk, aktivitas utama, serta kebutuhan pelatihan usaha.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Produk yang Dihasilkan/Dijual
              <input
                type="text"
                value={form.jenis_produk}
                onChange={(e) => setField('jenis_produk', e.target.value)}
                placeholder="Contoh: makanan ringan, kerajinan, atau jasa"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Bahan Baku Utama
              <input
                type="text"
                value={form.bahan_baku_utama}
                onChange={(e) => setField('bahan_baku_utama', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Kegiatan Usaha
              <textarea
                rows={2}
                value={form.kegiatan_usaha}
                onChange={(e) => setField('kegiatan_usaha', e.target.value)}
                placeholder="Uraikan kegiatan utama usaha"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Pelatihan dan Pendampingan yang Pernah Diikuti
              <textarea
                rows={2}
                value={form.pelatihan_pernah_diikuti}
                onChange={(e) => setField('pelatihan_pernah_diikuti', e.target.value)}
                placeholder="Tuliskan pelatihan atau pendampingan yang pernah diikuti"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Pelatihan yang Ingin Diikuti untuk Pengembangan Usaha
              <textarea
                rows={2}
                value={form.pelatihan_diharapkan}
                onChange={(e) => setField('pelatihan_diharapkan', e.target.value)}
                placeholder="Tuliskan pelatihan atau pendampingan yang dibutuhkan"
                className={inputClass}
              />
            </label>
          </div>
        </section>

        {/* 7. Modal, Aset, Omzet, Tenaga Kerja */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              7. Modal, Aset, Omzet, dan Tenaga Kerja
            </h2>
            <p className="text-xs text-slate-500">
              Isian angka keuangan dalam rupiah. Kosongkan jika belum diketahui.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {(
              [
                ['modal_sendiri', 'Modal Sendiri (Rp)'],
                ['modal_utang', 'Modal Utang (Rp)'],
                ['aset_usaha', 'Aset Usaha (Rp)'],
                ['omzet_bulanan', 'Omzet Bulanan (Rp)'],
                ['omzet_tahunan', 'Omzet Tahunan (Rp)'],
              ] as const
            ).map(([k, lbl]) => (
              <label key={k} className="text-sm font-medium text-slate-700">
                {lbl}
                <input
                  type="text"
                  inputMode="numeric"
                  value={form[k]}
                  onChange={(e) => setField(k, formatInputRibuan(e.target.value))}
                  placeholder="0"
                  className={inputClass}
                />
              </label>
            ))}

            <label className="text-sm font-medium text-slate-700">
              Tenaga Kerja Laki-laki
              <input
                type="number"
                min={0}
                step={1}
                value={form.tenaga_kerja_laki_laki}
                onChange={(e) => setField('tenaga_kerja_laki_laki', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tenaga Kerja Perempuan
              <input
                type="number"
                min={0}
                step={1}
                value={form.tenaga_kerja_perempuan}
                onChange={(e) => setField('tenaga_kerja_perempuan', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Jumlah Pekerja (Otomatis)
              <input
                type="number"
                readOnly
                value={totalPekerja}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-bold text-slate-800"
              />
            </label>
          </div>
        </section>

        {/* 8. Pemasaran & Media Penjualan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              8. Pemasaran dan Media Penjualan
            </h2>
            <p className="text-xs text-slate-500">
              Informasi cara pemasaran, media sosial, dan marketplace yang digunakan.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-sm font-medium text-slate-700 md:col-span-3">
              Pemasaran
              <textarea
                rows={2}
                value={form.pemasaran}
                onChange={(e) => setField('pemasaran', e.target.value)}
                placeholder="Jelaskan cara pemasaran produk"
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Metode Penjualan
              <select
                value={form.metode_penjualan}
                onChange={(e) => setField('metode_penjualan', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih Metode Penjualan</option>
                {METODE_PENJUALAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Jangkauan Pemasaran
              <select
                value={form.jangkauan_pemasaran}
                onChange={(e) => setField('jangkauan_pemasaran', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih Jangkauan Pemasaran</option>
                {JANGKAUAN_PEMASARAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                Media Sosial
              </p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {mediaSosialMerged.map((ms) => (
                  <label key={ms} className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.media_sosial.includes(ms)}
                      onChange={() => toggleArrayField('media_sosial', ms)}
                      className="h-4 w-4 accent-[#0F4C81]"
                    />
                    <span className="truncate">{ms}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
                Marketplace
              </p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {marketplaceMerged.map((mp) => (
                  <label key={mp} className="flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.marketplace.includes(mp)}
                      onChange={() => toggleArrayField('marketplace', mp)}
                      className="h-4 w-4 accent-[#0F4C81]"
                    />
                    <span className="truncate">{mp}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 9. Sumber Pendataan dan Petugas */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">9. Sumber Pendataan dan Petugas</h2>
            <p className="text-xs text-slate-500">
              Informasi asal data dan petugas yang melakukan pendataan.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Sumber Data
              <select
                value={form.sumber_data}
                onChange={(e) => setField('sumber_data', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih sumber data</option>
                <option value="Arsip master_pelayanan">Arsip master_pelayanan</option>
                <option value="Pendataan Langsung">Pendataan Langsung</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Pendataan
              <input
                type="date"
                value={form.tanggal_pendataan}
                onChange={(e) => setField('tanggal_pendataan', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Petugas Pendata
              <input
                type="text"
                value={form.petugas_pendata}
                onChange={(e) => setField('petugas_pendata', e.target.value)}
                className={inputClass}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Instansi Perujuk
              <select
                value={form.instansi_perujuk}
                onChange={(e) => setField('instansi_perujuk', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih Instansi Perujuk</option>
                {INSTANSI_PERUJUK_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Keterangan Sumber Data
              <select
                value={form.keterangan_sumber_data}
                onChange={(e) => setField('keterangan_sumber_data', e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih Keterangan Sumber Data</option>
                {KET_SUMBER_DATA_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700 md:col-span-2">
              Keterangan Tambahan
              <textarea
                rows={2}
                value={form.keterangan}
                onChange={(e) => setField('keterangan', e.target.value)}
                className={inputClass}
              />
            </label>
          </div>
        </section>

        {/* Pelayanan pada Pendataan Ini (Create mode only) */}
        {!effectiveEditId && (
          <section className="rounded-2xl border border-sky-200 bg-sky-50/40 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-start gap-2.5">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] shrink-0">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pelayanan pada Pendataan Ini
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Catat layanan yang diberikan saat pendataan profil ini. Layanan pada kunjungan berikutnya dicatat melalui menu Input Pelayanan UMKM.
                </p>
              </div>
            </div>

            <label className="block text-sm font-semibold text-slate-700">
              Apakah layanan diberikan saat pendataan ini? <span className="text-rose-500">*</span>
              <select
                value={adaPelayanan}
                onChange={(e) => setAdaPelayanan(e.target.value as '' | 'Ya' | 'Tidak')}
                className={inputClass}
              >
                <option value="">Pilih Ya atau Tidak</option>
                <option value="Ya">Ya</option>
                <option value="Tidak">Tidak</option>
              </select>
            </label>

            {adaPelayanan === 'Ya' && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-sky-200 bg-white p-4 space-y-4"
              >
                <label className="block text-sm font-medium text-slate-700 max-w-xs">
                  Tanggal Pelayanan
                  <input
                    type="date"
                    value={pelTanggal}
                    onChange={(e) => setPelTanggal(e.target.value)}
                    className={inputClass}
                  />
                </label>

                <div>
                  <p className="text-sm font-medium text-slate-700 mb-2">Jenis Layanan</p>
                  <div className="flex flex-wrap gap-4 text-sm">
                    {(
                      [
                        ['nib', 'NIB'],
                        ['pirt', 'P-IRT'],
                        ['halal', 'Halal'],
                        ['pendampingan', 'Pendampingan'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pelServices[k]}
                          onChange={(e) =>
                            setPelServices((prev) => ({ ...prev, [k]: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#0F4C81]"
                        />
                        <span className="font-medium text-slate-800">{lbl}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <label className="block text-sm font-medium text-slate-700">
                  Keterangan Pelayanan
                  <textarea
                    rows={2}
                    value={pelKet}
                    onChange={(e) => setPelKet(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </motion.div>
            )}
          </section>
        )}

        {/* Submit Actions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Sparkles className="h-4 w-4 text-teal-600" />
            <span>Pastikan data wajib bertanda * telah diisi sebelum menyimpan.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={resetAll}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <RotateCcw className="h-4 w-4" />
              Bersihkan Formulir
            </button>
            <button
              type="submit"
              disabled={saving || role === 'tanpa'}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0F4C81] to-[#0F766E] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              {saving ? (
                <span>Menyimpan...</span>
              ) : (
                <>
                  {effectiveEditId ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                  <span>{effectiveEditId ? 'Simpan Perubahan' : 'Simpan Profil UMKM'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
