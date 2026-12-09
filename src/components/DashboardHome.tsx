import React from 'react';
import {
  Upload,
  PlusCircle,
  MessageSquareText,
  BarChart3,
  Microscope,
  Sparkles,
  BrainCircuit,
  FileOutput,
  Database,
  Clock,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Activity,
} from 'lucide-react';
import type {
  ActivityLogItem,
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  MLTrainResult,
  ParsedDataset,
  RecentDatasetEntry,
  WorkspaceTab,
} from '../types/data';
import type { SampleDatasetId } from '../utils/fileParser';
import { formatBytes, formatCurrency, formatNumber } from '../utils/formatters';
import { UploadZone } from './UploadZone';

interface DashboardHomeProps {
  dataset: ParsedDataset | null;
  roles: ColumnRoles;
  analysis: DatasetAnalysis | null;
  anomalies: AnomalySummary | null;
  mlResults: MLTrainResult[];
  recentDatasets: RecentDatasetEntry[];
  activities: ActivityLogItem[];
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenUpload: () => void;
  onNewAnalysis: () => void;
  onFileSelected: (file: File) => Promise<void>;
  onLoadSample: (sampleId?: SampleDatasetId) => void;
  isUploading: boolean;
  uploadError: string | null;
}

const TOOL_SHORTCUTS: Array<{
  tab: WorkspaceTab;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}> = [
  {
    tab: 'chat',
    title: 'AI Data Analyst Chat',
    description: 'Stream answers, pattern diagnosis, and ML advice grounded in your dataset.',
    icon: MessageSquareText,
    accent: 'text-blue-500 bg-blue-500/12',
  },
  {
    tab: 'visualization',
    title: 'Interactive Visualization',
    description: 'Build Bar, Line, Pie, Scatter, Histogram, Box Plots, and Correlation Heatmaps.',
    icon: BarChart3,
    accent: 'text-indigo-500 bg-indigo-500/12',
  },
  {
    tab: 'eda',
    title: 'Exploratory Data Analysis',
    description: 'Inspect distributions, Pearson correlations, outliers, and trend forecasts.',
    icon: Microscope,
    accent: 'text-violet-500 bg-violet-500/12',
  },
  {
    tab: 'cleaning',
    title: 'Smart Data Cleaning',
    description: 'Preview and apply missing-value imputation, deduplication, and type casting.',
    icon: Sparkles,
    accent: 'text-emerald-500 bg-emerald-500/12',
  },
  {
    tab: 'ml',
    title: 'Machine Learning Lab',
    description: 'Train Regression, Classification, and K-Means Clustering models on real splits.',
    icon: BrainCircuit,
    accent: 'text-amber-500 bg-amber-500/12',
  },
  {
    tab: 'reports',
    title: 'Reports & Exports',
    description: 'Generate PDF executive reports and download CSV, Excel, or JSON outputs.',
    icon: FileOutput,
    accent: 'text-cyan-500 bg-cyan-500/12',
  },
];

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  mlResults,
  recentDatasets,
  activities,
  onNavigate,
  onOpenUpload,
  onNewAnalysis,
  onFileSelected,
  onLoadSample,
  isUploading,
  uploadError,
}) => {
  return (
    <div className="space-y-6">
      {/* Personalized Workspace Hero */}
      <div className="dm-card relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-28 -right-20 h-72 w-72 rounded-full bg-blue-600/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-indigo-600/10 blur-3xl" />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-500">
              <Sparkles className="h-3.5 w-3.5" />
              <span>DataMind AI Workspace</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {dataset ? `Analyzing ${dataset.fileName}` : 'Turn raw datasets into decisions'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {dataset && analysis
                ? `Active workspace loaded with ${formatNumber(analysis.quality.totalRows, 0)} rows and ${analysis.quality.totalColumns} columns (Quality Score: ${analysis.qualityScore}/100). Explore EDA, train ML models, clean data, or chat with Gemini.`
                : 'Upload any CSV, Excel, or JSON dataset—or launch a curated sample—to run automated EDA, interactive visualizations, data cleaning, real machine learning, and Gemini AI analysis.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenUpload}
              className="dm-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>Upload Dataset</span>
            </button>
            <button
              type="button"
              onClick={onNewAnalysis}
              className="dm-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium cursor-pointer"
            >
              <PlusCircle className="h-4 w-4 text-blue-500" />
              <span>Start New Analysis</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real Active Dataset KPI Cards (only shown when a dataset is loaded) */}
      {dataset && analysis && anomalies ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="dm-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Dataset Dimensions</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/12 text-blue-500">
                <Layers className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {formatNumber(analysis.quality.totalRows, 0)} × {analysis.quality.totalColumns}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              {analysis.numericStats.length} numeric · {analysis.quality.totalColumns - analysis.numericStats.length} categorical/other
            </p>
          </div>

          <div className="dm-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Data Quality Score</span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                  analysis.qualityScore >= 85
                    ? 'bg-emerald-500/12 text-emerald-500'
                    : 'bg-amber-500/12 text-amber-500'
                }`}
              >
                {analysis.qualityScore >= 85 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
              </span>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {analysis.qualityScore}
              <span className="text-sm font-normal text-[var(--text-muted)]">/100</span>
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  analysis.qualityScore >= 85
                    ? 'bg-emerald-500'
                    : analysis.qualityScore >= 65
                      ? 'bg-amber-500'
                      : 'bg-red-500'
                }`}
                style={{ width: `${analysis.qualityScore}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
              {analysis.quality.totalMissingCells} missing · {analysis.quality.duplicateRowCount} duplicate rows
            </p>
          </div>

          <div className="dm-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {analysis.totals.hasSales ? 'Primary Metric Total' : 'Anomalies Flagged'}
              </span>
              <span className="rounded-md bg-indigo-500/12 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-500">
                {analysis.totals.hasSales ? roles.salesCol : `${anomalies.thresholdSigma}σ`}
              </span>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {analysis.totals.hasSales
                ? formatCurrency(analysis.totals.totalSales)
                : `${anomalies.totalFlaggedRows} rows`}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              {analysis.totals.hasProfit
                ? `Profit: ${formatCurrency(analysis.totals.totalProfit)}`
                : `${anomalies.totalAlerts} total diagnostic alerts`}
            </p>
          </div>

          <div className="dm-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-secondary)]">ML &amp; Correlations</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/12 text-amber-500">
                <BrainCircuit className="h-3.5 w-3.5" />
              </span>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {mlResults.length} {mlResults.length === 1 ? 'model' : 'models'}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-muted)] truncate">
              {analysis.correlations.strongestPairs[0]
                ? `Top corr: ${analysis.correlations.strongestPairs[0].colA} ↔ ${analysis.correlations.strongestPairs[0].colB} (${analysis.correlations.strongestPairs[0].r})`
                : 'No numeric correlation pairs yet'}
            </p>
          </div>
        </div>
      ) : (
        <UploadZone
          onFileSelected={onFileSelected}
          onLoadSample={onLoadSample}
          isLoading={isUploading}
          error={uploadError}
        />
      )}

      {/* Quick Access to AI & Data Science Tools */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Data Science &amp; AI Modules
          </h2>
          {!dataset && (
            <span className="text-xs text-[var(--text-muted)]">
              Upload or load a sample dataset to unlock tools
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {TOOL_SHORTCUTS.map((tool) => {
            const Icon = tool.icon;
            const disabled = !dataset;
            return (
              <button
                key={tool.tab}
                type="button"
                disabled={disabled}
                onClick={() => onNavigate(tool.tab)}
                className={`dm-card group flex flex-col justify-between p-5 text-left disabled:opacity-50 disabled:cursor-not-allowed ${
                  disabled ? '' : 'dm-card-interactive cursor-pointer'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tool.accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-1 group-hover:text-blue-500" />
                  </div>
                  <h3 className="mt-3.5 font-display text-sm font-semibold text-[var(--text-primary)]">
                    {tool.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {tool.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Datasets & Real Activity Feed */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="dm-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
              <Database className="h-4 w-4 text-blue-500" />
              <span>Recent Datasets</span>
            </h2>
            <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              {recentDatasets.length} logged
            </span>
          </div>

          {recentDatasets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              Datasets you upload or load during your sessions will appear here automatically.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentDatasets.slice(0, 5).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-[var(--text-primary)]">
                      {item.fileName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatNumber(item.rowCount, 0)} rows · {item.columnCount} cols ·{' '}
                      {formatBytes(item.fileSizeBytes)} · Quality {item.qualityScore}/100
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[10px] font-medium uppercase text-[var(--text-secondary)]">
                    {item.fileType}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="dm-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
              <Activity className="h-4 w-4 text-indigo-500" />
              <span>Analysis Activity</span>
            </h2>
            <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              Session events
            </span>
          </div>

          {activities.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              No analysis events recorded yet. Upload a dataset or run a model to log activity.
            </p>
          ) : (
            <div className="space-y-3">
              {activities.slice(0, 6).map((act) => (
                <div key={act.id} className="flex items-start justify-between gap-3 text-xs">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--text-primary)]">{act.title}</p>
                      <p className="mt-0.5 truncate text-[var(--text-secondary)]">{act.detail}</p>
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    <Clock className="h-3 w-3" />
                    {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
