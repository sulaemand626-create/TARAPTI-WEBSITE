import { useEffect, useState } from 'react';
import { fetchWilayahOptions, WilayahLevel } from '../../lib/supabase';
import { WilayahState } from '../../lib/types';

interface WilayahSelectorProps {
  value: WilayahState;
  onChange: (next: WilayahState) => void;
  requiredLevel?: WilayahLevel | null;
  labels?: Partial<Record<WilayahLevel, string>>;
  compact?: boolean;
}

export function WilayahSelector({
  value,
  onChange,
  requiredLevel = null,
  labels,
  compact = false,
}: WilayahSelectorProps) {
  const [provList, setProvList] = useState<string[]>([]);
  const [kabList, setKabList] = useState<string[]>([]);
  const [kecList, setKecList] = useState<string[]>([]);
  const [desaList, setDesaList] = useState<string[]>([]);
  const [loading, setLoading] = useState<Partial<Record<WilayahLevel, boolean>>>({});

  useEffect(() => {
    let active = true;
    setLoading((p) => ({ ...p, provinsi: true }));
    fetchWilayahOptions('provinsi')
      .then((list) => {
        if (active) setProvList(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading((p) => ({ ...p, provinsi: false }));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!value.provinsi) {
      setKabList([]);
      return;
    }
    let active = true;
    setLoading((p) => ({ ...p, kabupaten_kota: true }));
    fetchWilayahOptions('kabupaten_kota', value.provinsi)
      .then((list) => {
        if (active) setKabList(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading((p) => ({ ...p, kabupaten_kota: false }));
      });
    return () => {
      active = false;
    };
  }, [value.provinsi]);

  useEffect(() => {
    if (!value.provinsi || !value.kabupaten_kota) {
      setKecList([]);
      return;
    }
    let active = true;
    setLoading((p) => ({ ...p, kecamatan: true }));
    fetchWilayahOptions('kecamatan', value.provinsi, value.kabupaten_kota)
      .then((list) => {
        if (active) setKecList(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading((p) => ({ ...p, kecamatan: false }));
      });
    return () => {
      active = false;
    };
  }, [value.provinsi, value.kabupaten_kota]);

  useEffect(() => {
    if (!value.provinsi || !value.kabupaten_kota || !value.kecamatan) {
      setDesaList([]);
      return;
    }
    let active = true;
    setLoading((p) => ({ ...p, desa_kelurahan: true }));
    fetchWilayahOptions(
      'desa_kelurahan',
      value.provinsi,
      value.kabupaten_kota,
      value.kecamatan
    )
      .then((list) => {
        if (active) setDesaList(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading((p) => ({ ...p, desa_kelurahan: false }));
      });
    return () => {
      active = false;
    };
  }, [value.provinsi, value.kabupaten_kota, value.kecamatan]);

  const withFallback = (list: string[], current: string) => {
    if (!current) return list;
    const match = list.some((x) => x.toLowerCase() === current.toLowerCase());
    return match ? list : [current, ...list];
  };

  const findExact = (list: string[], val: string) =>
    list.find((x) => x.toLowerCase() === val.toLowerCase()) || val;

  const selectClass =
    'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15 disabled:bg-slate-100 disabled:text-slate-400';

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${compact ? 'gap-3' : 'gap-4'}`}>
      <label className="text-sm font-medium text-slate-700">
        {labels?.provinsi || 'Provinsi'}
        {requiredLevel && ' *'}
        <select
          required={Boolean(requiredLevel)}
          value={findExact(provList, value.provinsi)}
          onChange={(e) =>
            onChange({
              provinsi: e.target.value,
              kabupaten_kota: '',
              kecamatan: '',
              desa_kelurahan: '',
            })
          }
          className={selectClass}
        >
          <option value="">
            {loading.provinsi ? 'Memuat provinsi...' : 'Pilih provinsi'}
          </option>
          {withFallback(provList, value.provinsi).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>

      <label className="text-sm font-medium text-slate-700">
        {labels?.kabupaten_kota || 'Kabupaten/Kota'}
        {(requiredLevel === 'kabupaten_kota' ||
          requiredLevel === 'kecamatan' ||
          requiredLevel === 'desa_kelurahan') &&
          ' *'}
        <select
          disabled={!value.provinsi}
          required={
            requiredLevel === 'kabupaten_kota' ||
            requiredLevel === 'kecamatan' ||
            requiredLevel === 'desa_kelurahan'
          }
          value={findExact(kabList, value.kabupaten_kota)}
          onChange={(e) =>
            onChange({
              ...value,
              kabupaten_kota: e.target.value,
              kecamatan: '',
              desa_kelurahan: '',
            })
          }
          className={selectClass}
        >
          <option value="">
            {loading.kabupaten_kota ? 'Memuat kabupaten/kota...' : 'Pilih kabupaten/kota'}
          </option>
          {withFallback(kabList, value.kabupaten_kota).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>

      <label className="text-sm font-medium text-slate-700">
        {labels?.kecamatan || 'Kecamatan'}
        {(requiredLevel === 'kecamatan' || requiredLevel === 'desa_kelurahan') && ' *'}
        <select
          disabled={!value.kabupaten_kota}
          required={
            requiredLevel === 'kecamatan' || requiredLevel === 'desa_kelurahan'
          }
          value={findExact(kecList, value.kecamatan)}
          onChange={(e) =>
            onChange({
              ...value,
              kecamatan: e.target.value,
              desa_kelurahan: '',
            })
          }
          className={selectClass}
        >
          <option value="">
            {loading.kecamatan ? 'Memuat kecamatan...' : 'Pilih kecamatan'}
          </option>
          {withFallback(kecList, value.kecamatan).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>

      <label className="text-sm font-medium text-slate-700">
        {labels?.desa_kelurahan || 'Desa/Kelurahan'}
        {requiredLevel === 'desa_kelurahan' && ' *'}
        <select
          disabled={!value.kecamatan}
          required={requiredLevel === 'desa_kelurahan'}
          value={findExact(desaList, value.desa_kelurahan)}
          onChange={(e) =>
            onChange({
              ...value,
              desa_kelurahan: e.target.value,
            })
          }
          className={selectClass}
        >
          <option value="">
            {loading.desa_kelurahan ? 'Memuat desa/kelurahan...' : 'Pilih desa/kelurahan'}
          </option>
          {withFallback(desaList, value.desa_kelurahan).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
