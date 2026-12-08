import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Lock, LogIn, Mail, ShieldCheck, Building2, FileSpreadsheet } from 'lucide-react';
import { supabaseClient, safeErrorMessage } from '../../lib/supabase';
import { logoKopSukabumi } from '../../lib/constants';

export function LoginView() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMsg(
          error.message === 'Invalid login credentials'
            ? 'Email atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.'
            : safeErrorMessage(error, 'Gagal masuk ke sistem.')
        );
      }
    } catch (err) {
      setErrorMsg(safeErrorMessage(err, 'Gagal menghubungi server autentikasi.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-6 overflow-hidden bg-gradient-to-br from-[#082A49] via-[#0F4C81] to-[#0F766E]">
      {/* Subtle geometric background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -left-32 h-[480px] w-[480px] rounded-full bg-white/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-44 -right-32 h-[520px] w-[520px] rounded-full bg-amber-400/15 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl bg-white shadow-2xl overflow-hidden"
      >
        {/* Left Informational Column */}
        <div className="lg:col-span-5 bg-gradient-to-b from-[#0B3860] to-[#0F5B78] p-7 sm:p-9 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3.5">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white p-1.5 shadow-lg shrink-0">
                <img
                  src={logoKopSukabumi}
                  alt="Logo Pemerintah Kabupaten Sukabumi"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                  Kabupaten Sukabumi
                </p>
                <h2 className="text-xl font-extrabold tracking-tight">TARAPTI Admin</h2>
              </div>
            </div>

            <p className="mt-6 text-sm text-sky-100/90 leading-relaxed">
              Portal Administrasi Internal Terpadu untuk pengelolaan data UMKM, Koperasi,
              Pelayanan, Legalitas, Pelatihan, dan Kemitraan pada UPTD PLUT KUMKM.
            </p>

            <div className="mt-7 space-y-3.5">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-white/15 p-2 text-amber-300">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Basis Data Terintegrasi</p>
                  <p className="text-xs text-sky-100/80">
                    Profil UMKM, KBLI 2025, 13 modul Koperasi, dan riwayat layanan dalam satu pintu.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-white/15 p-2 text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Keamanan & Hak Akses Peran</p>
                  <p className="text-xs text-sky-100/80">
                    Pembatasan peran Admin dan Petugas, arsip sandi terenkripsi, dan catatan perubahan.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="mt-0.5 rounded-lg bg-white/15 p-2 text-sky-200">
                  <FileSpreadsheet className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold">Ekspor Excel & Cetak A4 Resmi</p>
                  <p className="text-xs text-sky-100/80">
                    Dilengkapi Kop Surat UPTD PLUT KUMKM dan preset susunan kolom kustom.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-white/15 pt-4 text-[11px] text-sky-100/75">
            Dinas Koperasi, Usaha Kecil dan Menengah · Kabupaten Sukabumi
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center bg-white">
          <div className="mb-6">
            <span className="inline-block rounded-md bg-sky-50 border border-sky-100 px-2.5 py-1 text-[11px] font-bold text-[#0F4C81] uppercase tracking-wider">
              Akses Petugas & Administrator
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
              Masuk ke Portal TARAPTI
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Gunakan email dan kata sandi akun yang telah didaftarkan admin.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@uptdplut.go.id"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/40 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-[#0F4C81] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15 transition"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/40 pl-10 pr-11 py-2.5 text-sm text-slate-900 focus:border-[#0F4C81] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {errorMsg}
              </motion.div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0F4C81] to-[#0F766E] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-[#0F4C81]/25 hover:brightness-105 active:scale-[0.99] transition disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Memverifikasi Sesi...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Masuk ke Portal
                </>
              )}
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}
