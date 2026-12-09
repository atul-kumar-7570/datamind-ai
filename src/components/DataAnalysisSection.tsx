import React, { useMemo, useState } from 'react';
import { Search, ArrowUpDown, AlertTriangle } from 'lucide-react';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ParsedDataset,
} from '../types/data';
import { formatCurrency, formatNumber } from '../utils/formatters';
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
      {/* Column Role Mapper */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Column Role Mapping
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Auto-detected from your headers and data types. Adjust any mapping below to recalculate totals and forecasts immediately.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Date / Period</label>
            <select
              value={roles.dateCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, dateCol: e.target.value || null })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Sales / Revenue</label>
            <select
              value={roles.salesCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, salesCol: e.target.value || null })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Expenses / Cost</label>
            <select
              value={roles.expensesCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, expensesCol: e.target.value || null })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-slate-400">
              Profit {roles.profitCol ? '' : '(Auto: Sales - Exp)'}
            </label>
            <select
              value={roles.profitCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, profitCol: e.target.value || null })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Category / Segment</label>
            <select
              value={roles.categoryCol ?? ''}
              onChange={(e) => onRolesChange({ ...roles, categoryCol: e.target.value || null })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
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
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-7">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Detected Columns & Data Types
            </h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {dataset.columns.length} columns
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                  <th className="py-2.5 pr-4">Column Name</th>
                  <th className="py-2.5 pr-4">Inferred Type</th>
                  <th className="py-2.5 pr-4 text-right">Missing</th>
                  <th className="py-2.5 text-right">Unique</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {dataset.columns.map((col) => (
                  <tr key={col.name} className="hover:bg-slate-900/50">
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{col.name}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-blue-400">{col.type}</td>
                    <td
                      className={`py-2.5 pr-4 text-right font-mono text-xs tabular-nums ${
                        col.missingCount > 0 ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    >
                      {col.missingCount}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs text-slate-400 tabular-nums">
                      {col.uniqueCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Data Quality Summary */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Data Quality & Integrity Audit
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Missing cell checks and exact duplicate record detection
          </p>

          <div className="mt-5 grid grid-cols-2 gap-4 border-b border-slate-800 pb-5">
            <div>
              <p className="text-xs text-slate-400">Missing Values</p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  analysis.quality.totalMissingCells > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {analysis.quality.totalMissingCells}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {analysis.quality.missingRatePct.toFixed(2)}% of {analysis.quality.totalCells} cells
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Duplicate Records</p>
              <p
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  analysis.quality.duplicateRowCount > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {analysis.quality.duplicateRowCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {analysis.quality.duplicateRowCount > 0
                  ? `Rows: ${analysis.quality.duplicateRowNumbers.slice(0, 5).join(', ')}${
                      analysis.quality.duplicateRowNumbers.length > 5 ? '…' : ''
                    }`
                  : 'All rows are unique'}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-slate-300">Columns with Missing Values</p>
            {analysis.quality.missingByColumn.some((m) => m.missingCount > 0) ? (
              <ul className="mt-2.5 space-y-2">
                {analysis.quality.missingByColumn
                  .filter((m) => m.missingCount > 0)
                  .map((m) => (
                    <li
                      key={m.column}
                      className="flex items-center justify-between text-xs text-slate-300"
                    >
                      <span>{m.column}</span>
                      <span className="font-mono text-amber-400 tabular-nums">
                        {m.missingCount} ({m.missingPct.toFixed(1)}%)
                      </span>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-400">
                No missing cells detected across any column.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Numeric Descriptive Statistics */}
      {analysis.numericStats.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
          <h2 className="font-display text-base font-semibold text-slate-100">
            Descriptive Numeric Statistics
          </h2>
          <p className="mt-0.5 mb-4 text-xs text-slate-400">
            Distribution metrics calculated from non-null numeric records
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                  <th className="py-2.5 pr-4">Column</th>
                  <th className="py-2.5 pr-4 text-right">Sum</th>
                  <th className="py-2.5 pr-4 text-right">Mean</th>
                  <th className="py-2.5 pr-4 text-right">Median</th>
                  <th className="py-2.5 pr-4 text-right">Std Dev</th>
                  <th className="py-2.5 pr-4 text-right">Min</th>
                  <th className="py-2.5 text-right">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {analysis.numericStats.map((s) => {
                  const fmt = currencyColumnSet.has(s.column) ? formatCurrency : formatNumber;
                  return (
                    <tr key={s.column} className="hover:bg-slate-900/50">
                      <td className="py-2.5 pr-4 font-medium text-slate-200">{s.column}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-200 tabular-nums">
                        {fmt(s.sum)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-300 tabular-nums">
                        {fmt(s.mean)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-300 tabular-nums">
                        {fmt(s.median)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {fmt(s.stdDev)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-400 tabular-nums">
                        {fmt(s.min)}
                      </td>
                      <td className="py-2.5 text-right font-mono text-xs text-slate-300 tabular-nums">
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
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Dataset Table Explorer
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              Showing {pagedRows.length} of {filteredRows.length} records
              {onlyFlagged ? ' (filtered to flagged rows)' : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search rows..."
                className="w-56 rounded-lg border border-slate-700 bg-slate-900 py-1.5 pr-3 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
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
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Flagged Only ({anomalies.totalFlaggedRows})</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-xs font-medium text-slate-400">
                <th className="px-3 py-2.5 font-mono">#</th>
                {dataset.columns.map((col) => {
                  const isNumeric = col.type === 'number' || col.type === 'currency';
                  return (
                    <th key={col.name} className={`px-3 py-2.5 ${isNumeric ? 'text-right' : ''}`}>
                      <button
                        type="button"
                        onClick={() => toggleSort(col.name)}
                        className="inline-flex items-center gap-1 hover:text-slate-200 whitespace-nowrap cursor-pointer"
                      >
                        <span>{col.name}</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-500" />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pagedRows.length > 0 ? (
                pagedRows.map(({ rowNumber, row }) => {
                  const isFlagged = anomalies.flaggedRowSet.has(rowNumber);
                  return (
                    <tr
                      key={rowNumber}
                      className={
                        isFlagged
                          ? 'bg-red-950/25 hover:bg-red-950/40'
                          : 'hover:bg-slate-900/60'
                      }
                    >
                      <td className="px-3 py-2 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {rowNumber}
                        {isFlagged && (
                          <span className="ml-1.5 text-amber-400" title="Flagged anomaly or quality issue">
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
                            } ${isMissing ? 'italic text-amber-400/80' : 'text-slate-200'}`}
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
                    className="px-4 py-8 text-center text-sm text-slate-400"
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
          <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
            <span className="tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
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
