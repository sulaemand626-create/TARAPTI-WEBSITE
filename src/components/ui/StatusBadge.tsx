export function StatusBadge({
  value,
  status,
  labelOverride,
}: {
  value?: string | null | undefined;
  status?: string | null | undefined;
  labelOverride?: string;
}) {
  const raw = String(value ?? status ?? '').trim();
  if (!raw || raw === '-') {
    return <span className="text-slate-400">-</span>;
  }

  let tone = 'bg-slate-100 text-slate-700 border-slate-200';

  if (
    /^(aktif|terbit|selesai|berjalan|hadir|lengkap|terverifikasi|diverifikasi|binaan|sudah memiliki|ya)$/i.test(
      raw
    )
  ) {
    tone = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (
    /^(tidak aktif|ditolak|dibatalkan|dihentikan|tidak berlaku|terkendala|tidak hadir|gagal.*)$/i.test(
      raw
    )
  ) {
    tone = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (
    /^(proses pengajuan|direncanakan|diproses|dalam proses|belum diajukan|belum diverifikasi|menunggu verifikasi|perlu .*|belum lengkap|belum diisi|izin)$/i.test(
      raw
    )
  ) {
    tone = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (/^baru$/i.test(raw)) {
    tone = 'bg-sky-50 text-sky-700 border-sky-200';
  }

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${tone}`}
    >
      {labelOverride || raw}
    </span>
  );
}
