import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://kfznvqodvpmsoygucnjk.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_WIrbCWV2fp5fxvd2bzcMAw_E1pqook5';

export const supabaseClient = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

/**
 * Membaca seluruh baris secara bertahap (Supabase membatasi 1000 baris per permintaan).
 */
export async function tpSemua<T = Record<string, unknown>>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null }> | { range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null }> },
  pageSize = 1000
): Promise<{ data: T[] | null; error: { message?: string; code?: string } | null }> {
  const hasil: T[] = [];
  for (let start = 0; ; start += pageSize) {
    const queryOrPromise = buildQuery(start, start + pageSize - 1);
    const res = (
      'range' in queryOrPromise && typeof queryOrPromise.range === 'function'
        ? await queryOrPromise.range(start, start + pageSize - 1)
        : await queryOrPromise
    ) as { data: T[] | null; error: { message?: string; code?: string } | null };
    if (res.error) {
      return { data: null, error: res.error };
    }
    const rows = res.data || [];
    hasil.push(...rows);
    if (rows.length < pageSize) {
      return { data: hasil, error: null };
    }
  }
}

export type WilayahLevel =
  | 'provinsi'
  | 'kabupaten_kota'
  | 'kecamatan'
  | 'desa_kelurahan';

const wilayahCache = new Map<string, string[]>();

export async function fetchWilayahOptions(
  level: WilayahLevel,
  provinsi?: string | null,
  kabupatenKota?: string | null,
  kecamatan?: string | null
): Promise<string[]> {
  const key = [level, provinsi || '', kabupatenKota || '', kecamatan || ''].join('|');
  const cached = wilayahCache.get(key);
  if (cached) return cached;

  const { data, error } = await supabaseClient.rpc('get_wilayah_options', {
    p_level: level,
    p_provinsi: provinsi || null,
    p_kabupaten_kota: kabupatenKota || null,
    p_kecamatan: kecamatan || null,
  });

  if (error) throw error;

  const list = Array.from(
    new Set(
      ((data as Array<{ nama_wilayah?: string }> | null) || [])
        .map((d) => String(d.nama_wilayah || '').trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, 'id'));

  wilayahCache.set(key, list);
  return list;
}

let cachedDefaultWilayah: Promise<{ prov: string; kab: string }> | null = null;

export function fetchDefaultWilayah(): Promise<{ prov: string; kab: string }> {
  if (!cachedDefaultWilayah) {
    cachedDefaultWilayah = (async () => {
      try {
        const pv = await fetchWilayahOptions('provinsi');
        const prov = pv.find((x) => /jawa barat/i.test(x)) || '';
        const kb = prov ? await fetchWilayahOptions('kabupaten_kota', prov) : [];
        const kab =
          kb.find((x) => /sukabumi/i.test(x) && !/^kota/i.test(x)) ||
          kb.find((x) => /sukabumi/i.test(x)) ||
          '';
        return { prov, kab };
      } catch {
        return { prov: '', kab: '' };
      }
    })();
  }
  return cachedDefaultWilayah;
}

export function safeErrorMessage(
  err: unknown,
  fallback = 'Terjadi kesalahan pada sistem.'
): string {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}
