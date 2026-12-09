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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Statistical Anomaly Detection
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Combines Z-score standard deviations, IQR outlier fences, negative-margin checks, and data integrity rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-slate-400">Sensitivity:</span>
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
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
                    : 'text-slate-400 hover:text-slate-200'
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
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">Unique Flagged Records</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
            {anomalies.totalFlaggedRows}
          </p>
          <p className="mt-1 text-xs text-slate-400 tabular-nums">
            Out of {dataset.rows.length} total rows
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">Total Anomaly Alerts</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
            {anomalies.totalAlerts}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sum of High + Medium + Low
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">High Severity</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              anomalies.highSeverityCount > 0 ? 'text-red-400' : 'text-emerald-400'
            }`}
          >
            {anomalies.highSeverityCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Extreme outliers or severe losses</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">Medium Severity</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              anomalies.mediumSeverityCount > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {anomalies.mediumSeverityCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Statistical deviations, duplicates, critical nulls</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
          <p className="text-xs font-medium text-slate-400">Low Severity</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              anomalies.lowSeverityCount > 0 ? 'text-sky-400' : 'text-emerald-400'
            }`}
          >
            {anomalies.lowSeverityCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Mild IQR variance or optional missing cells</p>
        </div>
      </div>

      {/* Scatter Plot of Distribution */}
      {activePlotCol && scatterData.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Record-Level Distribution & Outlier Map
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Blue points are within normal range; red points highlight flagged records in {activePlotCol}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="anomaly-col-select" className="text-xs text-slate-400">
                Metric:
              </label>
              <select
                id="anomaly-col-select"
                value={activePlotCol}
                onChange={(e) => setSelectedPlotCol(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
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
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis
                  type="number"
                  dataKey="rowNumber"
                  name="Row"
                  stroke="#64748B"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  label={{ value: 'Row #', position: 'insideBottom', offset: -4, fill: '#64748B', fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="value"
                  name={activePlotCol}
                  stroke="#64748B"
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
                    backgroundColor: '#0F172A',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#F1F5F9',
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
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Flagged Records & Explanations
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Each alert states the observed value, expected baseline, and exact reason it was flagged.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900 p-1">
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
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAnomalies.length > 0 ? (
          <div className="divide-y divide-slate-800">
            {filteredAnomalies.map((item) => {
              const sevColor =
                item.severity === 'high'
                  ? 'text-red-400'
                  : item.severity === 'medium'
                    ? 'text-amber-400'
                    : 'text-sky-400';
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
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-xs text-slate-300 tabular-nums">
                      Row #{item.rowNumber}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="font-medium text-slate-100">{item.column}</span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <span className="text-slate-200">Observed: {item.valueLabel}</span>
                    <span className="text-slate-500">·</span>
                    <span className="text-slate-400">Expected: {item.expectedRange}</span>
                    {item.zScore !== null && (
                      <>
                        <span className="text-slate-500">·</span>
                        <span className="text-purple-400">z = {item.zScore}</span>
                      </>
                    )}
                  </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.reason}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/50 p-5 text-sm text-slate-300">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>
              No anomalies matched this filter at the {thresholdSigma}σ threshold. Try switching to Strict (2.0σ) to inspect milder variations.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
