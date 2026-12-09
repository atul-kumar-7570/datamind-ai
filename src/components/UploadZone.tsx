import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  AlertCircle,
  Database,
  Sparkles,
  TrendingUp,
  Layers,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';
import type { SampleDatasetId } from '../utils/fileParser';

interface UploadZoneProps {
  onFileSelected: (file: File) => Promise<void>;
  onLoadSample: (sampleId?: SampleDatasetId) => void;
  isLoading: boolean;
  error: string | null;
  compact?: boolean;
}

const SAMPLE_OPTIONS: Array<{
  id: SampleDatasetId;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}> = [
  {
    id: 'retail',
    title: 'B2B Operations & Revenue',
    subtitle: '22 rows · Time series, outliers & missing values',
    badge: 'EDA + Forecasting',
    icon: TrendingUp,
    accentClass: 'bg-blue-500/12 text-blue-500',
  },
  {
    id: 'churn',
    title: 'SaaS Customer Churn',
    subtitle: '24 rows · Tenure, spend, tickets & churn label',
    badge: 'Classification ML',
    icon: Sparkles,
    accentClass: 'bg-violet-500/12 text-violet-500',
  },
  {
    id: 'housing',
    title: 'Property Valuation',
    subtitle: '20 rows · Area, distance, age & valuation',
    badge: 'Regression & Clustering',
    icon: Layers,
    accentClass: 'bg-emerald-500/12 text-emerald-500',
  },
];

export const UploadZone: React.FC<UploadZoneProps> = ({
  onFileSelected,
  onLoadSample,
  isLoading,
  error,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await onFileSelected(files[0]);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  return (
    <div className={compact ? 'w-full' : 'mx-auto max-w-4xl py-2'}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative overflow-hidden rounded-2xl border-2 border-dashed transition-all duration-200 ${
          isDragging
            ? 'border-blue-500 bg-blue-500/10 scale-[1.005]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-blue-500/50'
        } ${compact ? 'p-6 sm:p-8' : 'p-8 sm:p-12'}`}
      >
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-blue-600/8 blur-3xl" />

        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls,.json"
          onChange={(e) => handleFiles(e.target.files)}
          className="sr-only"
          id="dataset-file-input"
        />

        <div className="relative flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-blue-500 shadow-xs">
            {isLoading ? (
              <RefreshCw className="h-6 w-6 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-6 w-6" />
            )}
          </div>

          <h2 className="font-display text-lg sm:text-xl font-semibold text-[var(--text-primary)]">
            {isLoading ? 'Parsing dataset and running profiler...' : 'Drop your dataset here to start'}
          </h2>
          <p className="mt-1.5 max-w-md text-xs sm:text-sm text-[var(--text-secondary)]">
            Automatic schema inference, data quality audit, and instant visualization prep.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {['.CSV', '.XLSX', '.XLS', '.JSON'].map((fmt) => (
              <span
                key={fmt}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]"
              >
                {fmt}
              </span>
            ))}
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              Up to 25 MB
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="dm-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{isLoading ? 'Processing...' : 'Choose Dataset File'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-left text-sm text-red-400"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <p className="font-semibold">Upload Error</p>
              <p className="mt-0.5 text-xs opacity-90">{error}</p>
            </div>
          </div>
        )}
      </div>

      {/* Built-in Sample Datasets */}
      <div className="mt-6">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Database className="h-3.5 w-3.5 text-blue-500" />
          <span>Or Load a Curated Sample Dataset</span>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {SAMPLE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isLoading}
                onClick={() => onLoadSample(opt.id)}
                className="dm-card dm-card-interactive group flex flex-col justify-between p-4 text-left cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${opt.accentClass}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
                      {opt.badge}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <p className="font-display text-sm font-semibold text-[var(--text-primary)] group-hover:text-blue-500 transition-colors">
                      {opt.title}
                    </p>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100 text-blue-500 shrink-0" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{opt.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
