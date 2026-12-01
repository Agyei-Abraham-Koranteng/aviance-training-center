import React, { useMemo, useState } from 'react';
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Download,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button, Card, EmptyState, Input, Pagination, SkeletonBlock, cn } from './Primitives.tsx';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  accessor: (row: T) => React.ReactNode;
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  align?: 'left' | 'right';
  className?: string;
  hideOnMobileSummary?: boolean;
  defaultHidden?: boolean;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string | number;
  isLoading?: boolean;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  filterControls?: React.ReactNode;
  exportFilename?: string;
  selectable?: boolean;
  bulkActions?: (selectedIds: Array<string | number>, clearSelection: () => void) => React.ReactNode;
  emptyIcon?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  defaultPageSize?: number;
  mobileCardTitle?: (row: T) => React.ReactNode;
  mobileCardSubtitle?: (row: T) => React.ReactNode;
  mobileCardActions?: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  isLoading = false,
  searchPlaceholder = 'Search records...',
  searchFilter,
  filterControls,
  exportFilename,
  selectable = false,
  bulkActions,
  emptyIcon,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search query or filters.',
  defaultPageSize = 10,
  mobileCardTitle,
  mobileCardSubtitle,
  mobileCardActions,
}: DataTableProps<T>) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key))
  );
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Array<string | number>>([]);
  const [expandedCards, setExpandedCards] = useState<Set<string | number>>(new Set());

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.has(c.key)),
    [columns, hiddenCols]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      if (searchFilter) return searchFilter(row, q);
      return columns.some((col) => {
        const val = col.sortValue ? col.sortValue(row) : col.exportValue ? col.exportValue(row) : '';
        return String(val || '').toLowerCase().includes(q);
      });
    });
  }, [rows, search, searchFilter, columns]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      return sortDir === 'asc'
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return copy;
  }, [filtered, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize]
  );

  const toggleSort = (col: DataTableColumn<T>) => {
    if (!col.sortValue) return;
    if (sortKey !== col.key) {
      setSortKey(col.key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey(null);
    }
  };

  const toggleCol = (key: string) => {
    setHiddenCols((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (visibleColumns.length > 1) next.add(key);
      return next;
    });
  };

  const handleExportCsv = () => {
    const exportCols = visibleColumns.filter((c) => c.exportValue || c.sortValue);
    const header = exportCols.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');
    const body = sorted
      .map((row) =>
        exportCols
          .map((c) => {
            const raw = c.exportValue ? c.exportValue(row) : c.sortValue ? c.sortValue(row) : '';
            return `"${String(raw ?? '').replace(/"/g, '""')}"`;
          })
          .join(',')
      )
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportFilename || 'aviance-export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const allPageSelected =
    pageRows.length > 0 && pageRows.every((r) => selectedIds.includes(getRowId(r)));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      const pageIds = new Set(pageRows.map(getRowId));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const next = new Set(selectedIds);
      pageRows.forEach((r) => next.add(getRowId(r)));
      setSelectedIds(Array.from(next));
    }
  };

  const toggleRow = (id: string | number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <SkeletonBlock className="h-11 w-full" />
        <SkeletonBlock className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="pl-10"
              aria-label={searchPlaceholder}
            />
          </div>
          {filterControls}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectable && selectedIds.length > 0 && bulkActions && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#284898]/8 border border-[#284898]/20 text-xs">
              <span className="font-semibold text-[var(--aviance-blue)] tabular-nums">{selectedIds.length} selected</span>
              {bulkActions(selectedIds, () => setSelectedIds([]))}
            </div>
          )}

          {/* Column Visibility */}
          <div className="relative hidden md:block">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setColMenuOpen((v) => !v)}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Columns</span>
            </Button>
            {colMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-xl z-40 p-2 space-y-1">
                <p className="px-2 py-1 text-[11px] font-semibold text-slate-500 uppercase">Visible Columns</p>
                {columns.map((c) => (
                  <label
                    key={c.key}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={!hiddenCols.has(c.key)}
                      onChange={() => toggleCol(c.key)}
                    />
                    <span className="text-[var(--aviance-navy)] truncate">{c.header}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {exportFilename && sorted.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </Button>
          )}

          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Rows per page"
            className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-600 font-medium hidden sm:block"
          >
            <option value={10}>10 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
          </select>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={emptyIcon || <Search className="w-6 h-6" />}
          title={emptyTitle}
          description={emptyDescription}
        />
      ) : (
        <Card className="overflow-hidden">
          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto max-h-[65vh]">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-[var(--aviance-bg)] text-xs text-slate-500 border-b border-slate-200 sticky top-0 z-10">
                <tr>
                  {selectable && (
                    <th className="w-10 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectAllPage}
                        aria-label="Select all rows on page"
                      />
                    </th>
                  )}
                  {visibleColumns.map((col) => (
                    <th
                      key={col.key}
                      className={cn(
                        'px-5 py-3 font-semibold whitespace-nowrap select-none',
                        col.align === 'right' && 'text-right',
                        col.sortValue && 'cursor-pointer hover:text-[var(--aviance-navy)]'
                      )}
                      onClick={() => toggleSort(col)}
                    >
                      <span className={cn('inline-flex items-center gap-1.5', col.align === 'right' && 'flex-row-reverse')}>
                        <span>{col.header}</span>
                        {col.sortValue && (
                          <span className="text-slate-400">
                            {sortKey === col.key ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-[var(--aviance-blue)]" />
                              ) : (
                                <ArrowDown className="w-3.5 h-3.5 text-[var(--aviance-blue)]" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 opacity-60" />
                            )}
                          </span>
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((row) => {
                  const id = getRowId(row);
                  const checked = selectedIds.includes(id);
                  return (
                    <tr key={id} className={cn('hover:bg-[#F5F8FC]/70 transition-colors', checked && 'bg-[#00B0D8]/5')}>
                      {selectable && (
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleRow(id)}
                            aria-label="Select row"
                          />
                        </td>
                      )}
                      {visibleColumns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'px-5 py-3.5 align-middle',
                            col.align === 'right' && 'text-right',
                            col.className
                          )}
                        >
                          {col.accessor(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Record Cards (<768px) */}
          <div className="md:hidden divide-y divide-slate-100">
            {pageRows.map((row) => {
              const id = getRowId(row);
              const isExpanded = expandedCards.has(id);
              const summaryCols = visibleColumns.filter((c) => !c.hideOnMobileSummary).slice(0, 3);
              const extraCols = visibleColumns.filter((c) => !summaryCols.includes(c));
              return (
                <div key={id} className="p-4 space-y-2.5 bg-white">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      {mobileCardTitle ? (
                        <div className="font-semibold text-sm text-[var(--aviance-navy)]">{mobileCardTitle(row)}</div>
                      ) : (
                        <div className="font-semibold text-sm text-[var(--aviance-navy)]">{visibleColumns[0]?.accessor(row)}</div>
                      )}
                      {mobileCardSubtitle && <div className="text-xs text-slate-500">{mobileCardSubtitle(row)}</div>}
                    </div>
                    {selectable && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(id)}
                        onChange={() => toggleRow(id)}
                        className="mt-1 h-4 w-4"
                        aria-label="Select record"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    {summaryCols.slice(mobileCardTitle ? 0 : 1).map((col) => (
                      <div key={col.key} className="min-w-0">
                        <span className="text-[11px] text-slate-400 block">{col.header}</span>
                        <div className="text-[var(--aviance-navy)] font-medium truncate">{col.accessor(row)}</div>
                      </div>
                    ))}
                  </div>

                  {isExpanded && extraCols.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 grid grid-cols-1 gap-2 text-xs">
                      {extraCols.map((col) => (
                        <div key={col.key} className="flex items-start justify-between gap-3">
                          <span className="text-slate-500 shrink-0">{col.header}</span>
                          <div className="text-right text-[var(--aviance-navy)]">{col.accessor(row)}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {(extraCols.length > 0 || mobileCardActions) && (
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                      {extraCols.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setExpandedCards((prev) => {
                              const next = new Set(prev);
                              if (next.has(id)) next.delete(id);
                              else next.add(id);
                              return next;
                            });
                          }}
                          className="text-xs font-semibold text-[var(--aviance-blue)] inline-flex items-center gap-1 py-1"
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          <span>{isExpanded ? 'Less details' : 'More details'}</span>
                        </button>
                      ) : (
                        <span />
                      )}
                      {mobileCardActions && <div className="flex flex-wrap gap-2">{mobileCardActions(row)}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={sorted.length}
            pageSize={pageSize}
            onPageChange={setPage}
          />
        </Card>
      )}
    </div>
  );
}
