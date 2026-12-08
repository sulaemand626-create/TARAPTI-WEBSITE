import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { supabaseClient, tpSemua, safeErrorMessage } from '../lib/supabase';
import { formatTanggalID, formatTanggalInput, todayWIB } from '../lib/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable, ColumnDef } from '../components/ui/DataTable';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SearchableSelect } from '../components/ui/SearchableSelect';
import { useToast } from '../components/ui/ToastProvider';
import { useDialog } from '../components/ui/DialogProvider';

interface AkunRow {
  id_akun: string;
  id_umkm: string;
  nama_layanan: string | null;
  username: string | null;
  email_terdaftar: string | null;
  no_hp_terdaftar: string | null;
  status_akun: string | null;
  tanggal_pembuatan: string | null;
  petugas_pendamping: string | null;
  keterangan: string | null;
  created_at?: string;
  master_umkm?: {
    nama_pelaku_usaha: string | null;
    nama_usaha: string | null;
    kecamatan: string | null;
    desa_kelurahan: string | null;
  } | null;
}

interface UmkmChoice {
  id_umkm: string;
  nama_pelaku_usaha: string | null;
  nama_usaha: string | null;
  kecamatan: string | null;
}

const LAYANAN_SUGGESTIONS = [
  'OSS RBA (NIB)',
  'SIHALAL (BPJPH)',
  'SPP-IRT (Dinkes)',
  'e-Registration BPOM',
  'PDKI DJKI (Merek / HKI)',
  'NIB & OSS',
  'Lainnya',
];

const STATUS_AKUN_OPTIONS = ['Aktif', 'Perlu Verifikasi', 'Terkendala', 'Nonaktif'];

export function ArsipAkunView() {
  const { showToast } = useToast();
  const { confirmAction } = useDialog();

  const [rows, setRows] = useState<AkunRow[]>([]);
  const [umkmList, setUmkmList] = useState<UmkmChoice[]>([]);
  const [loading, setLoading] = useState(true);

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [idUmkm, setIdUmkm] = useState('');
  const [namaLayanan, setNamaLayanan] = useState('');
  const [username, setUsername] = useState('');
  const [emailTerdaftar, setEmailTerdaftar] = useState('');
  const [noHpTerdaftar, setNoHpTerdaftar] = useState('');
  const [statusAkun, setStatusAkun] = useState('Aktif');
  const [tanggalPembuatan, setTanggalPembuatan] = useState(() => todayWIB());
  const [petugasPendamping, setPetugasPendamping] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [password, setPassword] = useState('');
  const [showInputPass, setShowInputPass] = useState(false);
  const [saving, setSaving] = useState(false);

  // Detail & Decrypt Modal
  const [detailRow, setDetailRow] = useState<AkunRow | null>(null);
  const [decryptedPassword, setDecryptedPassword] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data, error }, { data: umkmData, error: umkmErr }] = await Promise.all([
        tpSemua<AkunRow>((from, to) =>
          supabaseClient
            .from('umkm_akun_layanan')
            .select(
              '*, master_umkm (nama_pelaku_usaha, nama_usaha, kecamatan, desa_kelurahan)'
            )
            .order('created_at', { ascending: false })
            .range(from, to)
        ),
        tpSemua<UmkmChoice>((from, to) =>
          supabaseClient
            .from('master_umkm')
            .select('id_umkm, nama_pelaku_usaha, nama_usaha, kecamatan')
            .order('nama_usaha', { ascending: true })
            .range(from, to)
        ),
      ]);
      if (error) throw error;
      if (umkmErr) throw umkmErr;
      setRows(data || []);
      setUmkmList(umkmData || []);
    } catch (err) {
      showToast('Gagal memuat arsip akun layanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const umkmSelectOptions = useMemo(
    () =>
      umkmList.map((u) => ({
        value: u.id_umkm,
        label: `${u.nama_usaha || 'Tanpa Nama Usaha'} — ${u.nama_pelaku_usaha || '-'}`,
        sublabel: `${u.id_umkm} · ${u.kecamatan || '-'}`,
      })),
    [umkmList]
  );

  const openCreate = () => {
    setEditingId(null);
    setIdUmkm('');
    setNamaLayanan('');
    setUsername('');
    setEmailTerdaftar('');
    setNoHpTerdaftar('');
    setStatusAkun('Aktif');
    setTanggalPembuatan(todayWIB());
    setPetugasPendamping('');
    setKeterangan('');
    setPassword('');
    setShowInputPass(false);
    setFormOpen(true);
  };

  const openEdit = (r: AkunRow) => {
    setEditingId(r.id_akun);
    setIdUmkm(r.id_umkm || '');
    setNamaLayanan(r.nama_layanan || '');
    setUsername(r.username || '');
    setEmailTerdaftar(r.email_terdaftar || '');
    setNoHpTerdaftar(r.no_hp_terdaftar || '');
    setStatusAkun(r.status_akun || 'Aktif');
    setTanggalPembuatan(formatTanggalInput(r.tanggal_pembuatan) || '');
    setPetugasPendamping(r.petugas_pendamping || '');
    setKeterangan(r.keterangan || '');
    setPassword('');
    setShowInputPass(false);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!idUmkm || !namaLayanan.trim()) {
      showToast('UMKM dan Nama Layanan wajib diisi.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        id_umkm: idUmkm,
        nama_layanan: namaLayanan.trim(),
        username: username.trim() || null,
        email_terdaftar: emailTerdaftar.trim() || null,
        no_hp_terdaftar: noHpTerdaftar.trim() || null,
        status_akun: statusAkun || 'Aktif',
        tanggal_pembuatan: tanggalPembuatan || null,
        petugas_pendamping: petugasPendamping.trim() || null,
        keterangan: keterangan.trim() || null,
        updated_at: new Date().toISOString(),
      };

      const isEdit = Boolean(editingId);
      const { data: savedRow, error: saveErr } = editingId
        ? await supabaseClient
            .from('umkm_akun_layanan')
            .update(payload)
            .eq('id_akun', editingId)
            .select('id_akun')
            .single()
        : await supabaseClient
            .from('umkm_akun_layanan')
            .insert(payload)
            .select('id_akun')
            .single();

      if (saveErr) throw saveErr;

      if (password.trim()) {
        const { data: encData, error: encErr } = await supabaseClient.functions.invoke(
          'clever-service',
          {
            body: {
              action: 'encrypt',
              id_akun: savedRow.id_akun,
              password: password.trim(),
            },
          }
        );

        if (encErr || !encData?.success) {
          if (!isEdit && savedRow?.id_akun) {
            await supabaseClient
              .from('umkm_akun_layanan')
              .delete()
              .eq('id_akun', savedRow.id_akun);
          }
          throw new Error(
            encErr?.message ||
              encData?.error ||
              'Gagal mengenkripsi dan menyimpan password.'
          );
        }
      }

      showToast(
        isEdit ? 'Arsip akun layanan berhasil diperbarui.' : 'Arsip akun layanan berhasil disimpan.',
        'success'
      );
      setFormOpen(false);
      await loadData();
    } catch (err) {
      showToast('Gagal menyimpan akun layanan: ' + safeErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDecrypt = async (row: AkunRow) => {
    if (decryptedPassword !== null) {
      setDecryptedPassword(null);
      return;
    }
    setDecrypting(true);
    try {
      const { data, error } = await supabaseClient.functions.invoke('clever-service', {
        body: { action: 'decrypt', id_akun: row.id_akun },
      });
      if (error || !data?.success) {
        throw new Error(error?.message || data?.error || 'Gagal mendekripsi password.');
      }
      setDecryptedPassword(data.password ?? '(Kosong)');
    } catch (err) {
      showToast('Gagal membuka password: ' + safeErrorMessage(err), 'error');
    } finally {
      setDecrypting(false);
    }
  };

  const handleDelete = async (row: AkunRow) => {
    const ok = await confirmAction({
      title: 'Hapus Arsip Akun Layanan',
      message: `UMKM: ${row.master_umkm?.nama_usaha || row.id_umkm}\nLayanan: ${row.nama_layanan || '-'}\nUsername: ${row.username || '-'}\n\nData akun beserta kredensial terenkripsi akan dihapus permanen.`,
      confirmLabel: 'Hapus Akun',
      danger: true,
    });
    if (!ok) return;

    try {
      const { error } = await supabaseClient
        .from('umkm_akun_layanan')
        .delete()
        .eq('id_akun', row.id_akun);
      if (error) throw error;
      showToast('Arsip akun layanan berhasil dihapus.', 'success');
      if (detailRow?.id_akun === row.id_akun) setDetailRow(null);
      await loadData();
    } catch (err) {
      showToast('Gagal menghapus akun layanan: ' + safeErrorMessage(err), 'error');
    }
  };

  const columns: ColumnDef<AkunRow>[] = useMemo(
    () => [
      {
        key: 'no',
        header: 'No',
        render: (_, idx) => <span className="font-mono text-xs text-slate-500">{idx + 1}</span>,
      },
      {
        key: 'umkm',
        header: 'UMKM',
        searchableText: (r) =>
          `${r.master_umkm?.nama_usaha || ''} ${r.master_umkm?.nama_pelaku_usaha || ''} ${r.id_umkm}`,
        render: (r) => (
          <div>
            <p className="font-semibold text-slate-900">{r.master_umkm?.nama_usaha || '-'}</p>
            <p className="text-xs text-slate-500">
              {r.master_umkm?.nama_pelaku_usaha || '-'} · {r.master_umkm?.kecamatan || '-'}
            </p>
          </div>
        ),
      },
      {
        key: 'nama_layanan',
        header: 'Layanan',
        filterLabel: 'Layanan',
        filterValue: (r) => r.nama_layanan || '',
        searchableText: (r) => r.nama_layanan || '',
        render: (r) => <span className="font-bold text-[#0F4C81]">{r.nama_layanan || '-'}</span>,
      },
      {
        key: 'kredensial',
        header: 'Akun Terdaftar',
        searchableText: (r) =>
          `${r.username || ''} ${r.email_terdaftar || ''} ${r.no_hp_terdaftar || ''}`,
        render: (r) => (
          <div className="text-xs space-y-0.5">
            <p className="font-mono text-slate-800">{r.username || r.email_terdaftar || '-'}</p>
            {r.email_terdaftar && r.username && (
              <p className="text-slate-500">{r.email_terdaftar}</p>
            )}
            {r.no_hp_terdaftar && <p className="text-slate-500">{r.no_hp_terdaftar}</p>}
          </div>
        ),
      },
      {
        key: 'status_akun',
        header: 'Status',
        filterLabel: 'Status',
        filterValue: (r) => r.status_akun || '',
        render: (r) => <StatusBadge value={r.status_akun} />,
      },
      {
        key: 'aksi',
        header: 'Aksi',
        render: (r) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDetailRow(r);
                setDecryptedPassword(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition"
            >
              <Eye className="h-3.5 w-3.5" />
              Detail & Sandi
            </button>
            <button
              type="button"
              onClick={() => openEdit(r)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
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
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Arsip Akun Layanan UMKM"
        description="Brankas terenkripsi untuk menyimpan akun OSS RBA, SIHALAL, SPP-IRT, BPOM, dan layanan digital UMKM binaan."
        icon={<KeyRound className="h-5 w-5" />}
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
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#0B3860] transition"
            >
              <Plus className="h-4 w-4" />
              Tambah Arsip Akun
            </button>
          </div>
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <DataTable
          data={rows}
          columns={columns}
          keyField={(r) => r.id_akun}
          loading={loading}
          searchPlaceholder="Cari nama UMKM, layanan, username, email, atau nomor HP..."
          emptyMessage="Belum ada arsip akun layanan yang tersimpan."
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Arsip Akun Layanan' : 'Tambah Arsip Akun Layanan'}
        subtitle="Password dienkripsi di server Edge Function sebelum disimpan."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Pilih Profil UMKM <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              options={umkmSelectOptions}
              value={idUmkm}
              onChange={setIdUmkm}
              placeholder="Cari nama usaha atau pelaku usaha..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700">
              Nama Layanan <span className="text-rose-500">*</span>
              <input
                type="text"
                required
                list="arsip-layanan-list"
                value={namaLayanan}
                onChange={(e) => setNamaLayanan(e.target.value)}
                placeholder="Contoh: OSS RBA (NIB)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <datalist id="arsip-layanan-list">
                {LAYANAN_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Status Akun
              <select
                value={statusAkun}
                onChange={(e) => setStatusAkun(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {STATUS_AKUN_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Username
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Email Terdaftar
              <input
                type="email"
                value={emailTerdaftar}
                onChange={(e) => setEmailTerdaftar(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              No. HP Terdaftar
              <input
                type="tel"
                value={noHpTerdaftar}
                onChange={(e) => setNoHpTerdaftar(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Tanggal Pembuatan
              <input
                type="date"
                value={tanggalPembuatan}
                onChange={(e) => setTanggalPembuatan(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Petugas Pendamping
              <input
                type="text"
                value={petugasPendamping}
                onChange={(e) => setPetugasPendamping(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5">
            <label className="block text-sm font-semibold text-slate-800">
              Password Akun {editingId && <span className="text-xs font-normal text-slate-500">(Kosongkan jika tidak diubah)</span>}
            </label>
            <div className="relative">
              <input
                type={showInputPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingId ? 'Biarkan kosong jika tidak berubah' : 'Masukkan password'}
                className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-10 py-2 text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => setShowInputPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showInputPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            Keterangan
            <textarea
              rows={2}
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 py-2 text-sm font-bold text-white hover:bg-[#0B3860] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Akun'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail & Password Decrypt Modal */}
      <Modal
        open={Boolean(detailRow)}
        onClose={() => {
          setDetailRow(null);
          setDecryptedPassword(null);
        }}
        title="Detail Arsip Akun Layanan"
        subtitle={
          detailRow
            ? `${detailRow.master_umkm?.nama_usaha || '-'} · ${detailRow.nama_layanan || '-'}`
            : ''
        }
        maxWidthClass="max-w-xl"
        footer={
          <button
            type="button"
            onClick={() => {
              setDetailRow(null);
              setDecryptedPassword(null);
            }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Tutup
          </button>
        }
      >
        {detailRow && (
          <div className="space-y-4">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {[
                ['Nama Usaha', detailRow.master_umkm?.nama_usaha || '-'],
                ['Pelaku Usaha', detailRow.master_umkm?.nama_pelaku_usaha || '-'],
                ['Nama Layanan', detailRow.nama_layanan || '-'],
                ['Status Akun', <StatusBadge key="s" value={detailRow.status_akun} />],
                ['Username', detailRow.username || '-'],
                ['Email Terdaftar', detailRow.email_terdaftar || '-'],
                ['No. HP Terdaftar', detailRow.no_hp_terdaftar || '-'],
                ['Tanggal Pembuatan', formatTanggalID(detailRow.tanggal_pembuatan)],
                ['Petugas Pendamping', detailRow.petugas_pendamping || '-'],
                ['Keterangan', detailRow.keterangan || '-'],
              ].map(([lbl, val]) => (
                <div key={String(lbl)} className="grid grid-cols-1 sm:grid-cols-3 gap-1 px-4 py-2.5 text-sm">
                  <span className="font-medium text-slate-500">{lbl}</span>
                  <span className="sm:col-span-2 text-slate-800 break-words">{val}</span>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-amber-700 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-amber-900">Kredensial Password</p>
                  <p className="font-mono text-sm font-bold text-slate-900 select-all">
                    {decryptedPassword !== null ? decryptedPassword : '••••••••••••'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={decrypting}
                onClick={() => handleToggleDecrypt(detailRow)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 transition"
              >
                {decryptedPassword !== null ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Sembunyikan
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    {decrypting ? 'Membuka...' : 'Lihat Password'}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
