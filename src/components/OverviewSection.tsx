import React, { useState } from 'react';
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
import { ArrowRight, AlertTriangle, TrendingUp, Sparkles, Download, RefreshCw, AlertCircle } from 'lucide-react';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  GeminiInsightsResponse,
  ParsedDataset,
} from '../types/data';
import { formatCurrency, formatNumber, formatPercent } from '../utils/formatters';
import { buildAiSummaryPayload } from '../utils/aiPayload';
import { generateBusinessPdfReport } from '../utils/pdfReport';

export type DashboardTab = 'overview' | 'analysis' | 'anomalies' | 'predictions' | 'insights';

interface OverviewSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  forecast: ForecastResult;
  insights: GeminiInsightsResponse | null;
  onInsightsLoaded: (data: GeminiInsightsResponse) => void;
  onNavigate: (tab: DashboardTab) => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  forecast,
  insights,
  onInsightsLoaded,
  onNavigate,
}) => {
  const { totals, quality, timeSeries, categoryBreakdown } = analysis;
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExportReport = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      let resolvedInsights = insights;
      let insightsFetchErr: string | null = null;

      if (!resolvedInsights) {
        try {
          const summary = buildAiSummaryPayload(dataset, roles, analysis, anomalies, forecast);
          const response = await fetch('/api/insights', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              datasetName: dataset.fileName,
              summary,
            }),
          });
          const data = await response.json();
          if (response.ok && data.insights) {
            resolvedInsights = data.insights as GeminiInsightsResponse;
            onInsightsLoaded(resolvedInsights);
          } else {
            insightsFetchErr = data.error || 'Gemini AI Insights service unavailable.';
          }
        } catch (err) {
          insightsFetchErr =
            err instanceof Error ? err.message : 'Unable to reach Gemini AI Insights service.';
        }
      }

      await generateBusinessPdfReport({
        dataset,
        roles,
        analysis,
        anomalies,
        forecast,
        insights: resolvedInsights,
        insightsError: insightsFetchErr,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview Header & Export Report Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] px-6 py-4">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold text-slate-50 truncate">
            Executive Overview
          </h1>
          <p className="mt-0.5 text-xs text-slate-400 tabular-nums truncate">
            {dataset.fileName} · {formatNumber(quality.totalRows, 0)} rows · {quality.totalColumns} columns
          </p>
        </div>

        <button
          type="button"
          disabled={isExporting}
          onClick={handleExportReport}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-blue-500/40 bg-gradient-to-r from-blue-600/90 to-purple-600/90 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isExporting ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span>{isExporting ? 'Preparing PDF...' : 'Export Report'}</span>
        </button>
      </div>

      {exportError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <div>
            <p className="font-medium text-red-100">Export Error</p>
            <p className="mt-0.5 text-red-300">{exportError}</p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">Total Sales</span>
            <span className="font-mono text-xs text-blue-400">
              {roles.salesCol ? roles.salesCol : 'Unmapped'}
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-50 tabular-nums">
            {totals.hasSales ? formatCurrency(totals.totalSales) : '—'}
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums">
            {totals.hasSales
              ? `Avg ${formatCurrency(totals.avgSalesPerRecord)} / record${
                  totals.salesGrowthPct !== null
                    ? ` · ${formatPercent(totals.salesGrowthPct)} span`
                    : ''
                }`
              : 'Map a Sales column in Data Analysis'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">Total Expenses</span>
            <span className="font-mono text-xs text-purple-400">
              {roles.expensesCol ? roles.expensesCol : 'Unmapped'}
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-50 tabular-nums">
            {totals.hasExpenses ? formatCurrency(totals.totalExpenses) : '—'}
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums">
            {totals.hasExpenses
              ? `Avg ${formatCurrency(totals.avgExpensesPerRecord)} / record`
              : 'Map an Expenses column in Data Analysis'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">Total Profit</span>
            <span className="font-mono text-xs text-slate-400">
              {totals.profitDerived
                ? 'Sales - Expenses'
                : roles.profitCol
                  ? roles.profitCol
                  : 'Unmapped'}
            </span>
          </div>
          <p
            className={`mt-3 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
              !totals.hasProfit
                ? 'text-slate-50'
                : totals.totalProfit >= 0
                  ? 'text-emerald-400'
                  : 'text-red-400'
            }`}
          >
            {totals.hasProfit ? formatCurrency(totals.totalProfit) : '—'}
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums">
            {totals.profitMarginPct !== null
              ? `Net margin ${totals.profitMarginPct.toFixed(1)}%`
              : 'Requires Sales & Expenses or Profit column'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-400">Dataset Health</span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {formatNumber(quality.totalRows, 0)} rows
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold tracking-tight text-slate-50 tabular-nums">
            {anomalies.totalFlaggedRows} rows flagged
          </p>
          <p className="mt-2 text-xs text-slate-400 tabular-nums">
            {anomalies.totalAlerts} total alerts · {quality.totalMissingCells} missing ·{' '}
            {quality.duplicateRowCount} dup
          </p>
        </div>
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Time Series Chart */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Financial Trajectory Over Time
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {analysis.granularity === 'sequence'
                  ? 'Grouped sequentially by row order (no Date column detected)'
                  : `Aggregated by ${analysis.granularity} from ${roles.dateCol}`}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              {totals.hasSales && <span className="text-blue-400">■ Sales</span>}
              {totals.hasExpenses && <span className="text-purple-400">■ Expenses</span>}
              {totals.hasProfit && <span className="text-emerald-400">■ Profit</span>}
            </div>
          </div>

          {timeSeries.length > 0 && (totals.hasSales || totals.hasExpenses || totals.hasProfit) ? (
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expensesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#A855F7" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#A855F7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="#64748B"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => formatCurrency(Number(v), true)}
                    width={68}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value, name) => [
                      formatCurrency(Number(value)),
                      String(name).charAt(0).toUpperCase() + String(name).slice(1),
                    ]}
                  />
                  {totals.hasSales && (
                    <Area
                      type="monotone"
                      dataKey="sales"
                      name="Sales"
                      stroke="#3B82F6"
                      strokeWidth={2}
                      fill="url(#salesGrad)"
                    />
                  )}
                  {totals.hasExpenses && (
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      name="Expenses"
                      stroke="#A855F7"
                      strokeWidth={2}
                      fill="url(#expensesGrad)"
                    />
                  )}
                  {totals.hasProfit && (
                    <Area
                      type="monotone"
                      dataKey="profit"
                      name="Profit"
                      stroke="#10B981"
                      strokeWidth={2}
                      fillOpacity={0}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-[320px] items-center justify-center rounded-lg border border-slate-800/80 bg-slate-950/40 text-sm text-slate-400">
              Map at least one financial column (Sales, Expenses, or Profit) in Data Analysis to plot trends.
            </div>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 lg:col-span-4">
          <div className="mb-5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              {roles.categoryCol ? `Breakdown by ${roles.categoryCol}` : 'Category Breakdown'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {roles.categoryCol
                ? `Top ${categoryBreakdown.length} segments ranked by ${totals.hasSales ? 'sales' : 'record volume'}`
                : 'No categorical dimension mapped'}
            </p>
          </div>

          {categoryBreakdown.length > 0 ? (
            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBreakdown.slice(0, 6)}
                  layout="vertical"
                  margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke="#64748B"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) =>
                      totals.hasSales ? formatCurrency(Number(v), true) : String(v)
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    stroke="#94A3B8"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    width={108}
                    tickFormatter={(val: string) =>
                      val.length > 14 ? `${val.slice(0, 13)}…` : val
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value) =>
                      totals.hasSales
                        ? formatCurrency(Number(value))
                        : `${formatNumber(Number(value), 0)} records`
                    }
                  />
                  <Bar
                    dataKey={totals.hasSales ? 'sales' : 'count'}
                    name={totals.hasSales ? 'Sales' : 'Records'}
                    fill="#6366F1"
                    radius={[0, 4, 4, 0]}
                    barSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-[320px] items-center justify-center rounded-lg border border-slate-800/80 bg-slate-950/40 px-4 text-center text-sm text-slate-400">
              Select a Category column in Data Analysis to compare segments side by side.
            </div>
          )}
        </div>
      </div>

      {/* Actionable Workflow Shortcuts */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('anomalies')}
          className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-5 text-left transition-colors hover:border-slate-700 hover:bg-slate-900/90 cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Anomaly Inspection
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-300" />
            </div>
            <p className="mt-2 text-sm text-slate-400">
              {anomalies.totalAlerts > 0
                ? `${anomalies.totalAlerts} total alerts across ${anomalies.totalFlaggedRows} unique rows (${anomalies.highSeverityCount} high, ${anomalies.mediumSeverityCount} medium, ${anomalies.lowSeverityCount} low).`
                : `No statistical anomalies detected at ${anomalies.thresholdSigma}σ threshold across ${dataset.rows.length} rows.`}
            </p>
          </div>
          <span className="mt-4 text-xs font-medium text-blue-400">Open Anomaly Detection</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('predictions')}
          className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-5 text-left transition-colors hover:border-slate-700 hover:bg-slate-900/90 cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                <TrendingUp className="h-4 w-4 text-blue-400" />
                Predictive Outlook
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-300" />
            </div>
            <p className="mt-2 text-sm text-slate-400">
              {forecast.available
                ? `${forecast.confidenceLabel === 'Low' ? 'Directional estimate' : `Projected next ${forecast.forecastHorizon} periods`}: ${formatCurrency(
                    forecast.projectedNextTotal
                  )} (${forecast.confidenceLabel} confidence · R² ${(
                    forecast.rSquared * 100
                  ).toFixed(1)}% · RMSE ${formatCurrency(forecast.rmse)}).`
                : forecast.reasonIfUnavailable}
            </p>
          </div>
          <span className="mt-4 text-xs font-medium text-blue-400">Explore Forecasts</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('insights')}
          className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-5 text-left transition-colors hover:border-slate-700 hover:bg-slate-900/90 cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-100">
                <Sparkles className="h-4 w-4 text-purple-400" />
                Gemini AI Strategy
              </span>
              <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-300" />
            </div>
            <p className="mt-2 text-sm text-slate-400">
              Generate an executive plain-English narrative, practical action plan, and ask custom questions about your numbers.
            </p>
          </div>
          <span className="mt-4 text-xs font-medium text-purple-400">Generate AI Insights</span>
        </button>
      </div>
    </div>
  );
};
