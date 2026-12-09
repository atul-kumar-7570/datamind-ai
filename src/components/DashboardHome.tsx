import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'motion/react';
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
  Layers,
  Activity,
  GitCompare,
  ShieldCheck,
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
import { parseNumericValue, type SampleDatasetId } from '../utils/fileParser';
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
  const [feedTab, setFeedTab] = useState<'activity' | 'recent'>('activity');

  const tooltipStyle = {
    backgroundColor: 'var(--tooltip-bg)',
    borderColor: 'var(--tooltip-border)',
    borderRadius: '10px',
    color: 'var(--tooltip-text)',
    fontSize: '12px',
  };

  // Fallback histogram preview if dataset has no sales/expenses/profit timeSeries or categories
  const numericPreview = useMemo(() => {
    if (!dataset || !analysis) return null;
    const firstNum = analysis.numericStats[0]?.column;
    if (!firstNum) return null;
    const vals = dataset.rows
      .map((r) => parseNumericValue(r[firstNum]))
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return null;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (min === max) return { column: firstNum, bins: [{ label: formatNumber(min, 1), count: vals.length }] };
    const binCount = 8;
    const step = (max - min) / binCount;
    const counts = new Array<number>(binCount).fill(0);
    for (const v of vals) {
      counts[Math.min(binCount - 1, Math.floor((v - min) / step))]++;
    }
    return {
      column: firstNum,
      bins: counts.map((count, i) => ({
        label: formatNumber(min + i * step, 0),
        count,
      })),
    };
  }, [dataset, analysis]);

  const schemaCounts = useMemo(() => {
    if (!dataset) return { numeric: 0, categorical: 0, other: 0 };
    const numeric = dataset.columns.filter((c) => c.type === 'number' || c.type === 'currency').length;
    const categorical = dataset.columns.filter((c) => c.type === 'category').length;
    const other = Math.max(0, dataset.columns.length - numeric - categorical);
    return { numeric, categorical, other };
  }, [dataset]);

  const bestMlMetric = useMemo(() => {
    if (!dataset) return null;
    const runs = mlResults.filter((m) => m.datasetName === dataset.fileName);
    if (runs.length === 0) return null;
    const latest = runs[0];
    if (latest.task === 'regression' && latest.metrics.r2 !== undefined) {
      return `${latest.algorithmLabel.split(' ')[0]} · R² ${latest.metrics.r2}`;
    }
    if (latest.task === 'classification' && latest.metrics.accuracy !== undefined) {
      return `${latest.algorithmLabel.split(' ')[0]} · ${(latest.metrics.accuracy * 100).toFixed(0)}% acc`;
    }
    if (latest.task === 'clustering' && latest.metrics.silhouetteScore !== undefined) {
      return `K-Means · Sil ${latest.metrics.silhouetteScore}`;
    }
    return latest.algorithmLabel;
  }, [mlResults, dataset]);

  const workflowDock = useMemo(() => {
    const datasetMlCount = dataset
      ? mlResults.filter((m) => m.datasetName === dataset.fileName).length
      : 0;
    return [
      {
        tab: 'chat' as WorkspaceTab,
        title: 'AI Data Analyst Chat',
        subtitle: 'Streaming Gemini insights & Q&A',
        badge: 'Streaming',
        icon: MessageSquareText,
        accent: 'text-blue-500 bg-blue-500/12',
      },
      {
        tab: 'visualization' as WorkspaceTab,
        title: 'Chart Studio',
        subtitle: 'Bar, Scatter, Box Plot, Heatmap',
        badge: '7 types',
        icon: BarChart3,
        accent: 'text-indigo-500 bg-indigo-500/12',
      },
      {
        tab: 'eda' as WorkspaceTab,
        title: 'Exploratory Analysis',
        subtitle: 'Correlations, outliers & forecast',
        badge: anomalies ? `${anomalies.totalAlerts} alerts` : 'Auto',
        icon: Microscope,
        accent: 'text-violet-500 bg-violet-500/12',
      },
      {
        tab: 'cleaning' as WorkspaceTab,
        title: 'Smart Data Cleaning',
        subtitle: 'Preview fixes before applying',
        badge:
          analysis && (analysis.quality.totalMissingCells > 0 || analysis.quality.duplicateRowCount > 0)
            ? `${analysis.quality.totalMissingCells + analysis.quality.duplicateRowCount} issues`
            : 'Clean',
        icon: Sparkles,
        accent: 'text-emerald-500 bg-emerald-500/12',
      },
      {
        tab: 'ml' as WorkspaceTab,
        title: 'Machine Learning Lab',
        subtitle: 'Regression, Classification, K-Means',
        badge: datasetMlCount > 0 ? `${datasetMlCount} trained` : 'Ready',
        icon: BrainCircuit,
        accent: 'text-amber-500 bg-amber-500/12',
      },
      {
        tab: 'reports' as WorkspaceTab,
        title: 'Reports & Exports',
        subtitle: 'PDF report, Excel (.xlsx), CSV',
        badge: '4 formats',
        icon: FileOutput,
        accent: 'text-cyan-500 bg-cyan-500/12',
      },
    ];
  }, [dataset, mlResults, anomalies, analysis]);

  // --- ONBOARDING VIEW (No dataset loaded) ---
  if (!dataset || !analysis || !anomalies) {
    return (
      <div className="space-y-8">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Left Editorial Pitch */}
          <div className="dm-card relative overflow-hidden p-7 sm:p-9 xl:col-span-5">
            <div className="pointer-events-none absolute -top-24 -right-20 h-60 w-60 rounded-full bg-blue-600/12 blur-3xl" />
            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-500">
                <Sparkles className="h-3.5 w-3.5" />
                <span>DataMind AI Studio</span>
              </div>

              <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl leading-[1.15]">
                Turn raw datasets into decisions.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                Upload CSV, Excel, or JSON files to profile data quality, explore interactive charts, clean anomalies safely, train real ML models, and chat with Gemini grounded in exact statistics.
              </p>

              <div className="mt-6 space-y-3 border-t border-[var(--border-subtle)] pt-5">
                {[
                  {
                    icon: Microscope,
                    title: 'Automated EDA & Correlations',
                    desc: 'Instant schema detection, quartiles, Pearson heatmaps, and Z-score outlier maps.',
                  },
                  {
                    icon: BrainCircuit,
                    title: 'Backend Machine Learning Lab',
                    desc: 'Real train/test splits for Regression, Classification, and K-Means clustering.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Private Server-Side AI',
                    desc: 'Streaming Gemini analyst grounded strictly in computed summaries—keys stay on the server.',
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div key={feat.title} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/12 text-blue-500">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{feat.title}</p>
                        <p className="text-xs text-[var(--text-secondary)]">{feat.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Dropzone & Curated Samples */}
          <div className="xl:col-span-7">
            <UploadZone
              onFileSelected={onFileSelected}
              onLoadSample={onLoadSample}
              isLoading={isUploading}
              error={uploadError}
              compact
            />
          </div>
        </div>

        {/* Recent Datasets Strip (only if history exists) */}
        {recentDatasets.length > 0 && (
          <div className="dm-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Database className="h-3.5 w-3.5 text-blue-500" />
                <span>Recent Workspace Files</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {recentDatasets.length} saved
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {recentDatasets.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 text-xs"
                >
                  <p className="truncate font-mono font-medium text-[var(--text-primary)]">
                    {item.fileName}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {formatNumber(item.rowCount, 0)}×{item.columnCount} · Quality {item.qualityScore}/100
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- ACTIVE COMMAND CENTER (Dataset Loaded) ---
  const gaugeRadius = 38;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCircumference * (1 - analysis.qualityScore / 100);
  const gaugeColor =
    analysis.qualityScore >= 85 ? '#10B981' : analysis.qualityScore >= 65 ? '#F59E0B' : '#EF4444';

  const hasFinancialSeries =
    analysis.timeSeries.length > 0 &&
    (analysis.totals.hasSales || analysis.totals.hasExpenses || analysis.totals.hasProfit);

  return (
    <div className="space-y-6">
      {/* Compact Workspace Command Bar */}
      <div className="dm-card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-blue-600/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-blue-500">
                <Sparkles className="h-3 w-3" />
                Active Workspace
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] uppercase text-[var(--text-secondary)]">
                {dataset.fileType}
              </span>
            </div>
            <h1 className="mt-2 truncate font-display text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              {dataset.fileName}
            </h1>
            <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
              {formatNumber(analysis.quality.totalRows, 0)} rows · {analysis.quality.totalColumns} columns ·{' '}
              {formatBytes(dataset.fileSizeBytes)} · Quality Score {analysis.qualityScore}/100
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('chat')}
              className="dm-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span>Ask AI Analyst</span>
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="dm-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={onNewAnalysis}
              className="dm-btn-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5 text-blue-500" />
              <span>New Analysis</span>
            </button>
          </div>
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Dataset Shape',
            value: `${formatNumber(analysis.quality.totalRows, 0)} × ${analysis.quality.totalColumns}`,
            sub: `${schemaCounts.numeric} numeric · ${schemaCounts.categorical} categorical`,
            icon: Layers,
            tint: 'bg-blue-500/12 text-blue-500',
          },
          {
            label: analysis.totals.hasSales ? `Total ${roles.salesCol}` : 'Anomalies Flagged',
            value: analysis.totals.hasSales
              ? formatCurrency(analysis.totals.totalSales)
              : `${anomalies.totalFlaggedRows} rows`,
            sub: analysis.totals.hasProfit
              ? `Net Profit: ${formatCurrency(analysis.totals.totalProfit)}`
              : `${anomalies.totalAlerts} diagnostic alerts (${anomalies.thresholdSigma}σ)`,
            icon: Activity,
            tint: 'bg-indigo-500/12 text-indigo-500',
          },
          {
            label: 'Strongest Correlation',
            value: analysis.correlations.strongestPairs[0]
              ? `r = ${analysis.correlations.strongestPairs[0].r.toFixed(2)}`
              : '—',
            sub: analysis.correlations.strongestPairs[0]
              ? `${analysis.correlations.strongestPairs[0].colA} ↔ ${analysis.correlations.strongestPairs[0].colB}`
              : 'Need ≥ 2 numeric columns',
            icon: GitCompare,
            tint: 'bg-violet-500/12 text-violet-500',
          },
          {
            label: 'Machine Learning',
            value: `${mlResults.filter((m) => m.datasetName === dataset.fileName).length} models`,
            sub: bestMlMetric ?? 'Ready to train in ML Lab',
            icon: BrainCircuit,
            tint: 'bg-amber-500/12 text-amber-500',
          },
        ].map((tile, idx) => {
          const Icon = tile.icon;
          return (
            <motion.div
              key={tile.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.04 }}
              className="dm-card p-4 sm:p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">{tile.label}</span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${tile.tint}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2.5 truncate font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums sm:text-2xl">
                {tile.value}
              </p>
              <p className="mt-1 truncate text-xs text-[var(--text-muted)] tabular-nums">{tile.sub}</p>
            </motion.div>
          );
        })}
      </div>

      {/* Asymmetrical 12-Col Bento Visual Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Dataset Visualization Preview (8 cols) */}
        <div className="dm-card p-6 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                {hasFinancialSeries
                  ? 'Trajectory Snapshot'
                  : analysis.categoryBreakdown.length > 0
                    ? `Breakdown by ${roles.categoryCol}`
                    : numericPreview
                      ? `${numericPreview.column} Distribution`
                      : 'Dataset Schema Overview'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {hasFinancialSeries
                  ? `Aggregated by ${analysis.granularity} from ${roles.dateCol ?? 'row order'}`
                  : 'Live visual preview computed directly from uploaded rows'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('visualization')}
              className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
              <span>Open Chart Studio</span>
            </button>
          </div>

          <div className="h-[260px] w-full">
            {hasFinancialSeries ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analysis.timeSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashSalesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashProfitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCurrency(Number(v), true)}
                    width={62}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(v, name) => [formatCurrency(Number(v)), String(name)]}
                  />
                  {analysis.totals.hasSales && (
                    <Area
                      type="monotone"
                      dataKey="sales"
                      name="Sales"
                      stroke="#3B82F6"
                      strokeWidth={2.2}
                      fill="url(#dashSalesGrad)"
                    />
                  )}
                  {analysis.totals.hasProfit && (
                    <Area
                      type="monotone"
                      dataKey="profit"
                      name="Profit"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#dashProfitGrad)"
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            ) : analysis.categoryBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.categoryBreakdown.slice(0, 8)} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="category" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar
                    dataKey={analysis.totals.hasSales ? 'sales' : 'count'}
                    name={analysis.totals.hasSales ? 'Sales' : 'Records'}
                    fill="#6366F1"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : numericPreview ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={numericPreview.bins} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Frequency" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                Open Dataset Explorer or Chart Studio to inspect columns.
              </div>
            )}
          </div>
        </div>

        {/* Data Health Gauge & Schema Breakdown (4 cols) */}
        <div className="dm-card flex flex-col justify-between p-6 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Data Health Gauge
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('cleaning')}
                className="text-xs font-medium text-blue-500 hover:underline cursor-pointer"
              >
                Clean Data
              </button>
            </div>

            <div className="mt-5 flex items-center gap-5">
              <div className="relative h-24 w-24 shrink-0">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r={gaugeRadius}
                    fill="none"
                    stroke="var(--bg-elevated)"
                    strokeWidth="8"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={gaugeRadius}
                    fill="none"
                    stroke={gaugeColor}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={gaugeCircumference}
                    strokeDashoffset={gaugeOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                    {analysis.qualityScore}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">/100</span>
                </div>
              </div>

              <div className="space-y-2 text-xs min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Completeness</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {(100 - analysis.quality.missingRatePct).toFixed(1)}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Missing Cells</span>
                  <span className="font-mono font-semibold text-amber-500 tabular-nums">
                    {analysis.quality.totalMissingCells}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Duplicates</span>
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {analysis.quality.duplicateRowCount}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">Column Composition</span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {dataset.columns.length} cols
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              {schemaCounts.numeric > 0 && (
                <div
                  className="bg-blue-500"
                  style={{ width: `${(schemaCounts.numeric / dataset.columns.length) * 100}%` }}
                  title={`Numeric: ${schemaCounts.numeric}`}
                />
              )}
              {schemaCounts.categorical > 0 && (
                <div
                  className="bg-violet-500"
                  style={{ width: `${(schemaCounts.categorical / dataset.columns.length) * 100}%` }}
                  title={`Categorical: ${schemaCounts.categorical}`}
                />
              )}
              {schemaCounts.other > 0 && (
                <div
                  className="bg-emerald-500"
                  style={{ width: `${(schemaCounts.other / dataset.columns.length) * 100}%` }}
                  title={`Date / Text / Other: ${schemaCounts.other}`}
                />
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-blue-500" /> Numeric ({schemaCounts.numeric})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-violet-500" /> Category ({schemaCounts.categorical})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Date/Other ({schemaCounts.other})
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bento Row: Workflow Dock (7 cols) + Tabbed Activity/Recent (5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dm-card p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Data Science Workflow Dock
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('explorer')}
              className="text-xs font-medium text-blue-500 hover:underline cursor-pointer"
            >
              Inspect Raw Table
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {workflowDock.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.tab}
                  type="button"
                  onClick={() => onNavigate(tool.tab)}
                  className="dm-card-interactive group flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tool.accent}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {tool.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {tool.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {tool.badge}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tabbed Activity & Recent Files (5 cols) */}
        <div className="dm-card flex flex-col p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Workspace Log
            </h2>
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFeedTab('activity')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  feedTab === 'activity'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Activity
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('recent')}
                className={`rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                  feedTab === 'recent'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Recent ({recentDatasets.length})
              </button>
            </div>
          </div>

          {feedTab === 'activity' ? (
            activities.length === 0 ? (
              <p className="my-auto rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                Events from uploads, cleaning, ML training, and AI chats appear here.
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
            )
          ) : recentDatasets.length === 0 ? (
            <p className="my-auto rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              No recent datasets logged yet.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentDatasets.slice(0, 5).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-medium text-[var(--text-primary)]">
                      {item.fileName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatNumber(item.rowCount, 0)} rows · {item.columnCount} cols · Quality {item.qualityScore}/100
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--text-secondary)]">
                    {item.fileType}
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
