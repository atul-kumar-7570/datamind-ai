import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Microscope, GitCompare, AlertTriangle, TrendingUp, ShieldCheck } from 'lucide-react';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  ParsedDataset,
} from '../types/data';
import { parseNumericValue } from '../utils/fileParser';
import { formatNumber } from '../utils/formatters';
import { AnomalySection } from './AnomalySection';
import { PredictionsSection } from './PredictionsSection';

interface EdaSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  thresholdSigma: number;
  onThresholdChange: (sigma: number) => void;
  forecast: ForecastResult;
  forecastMetric: 'sales' | 'expenses' | 'profit';
  onForecastMetricChange: (m: 'sales' | 'expenses' | 'profit') => void;
  forecastHorizon: number;
  onForecastHorizonChange: (h: number) => void;
}

type EdaTab = 'summary' | 'correlations' | 'quality' | 'outliers' | 'trends';

export const EdaSection: React.FC<EdaSectionProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  thresholdSigma,
  onThresholdChange,
  forecast,
  forecastMetric,
  onForecastMetricChange,
  forecastHorizon,
  onForecastHorizonChange,
}) => {
  const [edaTab, setEdaTab] = useState<EdaTab>('summary');
  const numericCols = analysis.numericStats.map((s) => s.column);
  const [distCol, setDistCol] = useState<string>(numericCols[0] ?? '');
  const activeDistCol = numericCols.includes(distCol) ? distCol : numericCols[0] ?? '';

  const distributionData = useMemo(() => {
    if (!activeDistCol) return [];
    const vals = dataset.rows
      .map((r) => parseNumericValue(r[activeDistCol]))
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return [];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (min === max) return [{ range: formatNumber(min, 1), count: vals.length }];
    const bins = 8;
    const step = (max - min) / bins;
    const counts = new Array<number>(bins).fill(0);
    for (const v of vals) {
      const idx = Math.min(bins - 1, Math.floor((v - min) / step));
      counts[idx]++;
    }
    return counts.map((c, i) => ({
      range: `${formatNumber(min + i * step, 0)}–${formatNumber(min + (i + 1) * step, 0)}`,
      count: c,
    }));
  }, [dataset.rows, activeDistCol]);

  const tooltipStyle = {
    backgroundColor: 'var(--tooltip-bg)',
    borderColor: 'var(--tooltip-border)',
    borderRadius: '8px',
    color: 'var(--tooltip-text)',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Navigation */}
      <div className="dm-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/12 text-violet-500">
              <Microscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Exploratory Data Analysis (EDA)
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Automated statistical profiling, distribution shape, feature correlations, outlier checks, and trend modeling.
              </p>
            </div>
          </div>

          <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
            {(
              [
                { id: 'summary', label: 'Summary & Distributions', icon: Microscope },
                { id: 'correlations', label: 'Correlations', icon: GitCompare },
                { id: 'quality', label: 'Missing & Quality', icon: ShieldCheck },
                { id: 'outliers', label: `Outliers (${anomalies.totalAlerts})`, icon: AlertTriangle },
                { id: 'trends', label: 'Trends & Forecast', icon: TrendingUp },
              ] as Array<{ id: EdaTab; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setEdaTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                    edaTab === t.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 1. Summary & Distributions */}
      {edaTab === 'summary' && (
        <div className="space-y-6">
          {analysis.numericStats.length > 0 ? (
            <>
              <div className="dm-card p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                      Distribution Histogram
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Inspect spread and skewness across numeric values
                    </p>
                  </div>
                  <select
                    value={activeDistCol}
                    onChange={(e) => setDistCol(e.target.value)}
                    className="dm-input rounded-lg px-3 py-1.5 text-xs"
                  >
                    {numericCols.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={distributionData} margin={{ top: 8, right: 12, left: 4, bottom: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="range" stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                      <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="count" name="Records" fill="#6366F1" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="dm-card p-6">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Quartile & Dispersion Summary
                </h2>
                <p className="mt-0.5 mb-4 text-xs text-[var(--text-secondary)]">
                  Full five-number summary, IQR, mean, and standard deviation
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <th className="py-2 pr-3">Column</th>
                        <th className="py-2 pr-3 text-right">Count</th>
                        <th className="py-2 pr-3 text-right">Mean</th>
                        <th className="py-2 pr-3 text-right">Std Dev</th>
                        <th className="py-2 pr-3 text-right">Min</th>
                        <th className="py-2 pr-3 text-right">Q1 (25%)</th>
                        <th className="py-2 pr-3 text-right">Median</th>
                        <th className="py-2 pr-3 text-right">Q3 (75%)</th>
                        <th className="py-2 pr-3 text-right">IQR</th>
                        <th className="py-2 text-right">Max</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {analysis.numericStats.map((s) => (
                        <tr key={s.column} className="hover:bg-[var(--bg-elevated)]/60">
                          <td className="py-2.5 pr-3 font-medium text-[var(--text-primary)]">{s.column}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{s.count}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(s.mean)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(s.stdDev)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(s.min)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(s.q1)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-blue-500 tabular-nums">
                            {formatNumber(s.median)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatNumber(s.q3)}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {formatNumber(s.q3 - s.q1)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{formatNumber(s.max)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="dm-card p-8 text-center text-sm text-[var(--text-muted)]">
              No numeric columns were detected in this dataset for statistical distribution profiling.
            </div>
          )}
        </div>
      )}

      {/* 2. Correlation Analysis */}
      {edaTab === 'correlations' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="dm-card p-6 lg:col-span-7">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Pearson Correlation Matrix
            </h2>
            <p className="mt-0.5 mb-4 text-xs text-[var(--text-secondary)]">
              Linear correlation coefficient r ∈ [-1, +1] across numeric features
            </p>

            {analysis.correlations.columns.length >= 2 ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="p-2 text-left text-[var(--text-muted)]">Feature</th>
                      {analysis.correlations.columns.map((c) => (
                        <th key={c} className="p-2 text-center font-mono text-[11px] text-[var(--text-secondary)]">
                          {c.length > 9 ? `${c.slice(0, 8)}…` : c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.correlations.columns.map((rowCol, i) => (
                      <tr key={rowCol}>
                        <td className="p-2 font-mono text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {rowCol}
                        </td>
                        {analysis.correlations.matrix[i].map((val, j) => {
                          const intensity = Math.min(0.85, Math.abs(val) * 0.85);
                          const bg =
                            val >= 0
                              ? `rgba(59, 130, 246, ${0.12 + intensity * 0.7})`
                              : `rgba(239, 68, 68, ${0.12 + intensity * 0.7})`;
                          return (
                            <td
                              key={j}
                              style={{ backgroundColor: bg }}
                              className="border border-[var(--border-subtle)] p-2 text-center font-mono text-[11px] text-[var(--text-primary)] tabular-nums"
                            >
                              {val.toFixed(2)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                At least 2 numeric columns are required to compute feature correlations.
              </p>
            )}
          </div>

          <div className="dm-card p-6 lg:col-span-5">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Strongest Feature Relationships
            </h2>
            <p className="mt-0.5 mb-4 text-xs text-[var(--text-secondary)]">
              Ranked by magnitude |r|
            </p>
            {analysis.correlations.strongestPairs.length > 0 ? (
              <div className="space-y-3">
                {analysis.correlations.strongestPairs.slice(0, 8).map((pair, idx) => {
                  const absR = Math.abs(pair.r);
                  const strength = absR >= 0.7 ? 'Strong' : absR >= 0.4 ? 'Moderate' : 'Weak';
                  const dir = pair.r >= 0 ? 'positive' : 'negative';
                  return (
                    <div
                      key={idx}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {pair.colA} ↔ {pair.colB}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            pair.r >= 0 ? 'text-blue-500' : 'text-red-400'
                          }`}
                        >
                          r = {pair.r.toFixed(2)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        {strength} {dir} linear relationship across {pair.pairCount} paired records.
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">No correlation pairs available.</p>
            )}
          </div>
        </div>
      )}

      {/* 3. Missing Value & Quality Report */}
      {edaTab === 'quality' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="dm-card p-6 lg:col-span-7">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Missing Values by Column
            </h2>
            <p className="mt-0.5 mb-4 text-xs text-[var(--text-secondary)]">
              Completeness audit across all {analysis.quality.totalColumns} columns
            </p>
            <div className="space-y-3">
              {analysis.quality.missingByColumn.map((m) => {
                const completeness = 100 - m.missingPct;
                return (
                  <div key={m.column}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--text-primary)]">{m.column}</span>
                      <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                        {m.missingCount} missing ({m.missingPct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className={`h-full rounded-full ${
                          m.missingCount === 0
                            ? 'bg-emerald-500'
                            : m.missingPct > 15
                              ? 'bg-red-500'
                              : 'bg-amber-500'
                        }`}
                        style={{ width: `${completeness}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="dm-card p-6 lg:col-span-5">
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Data Health Scorecard
            </h2>
            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="text-[var(--text-secondary)]">Overall Quality Score</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">
                  {analysis.qualityScore} / 100
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="text-[var(--text-secondary)]">Exact Duplicate Records</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
                  {analysis.quality.duplicateRowCount}
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {analysis.quality.duplicateRowCount > 0
                    ? `Duplicate row indices: ${analysis.quality.duplicateRowNumbers.join(', ')}`
                    : 'Zero duplicate rows found.'}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="text-[var(--text-secondary)]">Rows With Missing Cells</p>
                <p className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
                  {analysis.quality.rowsWithMissingValues.length}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Outliers & Anomalies */}
      {edaTab === 'outliers' && (
        <AnomalySection
          dataset={dataset}
          roles={roles}
          analysis={analysis}
          anomalies={anomalies}
          thresholdSigma={thresholdSigma}
          onThresholdChange={onThresholdChange}
        />
      )}

      {/* 5. Trends & Forecast */}
      {edaTab === 'trends' && (
        <PredictionsSection
          analysis={analysis}
          forecast={forecast}
          targetMetric={forecastMetric}
          onTargetMetricChange={onForecastMetricChange}
          horizon={forecastHorizon}
          onHorizonChange={onForecastHorizonChange}
        />
      )}
    </div>
  );
};
