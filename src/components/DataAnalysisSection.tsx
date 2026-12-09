import React, { useMemo, useState } from 'react';
import { Search, ArrowUpDown, AlertTriangle, FileSpreadsheet, Layers, CheckCircle2, ShieldCheck } from 'lucide-react';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ParsedDataset,
} from '../types/data';
import { formatBytes, formatCurrency, formatNumber } from '../utils/formatters';
import { parseNumericValue } from '../utils/fileParser';

interface DataAnalysisSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  onRolesChange: (roles: ColumnRoles) => void;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
}

export const DataAnalysisSection: React.FC<DataAnalysisSectionProps> = ({
  dataset,
  roles,
  onRolesChange,
  analysis,
  anomalies,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const numericColumns = dataset.columns.filter((c) => c.type === 'number' || c.type === 'currency');
  const categoricalColumns = dataset.columns.filter((c) => c.type === 'category');
  const dateColumns = dataset.columns.filter((c) => c.type === 'date' || c.type === 'text' || c.type === 'category');
  const categoryColumns = dataset.columns.filter((c) => c.type === 'category' || c.type === 'text');

  const currencyColumnSet = useMemo(
    () =>
      new Set(
        dataset.columns
          .filter(
            (c) =>
              c.type === 'currency' ||
              c.name === roles.salesCol ||
              c.name === roles.expensesCol ||
              c.name === roles.profitCol
          )
          .map((c) => c.name)
      ),
    [dataset.columns, roles.salesCol, roles.expensesCol, roles.profitCol]
  );

  const indexedRows = useMemo(
    () => dataset.rows.map((row, idx) => ({ rowNumber: idx + 1, row })),
    [dataset.rows]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = indexedRows;
    if (onlyFlagged) {
      list = list.filter((item) => anomalies.flaggedRowSet.has(item.rowNumber));
    }
    if (q) {
      list = list.filter((item) =>
        Object.values(item.row).some((val) => val !== null && String(val).toLowerCase().includes(q))
      );
    }
    if (sortCol) {
      list = [...list].sort((a, b) => {
        const va = a.row[sortCol];
        const vb = b.row[sortCol];
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        const na = Number(String(va).replace(/[₹$€£¥,\s%]/g, ''));
        const nb = Number(String(vb).replace(/[₹$€£¥,\s%]/g, ''));
        if (!Number.isNaN(na) && !Number.isNaN(nb)) {
          return sortAsc ? na - nb : nb - na;
        }
        return sortAsc
          ? String(va).localeCompare(String(vb))
          : String(vb).localeCompare(String(va));
      });
    }
    return list;
  }, [indexedRows, onlyFlagged, anomalies.flaggedRowSet, searchQuery, sortCol, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (colName: string) => {
    if (sortCol === colName) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(colName);
      setSortAsc(true);
    }
    setPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Profiling Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="dm-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Dataset &amp; Size</p>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/12 text-blue-500">
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 truncate font-mono text-sm font-semibold text-[var(--text-primary)]" title={dataset.fileName}>
            {dataset.fileName}
          </p>
          <p className="mt-1 font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {formatBytes(dataset.fileSizeBytes)} · {dataset.fileType.toUpperCase()}
          </p>
        </div>

        <div className="dm-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Shape &amp; Schema</p>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-500">
              <Layers className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {formatNumber(analysis.quality.totalRows, 0)} rows · {analysis.quality.totalColumns} cols
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {numericColumns.length} numerical · {categoricalColumns.length} categorical
          </p>
        </div>

        <div className="dm-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Completeness</p>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-500">
              <CheckCircle2 className="h-3.5 w-3.5" />
            </span>
          </div>
          <p className="mt-2.5 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
            {(100 - analysis.quality.missingRatePct).toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {analysis.quality.totalMissingCells} missing across {analysis.quality.totalCells} cells
          </p>
        </div>

        <div className="dm-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--text-secondary)]">Quality Indicator</p>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/12 text-violet-500">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
          </div>
          <p
            className={`mt-2.5 font-mono text-xl font-bold tabular-nums ${
              analysis.qualityScore >= 85
                ? 'text-emerald-500'
                : analysis.qualityScore >= 65
                  ? 'text-amber-500'
                  : 'text-red-500'
            }`}
          >
            {analysis.qualityScore} / 100
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {analysis.quality.duplicateRowCount} duplicate records detected
          </p>
        </div>
      </div>

      {/* Column Role Mapper */}
      <div className="dm-card p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Column Role Mapping
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Auto-detected from your headers and data types. Adjust any mapping below to recalculate totals and forecasts immediately.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Date / Period</label>
            <select
              value={roles.dateCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, dateCol: e.target.value || null })}
              className="dm-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="">None</option>
              {dateColumns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Sales / Revenue</label>
            <select
              value={roles.salesCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, salesCol: e.target.value || null })}
              className="dm-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="">None</option>
              {numericColumns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Expenses / Cost</label>
            <select
              value={roles.expensesCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, expensesCol: e.target.value || null })}
              className="dm-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="">None</option>
              {numericColumns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Profit {roles.profitCol ? '' : '(Auto: Sales - Exp)'}
            </label>
            <select
              value={roles.profitCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, profitCol: e.target.value || null })}
              className="dm-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Compute (Sales - Expenses)</option>
              {numericColumns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Category / Segment</label>
            <select
              value={roles.categoryCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, categoryCol: e.target.value || null })}
              className="dm-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="">None</option>
              {categoryColumns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Schema & Quality Audit */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dm-card p-6 lg:col-span-7">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Detected Columns & Sample Values
            </h2>
            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {dataset.columns.length} columns
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-4">Column Name</th>
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4 text-right">Missing</th>
                  <th className="py-2.5 pr-4 text-right">Unique</th>
                  <th className="py-2.5">Samples</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {dataset.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-[var(--bg-elevated)]/60">
                    <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">{col.name}</td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded bg-blue-500/10 px-2 py-0.5 font-mono text-[11px] text-blue-500">
                        {col.type}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono text-xs tabular-nums ${
                        col.missingCount > 0 ? 'text-amber-500' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {col.missingCount}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                      {col.uniqueCount}
                    </td>
                    <td className="py-2.5 max-w-[200px] truncate font-mono text-[11px] text-[var(--text-muted)]">
                      {col.sampleValues.join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Data Quality Summary */}
        <div className="dm-card p-6 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Data Quality & Integrity Audit
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Missing cell checks and exact duplicate record detection
          </p>

          <div className="mt-5 grid grid-cols-2 gap-4 border-b border-[var(--border-subtle)] pb-5">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Missing Values</p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  analysis.quality.totalMissingCells > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                {analysis.quality.totalMissingCells}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                {analysis.quality.missingRatePct.toFixed(2)}% of {analysis.quality.totalCells} cells
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Duplicate Records</p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  analysis.quality.duplicateRowCount > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                {analysis.quality.duplicateRowCount}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {analysis.quality.duplicateRowCount > 0
                  ? `Rows: ${analysis.quality.duplicateRowNumbers.slice(0, 5).join(', ')}${
                      analysis.quality.duplicateRowNumbers.length > 5 ? '…' : ''
                    }`
                  : 'All rows are unique'}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-[var(--text-primary)]">Columns with Missing Values</p>
            {analysis.quality.missingByColumn.some((m) => m.missingCount > 0) ? (
              <ul className="mt-2.5 space-y-2">
                {analysis.quality.missingByColumn
                  .filter((m) => m.missingCount > 0)
                  .map((m) => (
                    <li
                      key={m.column}
                      className="flex items-center justify-between text-xs text-[var(--text-secondary)]"
                    >
                      <span>{m.column}</span>
                      <span className="font-mono text-amber-500 tabular-nums">
                        {m.missingCount} ({m.missingPct.toFixed(1)}%)
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                No missing cells detected across any column.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Numeric Descriptive Statistics */}
      {analysis.numericStats.length > 0 && (
        <div className="dm-card p-6">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Descriptive Numeric Statistics
          </h2>
          <p className="mt-0.5 mb-4 text-xs text-[var(--text-secondary)]">
            Distribution metrics calculated from non-null numeric records
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-4">Column</th>
                  <th className="py-2.5 pr-4 text-right">Sum</th>
                  <th className="py-2.5 pr-4 text-right">Mean</th>
                  <th className="py-2.5 pr-4 text-right">Median</th>
                  <th className="py-2.5 pr-4 text-right">Std Dev</th>
                  <th className="py-2.5 pr-4 text-right">Min</th>
                  <th className="py-2.5 text-right">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {analysis.numericStats.map((s) => {
                  const fmt = currencyColumnSet.has(s.column) ? formatCurrency : formatNumber;
                  return (
                    <tr key={s.column} className="hover:bg-[var(--bg-elevated)]/60">
                      <td className="py-2.5 pr-4 font-medium text-[var(--text-primary)]">{s.column}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
                        {fmt(s.sum)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {fmt(s.mean)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {fmt(s.median)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {fmt(s.stdDev)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {fmt(s.min)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                        {fmt(s.max)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Interactive Dataset Table */}
      <div className="dm-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Dataset Table Explorer
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
              Showing {pagedRows.length} of {filteredRows.length} records
              {onlyFlagged ? ' (filtered to flagged rows)' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search rows..."
                className="dm-input w-56 rounded-lg py-1.5 pr-3 pl-9 text-sm placeholder:text-[var(--text-muted)]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setOnlyFlagged(!onlyFlagged);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyFlagged
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-500'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Flagged Only ({anomalies.totalFlaggedRows})</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-secondary)]">
                <th className="px-3 py-2.5 font-mono">#</th>
                {dataset.columns.map((col) => {
                  const isNumeric = col.type === 'number' || col.type === 'currency';
                  return (
                    <th key={col.name} className={`px-3 py-2.5 ${isNumeric ? 'text-right' : ''}`}>
                      <button
                        type="button"
                        onClick={() => toggleSort(col.name)}
                        className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                      >
                        <span>{col.name}</span>
                        <ArrowUpDown className="h-3 w-3 text-[var(--text-muted)]" />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {pagedRows.length > 0 ? (
                pagedRows.map(({ rowNumber, row }) => {
                  const isFlagged = anomalies.flaggedRowSet.has(rowNumber);
                  return (
                    <tr
                      key={rowNumber}
                      className={
                        isFlagged
                          ? 'bg-red-500/8 hover:bg-red-500/12'
                          : 'hover:bg-[var(--bg-elevated)]/60'
                      }
                    >
                      <td className="px-3 py-2 font-mono text-xs text-[var(--text-muted)] tabular-nums whitespace-nowrap">
                        {rowNumber}
                        {isFlagged && (
                          <span className="ml-1.5 text-amber-500" title="Flagged anomaly or quality issue">
                            !
                          </span>
                        )}
                      </td>
                      {dataset.columns.map((col) => {
                        const val = row[col.name];
                        const isNumeric = col.type === 'number' || col.type === 'currency';
                        const isMissing = val === null || val === undefined || String(val).trim() === '';
                        const parsedNum = !isMissing && isNumeric ? parseNumericValue(val) : null;
                        const displayVal = isMissing
                          ? 'Missing'
                          : parsedNum !== null
                            ? currencyColumnSet.has(col.name)
                              ? formatCurrency(parsedNum)
                              : formatNumber(parsedNum)
                            : String(val);

                        return (
                          <td
                            key={col.name}
                            className={`px-3 py-2 whitespace-nowrap ${
                              isNumeric ? 'text-right font-mono text-xs tabular-nums' : 'text-xs'
                            } ${isMissing ? 'italic text-amber-500' : 'text-[var(--text-primary)]'}`}
                          >
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={dataset.columns.length + 1}
                    className="px-4 py-8 text-center text-sm text-[var(--text-muted)]"
                  >
                    No rows match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="dm-btn-secondary rounded-lg px-3 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="dm-btn-secondary rounded-lg px-3 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
