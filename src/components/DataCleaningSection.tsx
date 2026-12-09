import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Undo2,
  RotateCcw,
  Check,
  Eye,
  Download,
  AlertCircle,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import type {
  CleaningOperation,
  CleaningPreviewResult,
  DatasetAnalysis,
  MissingValueStrategy,
  ParsedDataset,
  TargetCastType,
} from '../types/data';
import { generateCleaningSuggestions, previewCleaningOperation } from '../utils/dataCleaner';
import { exportDatasetCsv, exportDatasetExcel } from '../utils/exportUtils';

interface DataCleaningSectionProps {
  dataset: ParsedDataset;
  analysis: DatasetAnalysis;
  isModified: boolean;
  canUndo: boolean;
  onApplyCleaned: (nextDataset: ParsedDataset, summary: string) => void;
  onUndo: () => void;
  onResetOriginal: () => void;
}

export const DataCleaningSection: React.FC<DataCleaningSectionProps> = ({
  dataset,
  analysis,
  isModified,
  canUndo,
  onApplyCleaned,
  onUndo,
  onResetOriginal,
}) => {
  const columns = dataset.columns.map((c) => c.name);
  const [selectedCol, setSelectedCol] = useState<string>(columns[0] ?? '');
  const [missingStrategy, setMissingStrategy] = useState<MissingValueStrategy>('fill_median');
  const [customFill, setCustomFill] = useState<string>('');
  const [castCol, setCastCol] = useState<string>(columns[0] ?? '');
  const [targetType, setTargetType] = useState<TargetCastType>('number');

  const [preview, setPreview] = useState<CleaningPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  const effectiveMissingCol = columns.includes(selectedCol) ? selectedCol : columns[0] ?? '';
  const effectiveCastCol = columns.includes(castCol) ? castCol : columns[0] ?? '';

  const suggestions = useMemo(
    () => generateCleaningSuggestions(dataset, analysis),
    [dataset, analysis]
  );

  const runPreview = (op: CleaningOperation) => {
    setError(null);
    setAppliedBanner(null);
    try {
      const res = previewCleaningOperation(dataset, op);
      setPreview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview cleaning operation.');
      setPreview(null);
    }
  };

  const handleConfirmApply = () => {
    if (!preview) return;
    onApplyCleaned(preview.nextDataset, preview.summary);
    setAppliedBanner(preview.summary);
    setPreview(null);
  };

  return (
    <div className="space-y-6">
      {/* Header & Preservation Bar */}
      <div className="dm-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-500">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Smart Data Cleaning Workspace
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Original dataset is always preserved. Preview every change before applying, undo steps, or download cleaned data.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canUndo}
              onClick={() => {
                onUndo();
                setPreview(null);
              }}
              className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={!isModified}
              onClick={() => {
                onResetOriginal();
                setPreview(null);
                setAppliedBanner('Restored original uploaded dataset.');
              }}
              className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to Original</span>
            </button>
            <button
              type="button"
              onClick={() => exportDatasetCsv(dataset, isModified ? 'cleaned' : 'dataset')}
              className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </button>
            <button
              type="button"
              onClick={() => exportDatasetExcel(dataset, analysis)}
              className="dm-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Excel</span>
            </button>
          </div>
        </div>

        {appliedBanner && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-500">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{appliedBanner}</span>
          </div>
        )}
        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Auto-Detected Cleaning Suggestions */}
      <div className="dm-card p-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Detected Quality Issues & Cleaning Suggestions
          </h2>
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {suggestions.length} suggestion(s)
          </span>
        </div>

        {suggestions.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 text-xs text-emerald-500">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              No missing cells, duplicate rows, or type inconsistencies detected. Your dataset is clean!
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {suggestions.map((sug) => (
              <div
                key={sug.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
              >
                <div>
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      sug.severity === 'high'
                        ? 'bg-red-500/15 text-red-400'
                        : sug.severity === 'medium'
                          ? 'bg-amber-500/15 text-amber-500'
                          : 'bg-blue-500/15 text-blue-500'
                    }`}
                  >
                    {sug.severity}
                  </span>
                  <p className="mt-1.5 text-xs font-semibold text-[var(--text-primary)]">{sug.title}</p>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{sug.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => runPreview(sug.operation)}
                  className="shrink-0 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-500 hover:bg-blue-500/20 cursor-pointer"
                >
                  Preview
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Manual Operations Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Handle Missing Values */}
        <div className="dm-card p-5">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Handle Missing Values
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Impute empty cells or drop incomplete rows for a column.
          </p>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Column</label>
              <select
                value={effectiveMissingCol}
                onChange={(e) => setSelectedCol(e.target.value)}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Strategy</label>
              <select
                value={missingStrategy}
                onChange={(e) => setMissingStrategy(e.target.value as MissingValueStrategy)}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="fill_median">Fill with Median (numeric)</option>
                <option value="fill_mean">Fill with Mean (numeric)</option>
                <option value="fill_mode">Fill with Most Frequent (mode)</option>
                <option value="fill_zero">Fill with 0</option>
                <option value="fill_custom">Fill with Custom Value</option>
                <option value="drop_rows">Drop Rows with Missing Value</option>
              </select>
            </div>
            {missingStrategy === 'fill_custom' && (
              <input
                type="text"
                value={customFill}
                onChange={(e) => setCustomFill(e.target.value)}
                placeholder="Enter replacement value..."
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              />
            )}
            <button
              type="button"
              onClick={() =>
                runPreview({
                  kind: 'handle_missing',
                  column: effectiveMissingCol,
                  strategy: missingStrategy,
                  customValue: customFill,
                })
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview Missing Value Fix</span>
            </button>
          </div>
        </div>

        {/* Remove Duplicates */}
        <div className="dm-card flex flex-col justify-between p-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Duplicate Row Removal
            </h3>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Detects exact row-level duplicates across all {dataset.columns.length} columns.
            </p>
            <div className="mt-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
              <p className="text-xs text-[var(--text-secondary)]">Duplicates Currently Detected</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
                {analysis.quality.duplicateRowCount}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={analysis.quality.duplicateRowCount === 0}
            onClick={() => runPreview({ kind: 'remove_duplicates' })}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Preview Deduplication</span>
          </button>
        </div>

        {/* Convert Data Types */}
        <div className="dm-card p-5">
          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Convert Column Data Type
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Standardize messy string values into numeric, ISO date, boolean, or text format.
          </p>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Column</label>
              <select
                value={effectiveCastCol}
                onChange={(e) => setCastCol(e.target.value)}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                {columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Target Type</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as TargetCastType)}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="number">Numeric (number)</option>
                <option value="date">ISO Date (YYYY-MM-DD)</option>
                <option value="boolean">Boolean (true / false)</option>
                <option value="text">Text (trimmed string)</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                runPreview({
                  kind: 'convert_type',
                  column: effectiveCastCol,
                  targetType,
                })
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview Type Conversion</span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Preview Before Applying */}
      {preview && (
        <div className="dm-card border-blue-500/40 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
            <div>
              <span className="font-mono text-[10px] uppercase text-blue-500">
                Change Preview (Not Applied Yet)
              </span>
              <h3 className="mt-0.5 font-display text-base font-semibold text-[var(--text-primary)]">
                {preview.summary}
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                Rows: {preview.rowsBefore} → {preview.rowsAfter} ({preview.rowsRemoved} removed) ·{' '}
                {preview.cellsModified} cell(s) modified
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="dm-input rounded-lg px-3 py-2 text-xs font-medium cursor-pointer"
              >
                Discard Preview
              </button>
              <button
                type="button"
                onClick={handleConfirmApply}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>Apply Changes</span>
              </button>
            </div>
          </div>

          {preview.sampleChanges.length > 0 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <th className="py-2 pr-4">Row #</th>
                    <th className="py-2 pr-4">Column</th>
                    <th className="py-2 pr-4">Before</th>
                    <th className="py-2">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {preview.sampleChanges.map((chg, idx) => (
                    <tr key={idx}>
                      <td className="py-2 pr-4 font-mono text-[var(--text-muted)]">{chg.rowNumber}</td>
                      <td className="py-2 pr-4 font-medium text-[var(--text-primary)]">{chg.column}</td>
                      <td className="py-2 pr-4 font-mono">
                        <span className="rounded bg-red-500/12 px-1.5 py-0.5 text-red-400">{chg.before}</span>
                      </td>
                      <td className="py-2 font-mono">
                        <span className="rounded bg-emerald-500/12 px-1.5 py-0.5 text-emerald-500 font-semibold">{chg.after}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[var(--text-muted)]">
              No cells or rows would be altered by this operation.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
