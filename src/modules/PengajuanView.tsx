import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Inbox,
  Link2,
  RefreshCw,
  Save,
  Search,
} from 'lucide-react';
import { supabaseClient, safeErrorMessage } from '../lib/supabase';
import { DeepLinkFilter } from '../lib/types';
import { formatTanggalIndoPanjang } from '../lib/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { DocumentPreviewModal, PreviewDocState } from '../components/ui/DocumentPreviewModal';
import { useToast } from '../components/ui/ToastProvider';

interface PengajuanRow {
  tiket: number;
  layanan: string | null;
  nama: string | null;
  usaha: string | null;
  whatsapp: string | null;
  alamat: string | null;
  nama_file: string | null;
  status: string | null;
  dibuat: string | null;
  id_umkm?: string | null;
}

const PAGE_SIZE = 15;
const STATUS_OPTIONS = ['Baru', 'Diproses', 'Selesai', 'Ditolak'];

export function PengajuanView({
  deepLinkFilter,
  onNotificationChanged,
}: {
  deepLinkFilter?: DeepLinkFilter | null;
  onNotificationChanged?: () => void;
}) {
  const { showToast } = useToast();

  const [rows, setRows] = useState<PengajuanRow[]>([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [supportsIdUmkm, setSupportsIdUmkm] = useState(true);

  // Per-card status draft and link panel
  const [statusDrafts, setStatusDrafts] = useState<Record<number, string>>({});
  const [savingStatusTicket, setSavingStatusTicket] = useState<number | null>(null);
  const [openLinkTicket, setOpenLinkTicket] = useState<number | null>(null);
  const [linkUmkmInput, setLinkUmkmInput] = useState<Record<number, string>>({});
  const [linkPreview, setLinkPreview] = useState<
    Record<number, { nama_pelaku_usaha?: string; nama_usaha?: string; kecamatan?: string } | null>
  >({});
  const [savingLinkTicket, setSavingLinkTicket] = useState<number | null>(null);

  // Safe attachment preview (replaces window.open + raw anchor blob leaks)
  const [loadingLampiranTicket, setLoadingLampiranTicket] = useState<number | null>(null);
  const [previewDoc, setPreviewDoc] = useState<PreviewDocState | null>(null);

  const loadPengajuan = useCallback(
    async (pageIdx: number, statusVal: string) => {
      setLoading(true);
      try {
        const start = pageIdx * PAGE_SIZE;
        const baseCols =
          'tiket,layanan,nama,usaha,whatsapp,alamat,nama_file,status,dibuat';

        const runQuery = async (withUmkmCol: boolean) => {
          const cols = withUmkmCol ? `${baseCols},id_umkm` : baseCols;
          let q = supabaseClient
            .from('pengajuan_tarapti')
            .select(cols)
            .order('tiket', { ascending: false })
            .range(start, start + PAGE_SIZE);
          if (statusVal) {
            q = q.eq('status', statusVal);
          }
          return await q;
        };

        let hasUmkmCol = true;
        let res = await runQuery(true);
        if (res.error) {
          hasUmkmCol = false;
          res = await runQuery(false);
        }
        if (res.error) throw res.error;

        setSupportsIdUmkm(hasUmkmCol);
        const list = (res.data as unknown as PengajuanRow[]) || [];
        setHasNext(list.length > PAGE_SIZE);
        const sliced = list.slice(0, PAGE_SIZE);
        setRows(sliced);
        setPage(pageIdx);

        const nextStatus: Record<number, string> = {};
        const nextLinks: Record<number, string> = {};
        sliced.forEach((r) => {
          nextStatus[r.tiket] = r.status || 'Baru';
          nextLinks[r.tiket] = r.id_umkm || '';
        });
        setStatusDrafts(nextStatus);
        setLinkUmkmInput(nextLinks);
      } catch (err) {
        showToast('Gagal memuat pengajuan masuk: ' + safeErrorMessage(err), 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  // Sync deep-link filter (from notification bell)
  useEffect(() => {
    if (deepLinkFilter?.key === 'pengajuan-filter') {
      const val = deepLinkFilter.value;
      setStatusFilter(val);
      loadPengajuan(0, val);
    } else {
      loadPengajuan(0, statusFilter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkFilter?.nonce]);

  const handleSaveStatus = async (tiket: number) => {
    const nextStatus = statusDrafts[tiket];
    if (!nextStatus) return;
    setSavingStatusTicket(tiket);
    try {
      const { error } = await supabaseClient
        .from('pengajuan_tarapti')
        .update({ status: nextStatus })
        .eq('tiket', tiket);
      if (error) throw error;
      showToast(`Status tiket #UPTD-PLUT-${tiket} diubah menjadi "${nextStatus}".`, 'success');
      onNotificationChanged?.();
      await loadPengajuan(page, statusFilter);
    } catch (err) {
      showToast('Gagal memperbarui status: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingStatusTicket(null);
    }
  };

  const handleLookupUmkm = async (tiket: number) => {
    const idUmkm = (linkUmkmInput[tiket] || '').trim();
    if (!idUmkm) {
      showToast('Masukkan ID UMKM yang ingin dicari.', 'warning');
      return;
    }
    try {
      const { data, error } = await supabaseClient
        .from('master_umkm')
        .select('id_umkm, nama_pelaku_usaha, nama_usaha, kecamatan')
        .eq('id_umkm', idUmkm)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        setLinkPreview((prev) => ({ ...prev, [tiket]: null }));
        showToast(`UMKM dengan ID "${idUmkm}" tidak ditemukan.`, 'warning');
        return;
      }
      setLinkPreview((prev) => ({ ...prev, [tiket]: data }));
    } catch (err) {
      showToast('Gagal memeriksa ID UMKM: ' + safeErrorMessage(err), 'error');
    }
  };

  const handleSaveLink = async (tiket: number) => {
    const idUmkm = (linkUmkmInput[tiket] || '').trim() || null;
    setSavingLinkTicket(tiket);
    try {
      const { error } = await supabaseClient
        .from('pengajuan_tarapti')
        .update({ id_umkm: idUmkm })
        .eq('tiket', tiket);
      if (error) throw error;
      showToast(
        idUmkm
          ? `Tiket #UPTD-PLUT-${tiket} dihubungkan ke profil ${idUmkm}.`
          : `Hubungan profil pada tiket #UPTD-PLUT-${tiket} dilepas.`,
        'success'
      );
      setOpenLinkTicket(null);
      await loadPengajuan(page, statusFilter);
    } catch (err) {
      showToast('Gagal menghubungkan ke profil UMKM: ' + safeErrorMessage(err), 'error');
    } finally {
      setSavingLinkTicket(null);
    }
  };

  const handleOpenLampiran = async (item: PengajuanRow, forceDownload = false) => {
    if (!item.nama_file) return;
    setLoadingLampiranTicket(item.tiket);
    try {
      const { data, error } = await supabaseClient
        .from('pengajuan_tarapti')
        .select('lampiran,mime,nama_file')
        .eq('tiket', item.tiket)
        .single();
      if (error) throw error;
      if (!data?.lampiran) {
        showToast('Lampiran file kosong.', 'warning');
        return;
      }
      const mime = data.mime || 'application/octet-stream';
      const dataUrl = `data:${mime};base64,${data.lampiran}`;
      const fileName = data.nama_file || item.nama_file || `lampiran-${item.tiket}`;

      if (forceDownload) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        setPreviewDoc({
          title: `Lampiran Pengajuan #UPTD-PLUT-${item.tiket}`,
          url: dataUrl,
          mimeType: mime,
          fileName,
        });
      }
    } catch (err) {
      showToast('Gagal membaca lampiran: ' + safeErrorMessage(err), 'error');
    } finally {
      setLoadingLampiranTicket(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengajuan Layanan Masuk"
        description="Kelola permohonan layanan online TARAPTI, perbarui status progres, periksa lampiran, dan hubungkan ke Profil UMKM."
        icon={<Inbox className="h-5 w-5" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                const v = e.target.value;
                setStatusFilter(v);
                loadPengajuan(0, v);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 focus:border-[#0F4C81] focus:outline-none"
            >
              <option value="">Semua Status</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => loadPengajuan(page, statusFilter)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-slate-200 bg-white animate-pulse p-5"
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs">
          Belum ada pengajuan yang sesuai dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((item, idx) => {
            const draftStatus = statusDrafts[item.tiket] || item.status || 'Baru';
            const linkOpen = openLinkTicket === item.tiket;
            const previewProfile = linkPreview[item.tiket];

            return (
              <motion.div
                key={item.tiket}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: Math.min(idx * 0.025, 0.18) }}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-[#0F4C81] bg-[#0F4C81]/8 px-2.5 py-1 rounded-lg">
                        UPTD-PLUT-{item.tiket}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {item.layanan || 'Layanan Umum'}
                      </span>
                      <StatusBadge value={item.status || 'Baru'} />
                      {item.id_umkm && (
                        <span className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-800">
                          Terhubung: {item.id_umkm}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-slate-800">
                      {[item.nama, item.usaha, item.whatsapp].filter(Boolean).join(' · ') || '-'}
                    </p>
                    <p className="text-xs text-slate-600">{item.alamat || '-'}</p>
                    <p className="text-[11px] text-slate-400">
                      Diajukan pada: {formatTanggalIndoPanjang(item.dibuat)}
                    </p>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={draftStatus}
                      onChange={(e) =>
                        setStatusDrafts((prev) => ({ ...prev, [item.tiket]: e.target.value }))
                      }
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={savingStatusTicket === item.tiket}
                      onClick={() => handleSaveStatus(item.tiket)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0F4C81] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3860] disabled:opacity-50 transition"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingStatusTicket === item.tiket ? 'Menyimpan...' : 'Simpan Status'}
                    </button>

                    {supportsIdUmkm && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenLinkTicket(linkOpen ? null : item.tiket)
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        Hubungkan UMKM
                      </button>
                    )}

                    {item.nama_file && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={loadingLampiranTicket === item.tiket}
                          onClick={() => handleOpenLampiran(item, false)}
                          className="inline-flex items-center gap-1 rounded-xl bg-sky-50 border border-sky-200 px-3 py-1.5 text-xs font-semibold text-[#0F4C81] hover:bg-sky-100 disabled:opacity-50 transition"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {loadingLampiranTicket === item.tiket
                            ? 'Memuat...'
                            : `Lihat (${item.nama_file})`}
                        </button>
                        <button
                          type="button"
                          disabled={loadingLampiranTicket === item.tiket}
                          onClick={() => handleOpenLampiran(item, true)}
                          className="inline-flex items-center rounded-xl border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                          title="Unduh lampiran"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {linkOpen && supportsIdUmkm && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                    <p className="text-xs font-bold text-slate-700">
                      Hubungkan Tiket dengan Profil UMKM (ID UMKM)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={linkUmkmInput[item.tiket] || ''}
                        onChange={(e) =>
                          setLinkUmkmInput((prev) => ({
                            ...prev,
                            [item.tiket]: e.target.value,
                          }))
                        }
                        placeholder="Masukkan ID UMKM..."
                        className="flex-1 min-w-[200px] max-w-xs rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => handleLookupUmkm(item.tiket)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Periksa ID
                      </button>
                      <button
                        type="button"
                        disabled={savingLinkTicket === item.tiket}
                        onClick={() => handleSaveLink(item.tiket)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0B5A54] disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingLinkTicket === item.tiket ? 'Menyimpan...' : 'Simpan Hubungan'}
                      </button>
                    </div>
                    {previewProfile && (
                      <div className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs text-slate-700">
                        Ditemukan: <b>{previewProfile.nama_usaha || '-'}</b> ·{' '}
                        {previewProfile.nama_pelaku_usaha || '-'} ({previewProfile.kecamatan || '-'})
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs sm:text-sm text-slate-600 shadow-xs">
        <span>Halaman {page + 1}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page === 0 || loading}
            onClick={() => loadPengajuan(page - 1, statusFilter)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Sebelumnya
          </button>
          <button
            type="button"
            disabled={!hasNext || loading}
            onClick={() => loadPengajuan(page + 1, statusFilter)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Berikutnya
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </div>
  );
}
