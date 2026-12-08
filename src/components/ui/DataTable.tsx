import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export interface ColumnDef<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  className?: string;
  render: (row: T, globalIndex: number) => React.ReactNode;
  filterLabel?: string;
  filterValue?: (row: T) => string;
  searchableText?: (row: T) => string;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyField: (row: T, idx: number) => string;
  loading?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  hideSearch?: boolean;
  defaultPageSize?: number;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
  extraFilters?: React.ReactNode;
}

const PAGE_SIZES = [10, 25, 50, 100];

export function DataTable<T>({
  data,
  columns,
  keyField,
  loading = false,
  searchPlaceholder = 'Cari data di tabel ini...',
  emptyMessage = 'Belum ada data yang sesuai.',
  hideSearch = false,
  defaultPageSize = 10,
  externalSearchQuery,
  onExternalSearchChange,
  extraFilters,
}: DataTableProps<T>) {
  const [internalQuery, setInternalQuery] = useState('');
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [page, setPage] = useState(1);
  const [colFilters, setColFilters] = useState<Record<string, string>>({});

  const query = externalSearchQuery !== undefined ? externalSearchQuery : internalQuery;
  const setQuery = (val: string) => {
    if (onExternalSearchChange) onExternalSearchChange(val);
    else setInternalQuery(val);
    setPage(1);
  };

  const filterColumns = useMemo(
    () => columns.filter((c) => c.filterLabel && c.filterValue),
    [columns]
  );

  const filterOptionsMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    filterColumns.forEach((col) => {
      const vals = Array.from(
        new Set(
          data
            .map((r) => String(col.filterValue?.(r) || '').trim())
            .filter((v) => v && v !== '-')
        )
      ).sort((a, b) => a.localeCompare(b, 'id'));
      map[col.key] = vals;
    });
    return map;
  }, [data, filterColumns]);

  const filteredData = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.filter((row) => {
      for (const col of filterColumns) {
        const selected = colFilters[col.key] || '';
        if (selected && String(col.filterValue?.(row) || '').trim() !== selected) {
          return false;
        }
      }
      if (!q) return true;
      return columns.some((col) => {
        if (col.searchableText) {
          return col.searchableText(row).toLowerCase().includes(q);
        }
        const val = (row as Record<string, unknown>)[col.key];
        return val != null && String(val).toLowerCase().includes(q);
      });
    });
  }, [data, query, filterColumns, colFilters, columns]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, filteredData.length);
  const visibleRows = useMemo(
    () => filteredData.slice(startIdx, endIdx),
    [filteredData, startIdx, endIdx]
  );

  const pageNumbers = useMemo(() => {
    const set = new Set(
      [1, safePage - 1, safePage, safePage + 1, totalPages].filter(
        (p) => p >= 1 && p <= totalPages
      )
    );
    return Array.from(set).sort((a, b) => a - b);
  }, [safePage, totalPages]);

  return (
    <div className="space-y-3">
      {(!hideSearch || filterColumns.length > 0 || extraFilters) && (
        <div className="flex flex-wrap items-end gap-3">
          {!hideSearch && (
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-[#0F4C81] focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
              />
            </div>
          )}

          {filterColumns.map((col) => (
            <label key={col.key} className="text-xs font-semibold text-slate-600">
              {col.filterLabel}
              <select
                value={colFilters[col.key] || ''}
                onChange={(e) => {
                  setColFilters((prev) => ({ ...prev, [col.key]: e.target.value }));
                  setPage(1);
                }}
                className="mt-1 block rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800 focus:border-[#0F4C81] focus:outline-none"
              >
                <option value="">Semua</option>
                {(filterOptionsMap[col.key] || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          ))}

          {extraFilters}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-left">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-3.5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-600 whitespace-nowrap ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  {columns.map((col) => (
                    <td key={col.key} className="px-3.5 py-3">
                      <div className="h-4 rounded bg-slate-200/80 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-sm text-slate-500"
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr
                  key={keyField(row, startIdx + idx)}
                  className="transition-colors hover:bg-[#EEF5FB]/60 even:bg-slate-50/40"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3.5 py-3 align-top text-slate-700 ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      } ${col.className || ''}`}
                    >
                      {col.render(row, startIdx + idx)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && filteredData.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs sm:text-sm text-slate-600">
          <span>
            Menampilkan <b>{startIdx + 1}</b>–<b>{endIdx}</b> dari{' '}
            <b>{filteredData.length.toLocaleString('id-ID')}</b>
            {filteredData.length !== data.length && (
              <span className="text-slate-400">
                {' '}
                (disaring dari {data.length.toLocaleString('id-ID')})
              </span>
            )}
          </span>

          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            Per halaman
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
            >
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={safePage === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Sebelumnya
            </button>

            {pageNumbers.map((p, idx) => (
              <React.Fragment key={p}>
                {idx > 0 && p - pageNumbers[idx - 1] > 1 && (
                  <span className="px-1 text-slate-400">…</span>
                )}
                <button
                  type="button"
                  onClick={() => setPage(p)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    p === safePage
                      ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              </React.Fragment>
            ))}

            <button
              type="button"
              disabled={safePage === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Berikutnya
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
