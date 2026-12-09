import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Upload, AlertCircle, Database } from 'lucide-react';

interface UploadZoneProps {
  onFileSelected: (file: File) => Promise<void>;
  onLoadSample: () => void;
  isLoading: boolean;
  error: string | null;
  compact?: boolean;
}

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
    <div className={compact ? 'w-full' : 'mx-auto max-w-4xl py-8'}>
      {!compact && (
        <div className="mb-8 text-center">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-50 sm:text-4xl [text-wrap:balance]">
            Turn raw business spreadsheets into clear decisions
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-slate-400">
            Upload any CSV or Excel workbook to compute financial totals, uncover statistical anomalies, forecast historical trends, and generate practical actions powered by Google Gemini.
          </p>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border transition-colors duration-150 ${
          isDragging
            ? 'border-blue-500 bg-blue-500/10'
            : 'border-dashed border-slate-700 bg-[#111827] hover:border-slate-600'
        } ${compact ? 'p-6' : 'p-10 sm:p-12'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => handleFiles(e.target.files)}
          className="sr-only"
          id="dataset-file-input"
        />

        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-blue-400">
            <FileSpreadsheet className="h-6 w-6" />
          </div>

          <h2 className="font-display text-lg font-semibold text-slate-100">
            {isLoading ? 'Parsing dataset and computing analytics...' : 'Drop your CSV or Excel file here'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            Supports <span className="font-mono text-slate-300">.csv</span>,{' '}
            <span className="font-mono text-slate-300">.xlsx</span>, and{' '}
            <span className="font-mono text-slate-300">.xls</span> files up to 25 MB
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{isLoading ? 'Processing...' : 'Choose Spreadsheet'}</span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={onLoadSample}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Database className="h-4 w-4 text-purple-400" />
              <span>Load Sample Operations Data</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-left text-sm text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <p className="font-medium text-red-100">Upload Error</p>
              <p className="mt-0.5 text-red-300">{error}</p>
            </div>
          </div>
        )}
      </div>

      {!compact && (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="font-display text-sm font-semibold text-slate-100">01. Automatic Profiling</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Detects column names, data types, missing cells, exact duplicates, and financial totals immediately.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="font-display text-sm font-semibold text-slate-100">02. Anomaly & Trend Engine</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Flags outliers using Z-score and IQR fences and runs regression forecasts when history allows.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
            <p className="font-display text-sm font-semibold text-slate-100">03. Gemini AI Advisor</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
              Translates verified statistics into plain-English findings, prioritized actions, and interactive Q&A.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
