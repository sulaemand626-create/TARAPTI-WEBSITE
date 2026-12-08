import type ExcelJS from 'exceljs';
import { blokKop, logoKopSukabumi } from './constants';

export const formatAngkaID = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

export function todayWIB(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(
    new Date()
  );
}

export function currentYearMonthWIB(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === 'year')?.value || new Date().getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value || new Date().getMonth() + 1);
  return { year, month };
}

export function shiftDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatTanggalID(tanggal: string | null | undefined): string {
  if (!tanggal) return '-';
  const s = String(tanggal).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[1]}/${dmy[2]}/${dmy[3]}`;
  return s;
}

export function formatTanggalInput(tanggal: string | null | undefined): string {
  if (!tanggal) return '';
  const s = String(tanggal).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return '';
}

export function formatTanggalIndoPanjang(tanggal: string | null | undefined): string {
  if (!tanggal) return '-';
  const d = new Date(tanggal);
  if (Number.isNaN(d.getTime())) return formatTanggalID(tanggal);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

export function parseTanggalPelayanan(
  val: string | null | undefined
): { tahun: number; bulan: number } | null {
  if (!val) return null;
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const tahun = Number(iso[1]);
    const bulan = Number(iso[2]);
    if (tahun > 1900 && bulan >= 1 && bulan <= 12) return { tahun, bulan };
  }
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const tahun = Number(dmy[3]);
    const bulan = Number(dmy[2]);
    if (tahun > 1900 && bulan >= 1 && bulan <= 12) return { tahun, bulan };
  }
  return null;
}

export function formatRupiahDisplay(val: unknown): string {
  if (val === null || val === undefined || val === '') return '-';
  const num = Number(String(val).replace(/[^\d.-]/g, ''));
  if (!Number.isFinite(num)) return String(val);
  return 'Rp ' + formatAngkaID.format(num);
}

export function formatInputRibuan(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return formatAngkaID.format(Number(digits));
}

export function parseInputRibuan(val: string): number | null {
  const digits = String(val || '').replace(/\D/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

export function terbilang(nilai: number): string {
  const n = Math.floor(Math.abs(Number(nilai) || 0));
  if (n === 0) return 'Nol';
  const huruf = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  const rekursif = (x: number): string => {
    if (x < 12) return huruf[x];
    if (x < 20) return `${rekursif(x - 10)} Belas`;
    if (x < 100) return `${rekursif(Math.floor(x / 10))} Puluh ${rekursif(x % 10)}`.trim();
    if (x < 200) return `Seratus ${rekursif(x - 100)}`.trim();
    if (x < 1000) return `${rekursif(Math.floor(x / 100))} Ratus ${rekursif(x % 100)}`.trim();
    if (x < 2000) return `Seribu ${rekursif(x - 1000)}`.trim();
    if (x < 1000000)
      return `${rekursif(Math.floor(x / 1000))} Ribu ${rekursif(x % 1000)}`.trim();
    if (x < 1000000000)
      return `${rekursif(Math.floor(x / 1000000))} Juta ${rekursif(x % 1000000)}`.trim();
    if (x < 1000000000000)
      return `${rekursif(Math.floor(x / 1000000000))} Miliar ${rekursif(x % 1000000000)}`.trim();
    return `${rekursif(Math.floor(x / 1000000000000))} Triliun ${rekursif(x % 1000000000000)}`.trim();
  };
  return rekursif(n).replace(/\s+/g, ' ').trim();
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function escapeHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Mencetak dokumen HTML A4 menggunakan iframe tersembunyi tanpa window.open
 * agar aman dari blokir popup dan kompatibel di dalam iframe preview.
 */
export function printHtmlA4(htmlContent: string): void {
  const existing = document.getElementById('tp-print-iframe');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'tp-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.srcdoc = htmlContent;

  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        // Fallback jika iframe print dibatasi browser
      }
      setTimeout(() => {
        iframe.remove();
      }, 2000);
    }, 250);
  };

  document.body.appendChild(iframe);
}

export function buildKopSuratHtml(): string {
  return `
    <div style="display:flex;align-items:center;gap:16px;border-bottom:3px double #0F172A;padding-bottom:12px;margin-bottom:18px;">
      <img src="${logoKopSukabumi}" alt="Logo Kabupaten Sukabumi" style="width:68px;height:85px;object-fit:contain;flex-shrink:0;" />
      <div style="flex:1;text-align:center;line-height:1.35;">
        <div style="font-size:14px;font-weight:800;letter-spacing:0.03em;">PEMERINTAH KABUPATEN SUKABUMI</div>
        <div style="font-size:12px;font-weight:700;">DINAS KOPERASI, USAHA KECIL DAN MENENGAH</div>
        <div style="font-size:14px;font-weight:800;">UPTD PUSAT LAYANAN USAHA TERPADU-KUMKM</div>
        <div style="font-size:10px;color:#334155;">Jl. Perintis Kemerdekaan Komplek Pusbang Da’i Desa Sukamulya-Cikembar</div>
        <div style="font-size:10px;color:#334155;">uptdplutkumkmkabsukabumi@gmail.com · Sukabumi 43157</div>
      </div>
    </div>
  `;
}

export function applyKopSuratExcel(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  colCount: number,
  judulLaporan: string,
  subBaris: string[] = []
): number {
  const safeCols = Math.max(4, colCount);
  const mergeRow = (
    rowIdx: number,
    text: string,
    font: Partial<ExcelJS.Font>,
    height: number
  ) => {
    ws.mergeCells(rowIdx, 1, rowIdx, safeCols);
    const cell = ws.getCell(rowIdx, 1);
    cell.value = text;
    cell.font = { name: 'Arial', ...font };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    ws.getRow(rowIdx).height = height;
  };

  blokKop.forEach(([teks, ukuran, tebal], idx) => {
    mergeRow(idx + 1, teks, { size: ukuran, bold: tebal }, ukuran + 6);
  });

  ws.getRow(6).eachCell({ includeEmpty: true }, (c) => {
    c.border = { bottom: { style: 'double', color: { argb: 'FF0F172A' } } };
  });

  const imgId = workbook.addImage({
    base64: logoKopSukabumi,
    extension: 'png',
  });
  ws.addImage(imgId, {
    tl: { col: 0.15, row: 0.15 },
    ext: { width: 70, height: 88 },
  });

  let nextRow = 8;
  mergeRow(nextRow, judulLaporan, { bold: true, size: 13 }, 24);
  nextRow++;

  subBaris.forEach((line) => {
    mergeRow(nextRow, line, { size: 10, color: { argb: 'FF475569' } }, 18);
    nextRow++;
  });

  return nextRow + 1;
}

export function sanitizeSearch(q: string): string {
  return q.trim().replace(/[\\%_,()*]/g, ' ');
}

export function buildPelayananId(tanggal: string): {
  id_pelayanan: string;
  no: string;
  tahun: string;
  bulan: string;
  update_terakhir: string;
} {
  const [tahun, bulan] = tanggal.split('-');
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const kodeUnik = Math.random().toString(36).substring(2, 8).toUpperCase();
  return {
    no: Date.now().toString() + kodeUnik,
    id_pelayanan: `PEL-${tahun}${bulan}-${hh}${min}${ss}-${kodeUnik}`,
    tahun,
    bulan,
    update_terakhir: `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`,
  };
}
