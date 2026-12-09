import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { AnomalySummary, ColumnRoles, DatasetAnalysis, ParsedDataset } from '../types/data';
import { parseNumericValue } from '../utils/fileParser';
import { formatCurrency, formatNumber } from '../utils/formatters';

interface AnomalySectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  thresholdSigma: number;
  onThresholdChange: (sigma: number) => void;
}

export const AnomalySection: React.FC<AnomalySectionProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  thresholdSigma,
  onThresholdChange,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  const numericCols = analysis.numericStats.map((s) => s.column);
  const defaultPlotCol =
    roles.salesCol && numericCols.includes(roles.salesCol)
      ? roles.salesCol
      : numericCols[0] ?? null;
  const [selectedPlotCol, setSelectedPlotCol] = useState<string | null>(defaultPlotCol);

  const activePlotCol =
    selectedPlotCol && numericCols.includes(selectedPlotCol) ? selectedPlotCol : defaultPlotCol;

  const isActivePlotCurrency = useMemo(() => {
    if (!activePlotCol) return false;
    const schema = dataset.columns.find((c) => c.name === activePlotCol);
    return (
      schema?.type === 'currency' ||
      activePlotCol === roles.salesCol ||
      activePlotCol === roles.expensesCol ||
      activePlotCol === roles.profitCol
    );
  }, [activePlotCol, dataset.columns, roles.salesCol, roles.expensesCol, roles.profitCol]);

  const scatterData = useMemo(() => {
    if (!activePlotCol) return [];
    const flaggedColRows = new Set(
      anomalies.anomalies
        .filter((a) => a.column === activePlotCol || a.type === 'negative_profit')
        .map((a) => a.rowNumber)
    );
    return dataset.rows
      .map((row, idx) => {
        const rowNumber = idx + 1;
        const val = parseNumericValue(row[activePlotCol]);
        if (val === null) return null;
        return {
          rowNumber,
          value: val,
          isAnomaly: flaggedColRows.has(rowNumber),
        };
      })
      .filter((d): d is { rowNumber: number; value: number; isAnomaly: boolean } => d !== null);
  }, [activePlotCol, dataset.rows, anomalies.anomalies]);

  const filteredAnomalies = useMemo(() => {
    if (severityFilter === 'all') return anomalies.anomalies;
    return anomalies.anomalies.filter((a) => a.severity === severityFilter);
  }, [anomalies.anomalies, severityFilter]);

  return (
    <div className="space-y-6">
      {/* Controls & Summary Header */}
      <div className="dm-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            Statistical Anomaly Detection
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Combines Z-score standard deviations, IQR outlier fences, negative-margin checks, and data integrity rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-[var(--text-secondary)]">Sensitivity:</span>
          <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] p-1">
            {[
              { label: 'Strict (2.0σ)', val: 2.0 },
              { label: 'Standard (2.5σ)', val: 2.5 },
              { label: 'Conservative (3.0σ)', val: 3.0 },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => onThresholdChange(opt.val)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  thresholdSigma === opt.val
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="dm-card p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Unique Flagged Records</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {anomalies.totalFlaggedRows}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            Out of {dataset.rows.length} total rows
          </p>
        </div>
        <div className="dm-card p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Total Anomaly Alerts</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-500 tabular-nums">
            {anomalies.totalAlerts}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Sum of High + Medium + Low
          </p>
        </div>
        <div className="dm-card p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">High Severity</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              anomalies.highSeverityCount > 0 ? 'text-red-500' : 'text-emerald-500'
            }`}
          >
            {anomalies.highSeverityCount}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Extreme outliers or severe losses</p>
        </div>
        <div className="dm-card p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Medium Severity</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              anomalies.mediumSeverityCount > 0 ? 'text-amber-500' : 'text-emerald-500'
            }`}
          >
            {anomalies.mediumSeverityCount}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Statistical deviations, duplicates, critical nulls</p>
        </div>
        <div className="dm-card p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Low Severity</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              anomalies.lowSeverityCount > 0 ? 'text-sky-500' : 'text-emerald-500'
            }`}
          >
            {anomalies.lowSeverityCount}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">Mild IQR variance or optional missing cells</p>
        </div>
      </div>

      {/* Scatter Plot of Distribution */}
      {activePlotCol && scatterData.length > 0 && (
        <div className="dm-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Record-Level Distribution & Outlier Map
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Blue points are within normal range; red points highlight flagged records in {activePlotCol}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="anomaly-col-select" className="text-xs text-[var(--text-secondary)]">
                Metric:
              </label>
              <select
                id="anomaly-col-select"
                value={activePlotCol}
                onChange={(e) => setSelectedPlotCol(e.target.value)}
                className="dm-input rounded-lg px-3 py-1.5 text-xs"
              >
                {numericCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis
                  type="number"
                  dataKey="rowNumber"
                  name="Row"
                  stroke="var(--chart-axis)"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  label={{ value: 'Row #', position: 'insideBottom', offset: -4, fill: 'var(--chart-axis)', fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="value"
                  name={activePlotCol}
                  stroke="var(--chart-axis)"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) =>
                    isActivePlotCurrency ? formatCurrency(Number(v), true) : formatNumber(Number(v), 0)
                  }
                  width={72}
                />
                <ZAxis range={[45, 110]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#475569' }}
                  contentStyle={{
                    backgroundColor: 'var(--tooltip-bg)',
                    borderColor: 'var(--tooltip-border)',
                    borderRadius: '8px',
                    color: 'var(--tooltip-text)',
                    fontSize: '12px',
                  }}
                  formatter={(value, name) => [
                    name === 'Row'
                      ? `#${value}`
                      : isActivePlotCurrency
                        ? formatCurrency(Number(value))
                        : formatNumber(Number(value)),
                    name === 'Row' ? 'Row Index' : activePlotCol,
                  ]}
                />
                <Scatter data={scatterData} name={activePlotCol}>
                  {scatterData.map((entry) => (
                    <Cell
                      key={`pt-${entry.rowNumber}`}
                      fill={entry.isAnomaly ? '#EF4444' : '#3B82F6'}
                      fillOpacity={entry.isAnomaly ? 0.95 : 0.65}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Detailed Anomaly List */}
      <div className="dm-card p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Flagged Records & Explanations
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Each alert states the observed value, expected baseline, and exact reason it was flagged.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--bg-elevated)] p-1">
            {(
              [
                { id: 'all', label: `All (${anomalies.totalAlerts})` },
                { id: 'high', label: `High (${anomalies.highSeverityCount})` },
                { id: 'medium', label: `Medium (${anomalies.mediumSeverityCount})` },
                { id: 'low', label: `Low (${anomalies.lowSeverityCount})` },
              ] as const
            ).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSeverityFilter(lvl.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  severityFilter === lvl.id
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAnomalies.length > 0 ? (
          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredAnomalies.map((item) => {
              const sevColor =
                item.severity === 'high'
                  ? 'text-red-500'
                  : item.severity === 'medium'
                    ? 'text-amber-500'
                    : 'text-sky-500';
              return (
                <div key={item.id} className="py-4 first:pt-2 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-center gap-3 text-sm">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase ${sevColor}`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {item.severity}
                      </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                      Row #{item.rowNumber}
                    </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="font-medium text-[var(--text-primary)]">{item.column}</span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="text-[var(--text-primary)]">Observed: {item.valueLabel}</span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-secondary)]">Expected: {item.expectedRange}</span>
                    {item.zScore !== null && (
                      <>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span className="text-purple-500">z = {item.zScore}</span>
                      </>
                    )}
                  </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{item.reason}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-sm text-[var(--text-secondary)]">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
            <span>
              No anomalies matched this filter at the {thresholdSigma}σ threshold. Try switching to Strict (2.0σ) to inspect milder variations.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
