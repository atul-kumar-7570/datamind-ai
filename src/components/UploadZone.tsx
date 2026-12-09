import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Upload, AlertCircle, Database, Sparkles, TrendingUp, Layers } from 'lucide-react';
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
}> = [
  {
    id: 'retail',
    title: 'B2B Operations & Revenue',
    subtitle: '22 rows · Time series, outliers & missing values',
    badge: 'EDA + Forecasting',
    icon: TrendingUp,
  },
  {
    id: 'churn',
    title: 'SaaS Customer Churn',
    subtitle: '24 rows · Tenure, spend, tickets & churn label',
    badge: 'Classification ML',
    icon: Sparkles,
  },
  {
    id: 'housing',
    title: 'Property Valuation',
    subtitle: '20 rows · Area, distance, age & valuation',
    badge: 'Regression & Clustering',
    icon: Layers,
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
    <div className={compact ? 'w-full' : 'mx-auto max-w-4xl py-4'}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-2xl border-2 border-dashed transition-all duration-150 ${
          isDragging
            ? 'border-blue-500 bg-blue-500/10'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-blue-500/50'
        } ${compact ? 'p-6' : 'p-8 sm:p-10'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls,.json"
          onChange={(e) => handleFiles(e.target.files)}
          className="sr-only"
          id="dataset-file-input"
        />

        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-blue-500">
            <FileSpreadsheet className="h-6 w-6" />
          </div>

          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            {isLoading ? 'Parsing dataset and running profiler...' : 'Drop your dataset here to start'}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Supports <span className="font-mono text-[var(--text-primary)]">.csv</span>,{' '}
            <span className="font-mono text-[var(--text-primary)]">.xlsx</span>,{' '}
            <span className="font-mono text-[var(--text-primary)]">.xls</span>, and{' '}
            <span className="font-mono text-[var(--text-primary)]">.json</span> files up to 25 MB
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/25 transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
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
              <p className="mt-0.5 opacity-90">{error}</p>
            </div>
          </div>
        )}
      </div>

      {/* Built-in Sample Datasets */}
      <div className="mt-6">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Database className="h-3.5 w-3.5 text-blue-500" />
          <span>Or Load a Verified Sample Dataset</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {SAMPLE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={isLoading}
                onClick={() => onLoadSample(opt.id)}
                className="dm-card group flex flex-col justify-between p-4 text-left hover:border-blue-500/50 cursor-pointer disabled:opacity-50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {opt.badge}
                    </span>
                  </div>
                  <p className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)] group-hover:text-blue-500 transition-colors">
                    {opt.title}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{opt.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
