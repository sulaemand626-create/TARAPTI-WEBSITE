import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { motion } from 'motion/react';
import {
  Activity,
  Award,
  Building2,
  FileCheck2,
  FileBadge,
  HeartHandshake,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { supabaseClient, safeErrorMessage } from '../lib/supabase';
import { NAMA_BULAN } from '../lib/constants';
import { currentYearMonthWIB, parseTanggalPelayanan } from '../lib/formatters';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { UserRole } from '../lib/types';

interface ParsedServiceRow {
  tahun: number;
  bulan: number;
  provinsi: string;
  kabupaten_kota: string;
  kecamatan: string;
  desa_kelurahan: string;
  nib: boolean;
  pirt: boolean;
  halal: boolean;
  pendampingan: boolean;
}

interface KoperasiCounts {
  total: number | null;
  aktif: number | null;
  tidak: number | null;
  lain: number | null;
}

export function DashboardView({
  userEmail,
  role,
}: {
  userEmail: string;
  role: UserRole;
}) {
  const { year: tahunKini, month: bulanKini } = useMemo(() => currentYearMonthWIB(), []);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [rows, setRows] = useState<ParsedServiceRow[]>([]);
  const [invalidDates, setInvalidDates] = useState(0);
  const [kopCounts, setKopCounts] = useState<KoperasiCounts>({
    total: null,
    aktif: null,
    tidak: null,
    lain: null,
  });

  // Filters
  const [selTahun, setSelTahun] = useState<string>(String(tahunKini));
  const [selProv, setSelProv] = useState('');
  const [selKab, setSelKab] = useState('');
  const [selKec, setSelKec] = useState('');
  const [selDesa, setSelDesa] = useState('');
  const [selBulan, setSelBulan] = useState<number>(bulanKini);

  const chartCanvasRef = useRef<HTMLCanvasElement>(null);
  const chartInstanceRef = useRef<Chart | null>(null);

  const greetingText = useMemo(() => {
    const hour =
      Number(
        new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        }).format(new Date())
      ) % 24;
    const salam =
      hour < 11
        ? 'Selamat pagi'
        : hour < 15
          ? 'Selamat siang'
          : hour < 18
            ? 'Selamat sore'
            : 'Selamat malam';
    const localPart = userEmail.includes('@') ? userEmail.split('@')[0] : 'Pengguna';
    return `${salam}, ${localPart}!`;
  }, [userEmail]);

  const todayFullIndo = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(new Date()),
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const parsed: ParsedServiceRow[] = [];
      let badDates = 0;
      const chunkSize = 500;
      for (let start = 0; ; start += chunkSize) {
        const { data, error } = await supabaseClient
          .from('master_pelayanan')
          .select(
            'tanggal_pelayanan,provinsi,kabupaten_kota,kecamatan,desa_kelurahan,nib,p_irt,halal,pendampingan'
          )
          .order('no')
          .order('id_pelayanan')
          .range(start, start + chunkSize - 1);

        if (error) throw error;
        const batch = data || [];
        for (const item of batch) {
          const t = parseTanggalPelayanan(item.tanggal_pelayanan);
          if (!t) {
            badDates++;
            continue;
          }
          parsed.push({
            tahun: t.tahun,
            bulan: t.bulan,
            provinsi: String(item.provinsi ?? '').trim(),
            kabupaten_kota: String(item.kabupaten_kota ?? '').trim(),
            kecamatan: String(item.kecamatan ?? '').trim(),
            desa_kelurahan: String(item.desa_kelurahan ?? '').trim(),
            nib: String(item.nib ?? '').trim().toLowerCase() === 'ya',
            pirt: String(item.p_irt ?? '').trim().toLowerCase() === 'ya',
            halal: String(item.halal ?? '').trim().toLowerCase() === 'ya',
            pendampingan: String(item.pendampingan ?? '').trim().toLowerCase() === 'ya',
          });
        }
        if (batch.length < chunkSize) break;
      }
      setRows(parsed);
      setInvalidDates(badDates);
    } catch (err) {
      setErrorMsg(safeErrorMessage(err, 'Rekap pelayanan gagal dimuat.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadKoperasiCounts = useCallback(async () => {
    try {
      const T = () =>
        supabaseClient
          .from('master_koperasi')
          .select('id_koperasi', { count: 'exact', head: true });
      const [allRes, aktifRes, tidakRes] = await Promise.all([
        T(),
        T().ilike('status', 'aktif'),
        T().ilike('status', 'tidak aktif'),
      ]);
      if (allRes.error || aktifRes.error || tidakRes.error) {
        setKopCounts({ total: null, aktif: null, tidak: null, lain: null });
        return;
      }
      const total = allRes.count || 0;
      const aktif = aktifRes.count || 0;
      const tidak = tidakRes.count || 0;
      setKopCounts({
        total,
        aktif,
        tidak,
        lain: Math.max(0, total - aktif - tidak),
      });
    } catch {
      setKopCounts({ total: null, aktif: null, tidak: null, lain: null });
    }
  }, []);

  useEffect(() => {
    if (role !== 'tanpa') {
      loadData();
      loadKoperasiCounts();
    } else {
      setLoading(false);
    }
  }, [role, loadData, loadKoperasiCounts]);

  // Cascading filter options
  const tahunOptions = useMemo(() => {
    const set = new Set<number>([tahunKini]);
    rows.forEach((r) => set.add(r.tahun));
    return Array.from(set).sort((a, b) => b - a);
  }, [rows, tahunKini]);

  const rowsByTahun = useMemo(
    () =>
      selTahun === 'semua'
        ? rows
        : rows.filter((r) => String(r.tahun) === selTahun),
    [rows, selTahun]
  );

  const provOptions = useMemo(
    () =>
      Array.from(new Set(rowsByTahun.map((r) => r.provinsi).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'id')
      ),
    [rowsByTahun]
  );

  const rowsByProv = useMemo(
    () => (selProv ? rowsByTahun.filter((r) => r.provinsi === selProv) : rowsByTahun),
    [rowsByTahun, selProv]
  );

  const kabOptions = useMemo(
    () =>
      Array.from(new Set(rowsByProv.map((r) => r.kabupaten_kota).filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, 'id')
      ),
    [rowsByProv]
  );

  const rowsByKab = useMemo(
    () => (selKab ? rowsByProv.filter((r) => r.kabupaten_kota === selKab) : rowsByProv),
    [rowsByProv, selKab]
  );

  const kecOptions = useMemo(
    () =>
      Array.from(new Set(rowsByKab.map((r) => r.kecamatan).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'id')
      ),
    [rowsByKab]
  );

  const rowsByKec = useMemo(
    () => (selKec ? rowsByKab.filter((r) => r.kecamatan === selKec) : rowsByKab),
    [rowsByKab, selKec]
  );

  const desaOptions = useMemo(
    () =>
      Array.from(new Set(rowsByKec.map((r) => r.desa_kelurahan).filter(Boolean))).sort(
        (a, b) => a.localeCompare(b, 'id')
      ),
    [rowsByKec]
  );

  const filteredRows = useMemo(
    () => (selDesa ? rowsByKec.filter((r) => r.desa_kelurahan === selDesa) : rowsByKec),
    [rowsByKec, selDesa]
  );

  // Metrics & 12-month table aggregation
  const stats = useMemo(() => {
    const monthly = Array.from({ length: 12 }, (_, idx) => ({
      bulan: idx + 1,
      nama: NAMA_BULAN[idx],
      umkm: 0,
      nib: 0,
      pirt: 0,
      halal: 0,
      pendampingan: 0,
      totalLayanan: 0,
    }));

    let dalamSukabumi = 0;
    let luarSukabumi = 0;
    let tidakJelasSukabumi = 0;

    filteredRows.forEach((r) => {
      const m = monthly[r.bulan - 1];
      if (m) {
        m.umkm++;
        if (r.nib) m.nib++;
        if (r.pirt) m.pirt++;
        if (r.halal) m.halal++;
        if (r.pendampingan) m.pendampingan++;
        m.totalLayanan +=
          Number(r.nib) + Number(r.pirt) + Number(r.halal) + Number(r.pendampingan);
      }

      const kab = r.kabupaten_kota.toLowerCase().replace(/\s+/g, ' ');
      if (kab === 'kabupaten sukabumi') dalamSukabumi++;
      else if (kab === '' || kab === 'sukabumi') tidakJelasSukabumi++;
      else luarSukabumi++;
    });

    const totalPeriod = monthly.reduce(
      (acc, m) => ({
        umkm: acc.umkm + m.umkm,
        nib: acc.nib + m.nib,
        pirt: acc.pirt + m.pirt,
        halal: acc.halal + m.halal,
        pendampingan: acc.pendampingan + m.pendampingan,
        totalLayanan: acc.totalLayanan + m.totalLayanan,
      }),
      { umkm: 0, nib: 0, pirt: 0, halal: 0, pendampingan: 0, totalLayanan: 0 }
    );

    const monthRow = monthly[selBulan - 1] || monthly[0];

    const accum = monthly
      .slice(0, selBulan)
      .reduce(
        (acc, m) => ({
          umkm: acc.umkm + m.umkm,
          nib: acc.nib + m.nib,
          pirt: acc.pirt + m.pirt,
          halal: acc.halal + m.halal,
          pendampingan: acc.pendampingan + m.pendampingan,
          totalLayanan: acc.totalLayanan + m.totalLayanan,
        }),
        { umkm: 0, nib: 0, pirt: 0, halal: 0, pendampingan: 0, totalLayanan: 0 }
      );

    return {
      monthly,
      totalPeriod,
      monthRow,
      accum,
      dalamSukabumi,
      luarSukabumi,
      tidakJelasSukabumi,
    };
  }, [filteredRows, selBulan]);

  // Render Chart.js
  useEffect(() => {
    const canvas = chartCanvasRef.current;
    if (!canvas) return;
    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    chartInstanceRef.current = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: NAMA_BULAN.map((b) => b.slice(0, 3)),
        datasets: [
          {
            label: 'NIB',
            data: stats.monthly.map((m) => m.nib),
            backgroundColor: '#2563EB',
            borderRadius: 5,
          },
          {
            label: 'P-IRT',
            data: stats.monthly.map((m) => m.pirt),
            backgroundColor: '#D97706',
            borderRadius: 5,
          },
          {
            label: 'Halal',
            data: stats.monthly.map((m) => m.halal),
            backgroundColor: '#059669',
            borderRadius: 5,
          },
          {
            label: 'Pendampingan',
            data: stats.monthly.map((m) => m.pendampingan),
            backgroundColor: '#7C3AED',
            borderRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { usePointStyle: true, boxWidth: 8, padding: 14 },
          },
        },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      },
    });

    return () => {
      chartInstanceRef.current?.destroy();
    };
  }, [stats.monthly]);

  const kpiCards = [
    {
      label: 'Total Catatan Pelayanan',
      value: stats.totalPeriod.umkm,
      note: 'Jumlah UMKM pada periode & wilayah terpilih',
      icon: <Activity className="h-5 w-5 text-[#0F4C81]" />,
      accent: 'bg-[#0F4C81]/10',
    },
    {
      label: 'Total Layanan Diberikan',
      value: stats.totalPeriod.totalLayanan,
      note: 'Akumulasi NIB, P-IRT, Halal & Pendampingan',
      icon: <TrendingUp className="h-5 w-5 text-[#0F766E]" />,
      accent: 'bg-[#0F766E]/10',
    },
    {
      label: 'Penerbitan NIB',
      value: stats.totalPeriod.nib,
      note: 'Nomor Induk Berusaha',
      icon: <FileBadge className="h-5 w-5 text-blue-600" />,
      accent: 'bg-blue-50',
    },
    {
      label: 'P-IRT',
      value: stats.totalPeriod.pirt,
      note: 'Sertifikasi Pangan Industri Rumah Tangga',
      icon: <FileCheck2 className="h-5 w-5 text-amber-600" />,
      accent: 'bg-amber-50',
    },
    {
      label: 'Sertifikat Halal',
      value: stats.totalPeriod.halal,
      note: 'Fasilitasi Sertifikasi Halal',
      icon: <Award className="h-5 w-5 text-emerald-600" />,
      accent: 'bg-emerald-50',
    },
    {
      label: 'Pendampingan',
      value: stats.totalPeriod.pendampingan,
      note: 'Konsultasi & Pendampingan Usaha',
      icon: <HeartHandshake className="h-5 w-5 text-violet-600" />,
      accent: 'bg-violet-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Atmospheric Hero Greeting Banner */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0B3860] via-[#0F4C81] to-[#0F766E] p-6 sm:p-7 text-white shadow-lg shadow-[#0F4C81]/15"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-amber-400/20 blur-2xl"
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {greetingText}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-sky-100/90">
              {todayFullIndo} · Portal Administrasi UPTD PLUT KUMKM Kabupaten Sukabumi
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              loadData();
              loadKoperasiCounts();
            }}
            className="inline-flex items-center gap-2 self-start sm:self-auto rounded-xl border border-white/25 bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25 transition disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang Data
          </button>
        </div>
      </motion.div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-800">Filter Rekap Pelayanan UMKM</h2>
          <p className="text-xs text-slate-500">
            {errorMsg ? (
              <span className="text-rose-600 font-medium">{errorMsg}</span>
            ) : loading ? (
              'Mengambil data pelayanan dari Supabase...'
            ) : (
              <>
                {filteredRows.length.toLocaleString('id-ID')} catatan sesuai filter
                {invalidDates > 0 && ` (${invalidDates} tanggal tidak terbaca)`}
              </>
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Tahun
            <select
              value={selTahun}
              onChange={(e) => {
                setSelTahun(e.target.value);
                setSelProv('');
                setSelKab('');
                setSelKec('');
                setSelDesa('');
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              {tahunOptions.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
              <option value="semua">Semua Tahun</option>
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Provinsi
            <select
              value={selProv}
              onChange={(e) => {
                setSelProv(e.target.value);
                setSelKab('');
                setSelKec('');
                setSelDesa('');
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              <option value="">Semua</option>
              {provOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Kabupaten/Kota
            <select
              value={selKab}
              onChange={(e) => {
                setSelKab(e.target.value);
                setSelKec('');
                setSelDesa('');
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              <option value="">Semua</option>
              {kabOptions.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Kecamatan
            <select
              value={selKec}
              onChange={(e) => {
                setSelKec(e.target.value);
                setSelDesa('');
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              <option value="">Semua</option>
              {kecOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Desa/Kelurahan
            <select
              value={selDesa}
              onChange={(e) => setSelDesa(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              <option value="">Semua</option>
              {desaOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-slate-600">
            Fokus Bulan Akumulasi
            <select
              value={selBulan}
              onChange={(e) => setSelBulan(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              {NAMA_BULAN.map((nama, idx) => (
                <option key={nama} value={idx + 1}>
                  {nama}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card, idx) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.04 }}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-md hover:border-slate-300 transition"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">
                  <AnimatedNumber value={card.value} />
                </p>
              </div>
              <div className={`grid h-10 w-10 place-items-center rounded-xl ${card.accent}`}>
                {card.icon}
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-500">{card.note}</p>
          </motion.div>
        ))}
      </div>

      {/* Sukabumi Region Split + Focus Month Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Sebaran Wilayah Pelayanan
          </h3>
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-emerald-50/70 px-3.5 py-2.5 border border-emerald-100">
              <span className="font-medium text-emerald-900">Kabupaten Sukabumi</span>
              <span className="font-extrabold text-emerald-700 tabular-nums">
                <AnimatedNumber value={stats.dalamSukabumi} />
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-sky-50/70 px-3.5 py-2.5 border border-sky-100">
              <span className="font-medium text-sky-900">Luar Kabupaten Sukabumi</span>
              <span className="font-extrabold text-sky-700 tabular-nums">
                <AnimatedNumber value={stats.luarSukabumi} />
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-amber-50/70 px-3.5 py-2.5 border border-amber-100">
              <span className="font-medium text-amber-900">Kabupaten Belum Jelas</span>
              <span className="font-extrabold text-amber-700 tabular-nums">
                <AnimatedNumber value={stats.tidakJelasSukabumi} />
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Ringkasan Bulan {NAMA_BULAN[selBulan - 1]} &amp; Akumulasi s/d {NAMA_BULAN[selBulan - 1]}
            </h3>
            <span className="text-xs font-semibold text-[#0F4C81]">
              Tahun {selTahun === 'semua' ? 'Semua' : selTahun}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase text-slate-600">
                  <th className="px-3 py-2.5">Periode</th>
                  <th className="px-3 py-2.5 text-right">UMKM</th>
                  <th className="px-3 py-2.5 text-right">NIB</th>
                  <th className="px-3 py-2.5 text-right">P-IRT</th>
                  <th className="px-3 py-2.5 text-right">Halal</th>
                  <th className="px-3 py-2.5 text-right">Pendampingan</th>
                  <th className="px-3 py-2.5 text-right">Total Layanan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr>
                  <td className="px-3 py-2.5 font-semibold text-slate-800">
                    Bulan {NAMA_BULAN[selBulan - 1]}
                  </td>
                  <td className="px-3 py-2.5 text-right">{stats.monthRow.umkm}</td>
                  <td className="px-3 py-2.5 text-right">{stats.monthRow.nib}</td>
                  <td className="px-3 py-2.5 text-right">{stats.monthRow.pirt}</td>
                  <td className="px-3 py-2.5 text-right">{stats.monthRow.halal}</td>
                  <td className="px-3 py-2.5 text-right">{stats.monthRow.pendampingan}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#0F4C81]">
                    {stats.monthRow.totalLayanan}
                  </td>
                </tr>
                <tr className="bg-sky-50/40">
                  <td className="px-3 py-2.5 font-semibold text-slate-800">
                    Akumulasi Jan – {NAMA_BULAN[selBulan - 1]}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold">{stats.accum.umkm}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{stats.accum.nib}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{stats.accum.pirt}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">{stats.accum.halal}</td>
                  <td className="px-3 py-2.5 text-right font-semibold">
                    {stats.accum.pendampingan}
                  </td>
                  <td className="px-3 py-2.5 text-right font-extrabold text-[#0F766E]">
                    {stats.accum.totalLayanan}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Chart + 12-Month Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Grafik Pelayanan Bulanan ({selTahun === 'semua' ? 'Semua Tahun' : selTahun})
          </h3>
          <p className="text-xs text-slate-500">
            Perbandingan layanan NIB, P-IRT, Sertifikat Halal, dan Pendampingan sepanjang tahun
          </p>
        </div>

        <div className="h-72 w-full">
          <canvas ref={chartCanvasRef} />
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase text-slate-600">
                <th className="px-3.5 py-2.5">Bulan</th>
                <th className="px-3.5 py-2.5 text-right">UMKM</th>
                <th className="px-3.5 py-2.5 text-right">NIB</th>
                <th className="px-3.5 py-2.5 text-right">P-IRT</th>
                <th className="px-3.5 py-2.5 text-right">Halal</th>
                <th className="px-3.5 py-2.5 text-right">Pendampingan</th>
                <th className="px-3.5 py-2.5 text-right">Total Layanan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {stats.monthly.map((m) => (
                <tr
                  key={m.bulan}
                  className={
                    m.bulan === selBulan
                      ? 'bg-[#0F4C81]/6 font-semibold'
                      : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="px-3.5 py-2 text-slate-800">{m.nama}</td>
                  <td className="px-3.5 py-2 text-right">{m.umkm}</td>
                  <td className="px-3.5 py-2 text-right">{m.nib}</td>
                  <td className="px-3.5 py-2 text-right">{m.pirt}</td>
                  <td className="px-3.5 py-2 text-right">{m.halal}</td>
                  <td className="px-3.5 py-2 text-right">{m.pendampingan}</td>
                  <td className="px-3.5 py-2 text-right font-bold text-[#0F4C81]">
                    {m.totalLayanan}
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-extrabold text-slate-900">
                <td className="px-3.5 py-2.5">TOTAL</td>
                <td className="px-3.5 py-2.5 text-right">{stats.totalPeriod.umkm}</td>
                <td className="px-3.5 py-2.5 text-right">{stats.totalPeriod.nib}</td>
                <td className="px-3.5 py-2.5 text-right">{stats.totalPeriod.pirt}</td>
                <td className="px-3.5 py-2.5 text-right">{stats.totalPeriod.halal}</td>
                <td className="px-3.5 py-2.5 text-right">{stats.totalPeriod.pendampingan}</td>
                <td className="px-3.5 py-2.5 text-right text-[#0F766E]">
                  {stats.totalPeriod.totalLayanan}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Koperasi Summary Cards */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Building2 className="h-5 w-5 text-[#0F4C81]" />
          <div>
            <h3 className="text-base font-bold text-slate-900">Ringkasan Data Koperasi</h3>
            <p className="text-xs text-slate-500">
              Statistik status koperasi terdaftar di Kabupaten Sukabumi
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-[11px] font-bold uppercase text-slate-500">Total Koperasi</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
              <AnimatedNumber value={kopCounts.total} />
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <p className="text-[11px] font-bold uppercase text-emerald-700 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> Koperasi Aktif
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-emerald-800">
              <AnimatedNumber value={kopCounts.aktif} />
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <p className="text-[11px] font-bold uppercase text-rose-700">Tidak Aktif</p>
            <p className="mt-1.5 text-2xl font-extrabold text-rose-800">
              <AnimatedNumber value={kopCounts.tidak} />
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
            <p className="text-[11px] font-bold uppercase text-amber-800">Status Lainnya</p>
            <p className="mt-1.5 text-2xl font-extrabold text-amber-900">
              <AnimatedNumber value={kopCounts.lain} />
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
