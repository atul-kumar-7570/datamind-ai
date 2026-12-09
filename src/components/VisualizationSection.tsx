import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Download,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Lightbulb,
} from 'lucide-react';
import type { ColumnRoles, DatasetAnalysis, ParsedDataset, ThemeMode } from '../types/data';
import { parseNumericValue } from '../utils/fileParser';
import { formatNumber } from '../utils/formatters';
import { downloadChartAsPng } from '../utils/exportUtils';
import { buildAiSummaryPayload } from '../utils/aiPayload';
import { apiRequest } from '../utils/apiClient';
import { MarkdownContent } from './MarkdownContent';

export type ChartKind =
  | 'bar'
  | 'line'
  | 'pie'
  | 'scatter'
  | 'histogram'
  | 'boxplot'
  | 'heatmap';

interface VisualizationSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  theme: ThemeMode;
}

const CHART_COLORS = [
  '#3B82F6',
  '#6366F1',
  '#8B5CF6',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
];

export const VisualizationSection: React.FC<VisualizationSectionProps> = ({
  dataset,
  roles,
  analysis,
  theme,
}) => {
  const numericCols = useMemo(() => {
    const strict = dataset.columns
      .filter((c) => c.type === 'number' || c.type === 'currency')
      .map((c) => c.name);
    // Also detect coercible numeric-string columns (e.g. noisy columns with N/A or '-')
    const coercible = dataset.columns
      .filter((c) => c.type !== 'number' && c.type !== 'currency' && c.type !== 'date' && c.type !== 'boolean')
      .filter((c) => {
        const nonEmpty = dataset.rows
          .map((r) => r[c.name])
          .filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
        if (nonEmpty.length < 2) return false;
        const parsedCount = nonEmpty.filter((v) => parseNumericValue(v) !== null).length;
        return parsedCount >= 2 && parsedCount / nonEmpty.length >= 0.4;
      })
      .map((c) => c.name);
    return [...strict, ...coercible];
  }, [dataset.columns, dataset.rows]);

  const allCols = useMemo(() => dataset.columns.map((c) => c.name), [dataset.columns]);

  // Find the best pair of distinct numeric columns with overlapping non-null values
  const bestScatterPair = useMemo(() => {
    if (numericCols.length < 2) return null;

    // Prefer strongest correlation pair if it has overlapping values
    for (const pair of analysis.correlations.strongestPairs) {
      if (pair.colA !== pair.colB && numericCols.includes(pair.colA) && numericCols.includes(pair.colB) && pair.pairCount >= 2) {
        return { x: pair.colA, y: pair.colB, overlap: pair.pairCount };
      }
    }

    let best: { x: string; y: string; overlap: number } | null = null;
    for (let i = 0; i < numericCols.length; i++) {
      for (let j = i + 1; j < numericCols.length; j++) {
        const colA = numericCols[i];
        const colB = numericCols[j];
        let overlap = 0;
        for (const row of dataset.rows) {
          if (parseNumericValue(row[colA]) !== null && parseNumericValue(row[colB]) !== null) {
            overlap++;
          }
        }
        if (overlap > 0 && (!best || overlap > best.overlap)) {
          best = { x: colA, y: colB, overlap };
        }
      }
    }
    return best;
  }, [numericCols, analysis.correlations.strongestPairs, dataset.rows]);

  const defaultX = roles.categoryCol ?? roles.dateCol ?? allCols[0] ?? '';
  const defaultY = roles.salesCol ?? numericCols[0] ?? '';

  const [chartType, setChartType] = useState<ChartKind>('bar');
  const [xCol, setXCol] = useState<string>(defaultX);
  const [yCol, setYCol] = useState<string>(defaultY);
  const [aggMode, setAggMode] = useState<'sum' | 'avg' | 'count'>('sum');
  const [histBins, setHistBins] = useState<number>(8);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [isExportingPng, setIsExportingPng] = useState(false);

  const [aiExplain, setAiExplain] = useState<string | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  const chartContainerRef = useRef<HTMLDivElement>(null);

  const effectiveX = useMemo(() => {
    if (chartType === 'scatter' || chartType === 'histogram') {
      if (numericCols.includes(xCol)) return xCol;
      return bestScatterPair?.x ?? numericCols[0] ?? '';
    }
    return allCols.includes(xCol) ? xCol : allCols[0] ?? '';
  }, [chartType, xCol, numericCols, allCols, bestScatterPair]);

  const effectiveY = useMemo(() => {
    if (chartType === 'scatter') {
      if (numericCols.includes(yCol) && yCol !== effectiveX) return yCol;
      if (bestScatterPair) {
        if (bestScatterPair.x !== effectiveX) return bestScatterPair.x;
        if (bestScatterPair.y !== effectiveX) return bestScatterPair.y;
      }
      return numericCols.find((c) => c !== effectiveX) ?? numericCols[0] ?? '';
    }
    return numericCols.includes(yCol) ? yCol : numericCols[0] ?? '';
  }, [chartType, yCol, numericCols, effectiveX, bestScatterPair]);

  // Smart recommendations computed directly from dataset schema & Pearson correlations
  const recommendations = useMemo(() => {
    const recs: Array<{
      label: string;
      reason: string;
      type: ChartKind;
      x: string;
      y: string;
    }> = [];

    if (roles.categoryCol && (roles.salesCol || numericCols[0])) {
      const y = roles.salesCol ?? numericCols[0];
      recs.push({
        label: `${y} by ${roles.categoryCol}`,
        reason: 'Compare category totals side by side',
        type: 'bar',
        x: roles.categoryCol,
        y,
      });
    }

    if (roles.dateCol && (roles.salesCol || numericCols[0])) {
      const y = roles.salesCol ?? numericCols[0];
      recs.push({
        label: `${y} Trend over ${roles.dateCol}`,
        reason: 'Track chronological trajectory',
        type: 'line',
        x: roles.dateCol,
        y,
      });
    }

    const topCorr = analysis.correlations.strongestPairs[0];
    if (topCorr) {
      recs.push({
        label: `${topCorr.colA} vs ${topCorr.colB}`,
        reason: `Strongest Pearson correlation (r = ${topCorr.r})`,
        type: 'scatter',
        x: topCorr.colA,
        y: topCorr.colB,
      });
    }

    if (numericCols[0]) {
      recs.push({
        label: `${numericCols[0]} Distribution`,
        reason: 'Inspect skewness, spread, and outliers',
        type: 'histogram',
        x: numericCols[0],
        y: numericCols[0],
      });
    }

    if (numericCols.length >= 2) {
      recs.push({
        label: 'Feature Correlation Matrix',
        reason: `Pairwise relationships across ${Math.min(numericCols.length, 14)} numeric columns`,
        type: 'heatmap',
        x: numericCols[0],
        y: numericCols[1],
      });
    }

    return recs.slice(0, 4);
  }, [roles, numericCols, analysis.correlations.strongestPairs]);

  // Build chart dataset from actual rows
  const aggregatedData = useMemo(() => {
    if (!effectiveX) return [];
    const groups = new Map<string, { label: string; sum: number; count: number }>();
    for (const row of dataset.rows) {
      const rawX = row[effectiveX];
      const key = rawX === null || rawX === undefined || String(rawX).trim() === '' ? '(Empty)' : String(rawX).trim();
      const valY = effectiveY ? parseNumericValue(row[effectiveY]) : null;
      const existing = groups.get(key) ?? { label: key, sum: 0, count: 0 };
      if (aggMode === 'count') {
        existing.count += 1;
        existing.sum += 1;
      } else if (valY !== null) {
        existing.sum += valY;
        existing.count += 1;
      }
      groups.set(key, existing);
    }

    const list = Array.from(groups.values()).map((g) => ({
      name: g.label,
      value:
        aggMode === 'avg'
          ? g.count > 0
            ? Number((g.sum / g.count).toFixed(2))
            : 0
          : Number(g.sum.toFixed(2)),
      count: g.count,
    }));

    if (chartType === 'bar' || chartType === 'pie') {
      list.sort((a, b) => b.value - a.value);
    }
    return list.slice(0, chartType === 'pie' ? 8 : 24);
  }, [dataset.rows, effectiveX, effectiveY, aggMode, chartType]);

  const scatterResult = useMemo(() => {
    if (!effectiveX || !effectiveY) {
      return { points: [] as Array<{ x: number; y: number; rowNumber: number }>, totalOverlap: 0, skippedRows: dataset.rows.length, xValidCount: 0, yValidCount: 0 };
    }
    let xValidCount = 0;
    let yValidCount = 0;
    const points: Array<{ x: number; y: number; rowNumber: number }> = [];
    dataset.rows.forEach((row, idx) => {
      const vx = parseNumericValue(row[effectiveX]);
      const vy = parseNumericValue(row[effectiveY]);
      if (vx !== null) xValidCount++;
      if (vy !== null) yValidCount++;
      if (vx !== null && vy !== null) {
        points.push({ x: vx, y: vy, rowNumber: idx + 1 });
      }
    });
    return {
      points: points.slice(0, 500),
      totalOverlap: points.length,
      skippedRows: dataset.rows.length - points.length,
      xValidCount,
      yValidCount,
    };
  }, [dataset.rows, effectiveX, effectiveY]);

  const scatterData = scatterResult.points;

  const histogramData = useMemo(() => {
    const targetCol = numericCols.includes(effectiveX) ? effectiveX : effectiveY;
    if (!targetCol) return [];
    const vals = dataset.rows
      .map((r) => parseNumericValue(r[targetCol]))
      .filter((v): v is number => v !== null);
    if (vals.length === 0) return [];
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (min === max) {
      return [{ range: formatNumber(min, 2), count: vals.length }];
    }
    const bins = Math.max(3, Math.min(20, histBins));
    const step = (max - min) / bins;
    const counts = new Array<number>(bins).fill(0);
    for (const v of vals) {
      const idx = Math.min(bins - 1, Math.floor((v - min) / step));
      counts[idx]++;
    }
    return counts.map((c, i) => {
      const lo = min + i * step;
      const hi = lo + step;
      return {
        range: `${formatNumber(lo, 0)}–${formatNumber(hi, 0)}`,
        count: c,
      };
    });
  }, [dataset.rows, effectiveX, effectiveY, numericCols, histBins]);

  const boxPlotStats = useMemo(() => {
    return analysis.numericStats.slice(0, 6).map((s) => {
      const iqr = s.q3 - s.q1;
      const lowerFence = s.q1 - 1.5 * iqr;
      const upperFence = s.q3 + 1.5 * iqr;
      const vals = dataset.rows
        .map((r) => parseNumericValue(r[s.column]))
        .filter((v): v is number => v !== null);
      const nonOutliers = vals.filter((v) => v >= lowerFence && v <= upperFence);
      const whiskerLow = nonOutliers.length > 0 ? Math.min(...nonOutliers) : s.min;
      const whiskerHigh = nonOutliers.length > 0 ? Math.max(...nonOutliers) : s.max;
      const outliers = vals.filter((v) => v < lowerFence || v > upperFence).slice(0, 15);
      return { ...s, whiskerLow, whiskerHigh, outliers };
    });
  }, [analysis.numericStats, dataset.rows]);

  const resolvedTitle = useMemo(() => {
    if (customTitle.trim()) return customTitle.trim();
    if (chartType === 'heatmap') return 'Pearson Correlation Heatmap';
    if (chartType === 'boxplot') return 'Numeric Distribution Box Plots (Quartiles & Outliers)';
    if (chartType === 'histogram') {
      const col = numericCols.includes(effectiveX) ? effectiveX : effectiveY;
      return `Frequency Distribution of ${col}`;
    }
    if (chartType === 'scatter') return `${effectiveY} vs ${effectiveX}`;
    if (chartType === 'pie') return `${effectiveY || 'Record'} Share by ${effectiveX}`;
    return `${aggMode === 'count' ? 'Count' : aggMode === 'avg' ? 'Average' : 'Total'} ${
      aggMode === 'count' ? 'Records' : effectiveY
    } by ${effectiveX}`;
  }, [customTitle, chartType, effectiveX, effectiveY, aggMode, numericCols]);

  const handleExplainChart = async () => {
    setIsExplaining(true);
    setExplainError(null);
    try {
      const sampleData =
        chartType === 'scatter'
          ? scatterData.slice(0, 30)
          : chartType === 'histogram'
            ? histogramData
            : chartType === 'boxplot'
              ? boxPlotStats.map((b) => ({
                  column: b.column,
                  min: b.min,
                  q1: b.q1,
                  median: b.median,
                  q3: b.q3,
                  max: b.max,
                  outlierCount: b.outliers.length,
                }))
              : chartType === 'heatmap'
                ? analysis.correlations.strongestPairs
                : aggregatedData;

      const data = await apiRequest<{ explanation?: string }>('/api/chart-explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName: dataset.fileName,
          chartType,
          title: resolvedTitle,
          xCol: effectiveX,
          yCol: effectiveY,
          sampleData,
          summary: buildAiSummaryPayload(
            dataset,
            roles,
            analysis,
            {
              totalFlaggedRows: 0,
              totalAlerts: 0,
              highSeverityCount: 0,
              mediumSeverityCount: 0,
              lowSeverityCount: 0,
              anomalies: [],
              flaggedRowSet: new Set(),
              thresholdSigma: 2.5,
            },
            {
              available: false,
              targetMetric: 'sales',
              targetLabel: 'Sales',
              granularity: analysis.granularity,
              historicalCount: 0,
              forecastHorizon: 4,
              slopePerPeriod: 0,
              rSquared: 0,
              rmse: 0,
              mae: 0,
              projectedNextTotal: 0,
              projectedChangePct: null,
              trendDirection: 'flat',
              confidenceLabel: 'Low',
              explanation: '',
              points: [],
            }
          ),
        }),
      });
      if (!data.explanation) {
        throw new Error('AI service returned an empty chart explanation.');
      }
      setAiExplain(data.explanation);
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Unable to generate chart explanation.');
    } finally {
      setIsExplaining(false);
    }
  };

  const handleDownloadPng = async () => {
    setIsExportingPng(true);
    try {
      await downloadChartAsPng(
        chartContainerRef.current,
        `datamind_${chartType}_${dataset.fileName.replace(/\.[^/.]+$/, '')}.png`,
        theme === 'dark' ? '#0e1526' : '#ffffff'
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const tooltipStyle = {
    backgroundColor: 'var(--tooltip-bg)',
    borderColor: 'var(--tooltip-border)',
    borderRadius: '8px',
    color: 'var(--tooltip-text)',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* AI / Schema Chart Recommendations */}
      {recommendations.length > 0 && (
        <div className="dm-card p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
            <span>Recommended Visualizations for {dataset.fileName}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recommendations.map((rec, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setChartType(rec.type);
                  setXCol(rec.x);
                  setYCol(rec.y);
                  setAiExplain(null);
                }}
                className="dm-card-interactive rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-left cursor-pointer"
              >
                <span className="font-mono text-[10px] uppercase text-blue-500">{rec.type}</span>
                <p className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">{rec.label}</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{rec.reason}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Builder Controls */}
      <div className="dm-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/12 text-blue-500">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Interactive Chart Studio
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Configure axes, aggregations, and chart types using live values from your dataset.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {chartType !== 'heatmap' && (
              <button
                type="button"
                disabled={isExportingPng}
                onClick={handleDownloadPng}
                className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isExportingPng ? 'Exporting...' : 'Download PNG'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isExplaining}
              onClick={handleExplainChart}
              className="dm-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              {isExplaining ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{isExplaining ? 'Explaining...' : 'Explain Chart with AI'}</span>
            </button>
          </div>
        </div>

        {/* Chart Type Tabs */}
        <div className="mt-4 inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
          {(
            [
              { id: 'bar', label: 'Bar' },
              { id: 'line', label: 'Line' },
              { id: 'pie', label: 'Pie / Donut' },
              { id: 'scatter', label: 'Scatter' },
              { id: 'histogram', label: 'Histogram' },
              { id: 'boxplot', label: 'Box Plot' },
              { id: 'heatmap', label: 'Correlation Heatmap' },
            ] as Array<{ id: ChartKind; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setChartType(t.id);
                setAiExplain(null);
                if (t.id === 'scatter' && bestScatterPair) {
                  if (!numericCols.includes(xCol)) setXCol(bestScatterPair.x);
                  if (!numericCols.includes(yCol) || yCol === (numericCols.includes(xCol) ? xCol : bestScatterPair.x)) {
                    setYCol(bestScatterPair.y);
                  }
                } else if (t.id === 'histogram' && !numericCols.includes(xCol) && numericCols[0]) {
                  setXCol(numericCols[0]);
                }
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                chartType === t.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Column & Title Selectors */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {chartType !== 'heatmap' && chartType !== 'boxplot' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {chartType === 'histogram' ? 'Numeric Column' : 'X-Axis / Category'}
              </label>
              <select
                value={effectiveX}
                onChange={(e) => setXCol(e.target.value)}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                {(chartType === 'scatter' || chartType === 'histogram' ? numericCols : allCols).map(
                  (col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  )
                )}
              </select>
            </div>
          )}

          {(chartType === 'bar' || chartType === 'line' || chartType === 'pie' || chartType === 'scatter') && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Y-Axis / Metric
              </label>
              <select
                value={effectiveY}
                onChange={(e) => setYCol(e.target.value)}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                {numericCols.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(chartType === 'bar' || chartType === 'line' || chartType === 'pie') && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Aggregation
              </label>
              <select
                value={aggMode}
                onChange={(e) => setAggMode(e.target.value as 'sum' | 'avg' | 'count')}
                className="dm-input w-full rounded-lg px-3 py-2 text-xs"
              >
                <option value="sum">Sum</option>
                <option value="avg">Average (Mean)</option>
                <option value="count">Record Count</option>
              </select>
            </div>
          )}

          {chartType === 'histogram' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Bins ({histBins})
              </label>
              <input
                type="range"
                min={4}
                max={16}
                value={histBins}
                onChange={(e) => setHistBins(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Chart Title (optional)
            </label>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={resolvedTitle}
              className="dm-input w-full rounded-lg px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Rendered Chart Surface */}
        <div ref={chartContainerRef} className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <h3 className="mb-4 font-display text-sm font-semibold text-[var(--text-primary)]">
            {resolvedTitle}
          </h3>

          {chartType === 'bar' && (
            <div className="h-[360px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={aggregatedData} margin={{ top: 10, right: 16, left: 8, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                  <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="value" name={aggMode === 'count' ? 'Count' : effectiveY} fill="#3B82F6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {chartType === 'line' && (
            <div className="h-[360px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={aggregatedData} margin={{ top: 10, right: 16, left: 8, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                  <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line type="monotone" dataKey="value" name={effectiveY} stroke="#6366F1" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {chartType === 'pie' && (
            <div className="h-[360px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip contentStyle={tooltipStyle} />
                  <Pie
                    data={aggregatedData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={65}
                    outerRadius={125}
                    paddingAngle={2}
                    label={({ name, percent }) => `${String(name).slice(0, 14)} (${((percent ?? 0) * 100).toFixed(0)}%)`}
                  >
                    {aggregatedData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          {chartType === 'scatter' && (
            numericCols.length < 2 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-8 text-center">
                <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Scatter Plot Not Available for This Dataset
                </p>
                <p className="mx-auto mt-1.5 max-w-lg text-xs text-[var(--text-secondary)]">
                  {numericCols.length === 1
                    ? `Only 1 numeric column ("${numericCols[0]}") was detected. A scatter plot compares two numeric variables.`
                    : 'No numeric columns were detected in this dataset.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    className="dm-input rounded-lg px-3 py-1.5 text-xs font-medium hover:border-blue-500/50 cursor-pointer"
                  >
                    Switch to Bar Chart
                  </button>
                  {numericCols.length === 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setXCol(numericCols[0]);
                        setChartType('histogram');
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 cursor-pointer"
                    >
                      Plot {numericCols[0]} Histogram
                    </button>
                  )}
                </div>
              </div>
            ) : scatterData.length > 0 ? (
              <div>
                {scatterResult.skippedRows > 0 && (
                  <p className="mb-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                    Showing {scatterResult.totalOverlap} overlapping numeric pair(s) ({scatterResult.skippedRows} row(s) skipped due to missing or non-numeric values).
                  </p>
                )}
                <div className="h-[360px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 20, left: 12, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                      <XAxis
                        type="number"
                        dataKey="x"
                        name={effectiveX}
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        label={{ value: effectiveX, position: 'insideBottom', offset: -12, fill: 'var(--chart-axis)', fontSize: 11 }}
                      />
                      <YAxis
                        type="number"
                        dataKey="y"
                        name={effectiveY}
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        label={{ value: effectiveY, angle: -90, position: 'insideLeft', fill: 'var(--chart-axis)', fontSize: 11 }}
                      />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} />
                      <Scatter name={`${effectiveX} vs ${effectiveY}`} data={scatterData} fill="#8B5CF6" />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-8 text-center">
                <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  No Overlapping Numeric Pairs Found Between &ldquo;{effectiveX}&rdquo; and &ldquo;{effectiveY}&rdquo;
                </p>
                <p className="mx-auto mt-1.5 max-w-lg text-xs text-[var(--text-secondary)] tabular-nums">
                  &ldquo;{effectiveX}&rdquo; has {scatterResult.xValidCount} numeric value(s) and &ldquo;{effectiveY}&rdquo; has {scatterResult.yValidCount} numeric value(s), with 0 rows containing both simultaneously.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {bestScatterPair && (
                    <button
                      type="button"
                      onClick={() => {
                        setXCol(bestScatterPair.x);
                        setYCol(bestScatterPair.y);
                      }}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 cursor-pointer"
                    >
                      Use Overlapping Pair ({bestScatterPair.x} vs {bestScatterPair.y})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    className="dm-input rounded-lg px-3 py-1.5 text-xs font-medium hover:border-blue-500/50 cursor-pointer"
                  >
                    Switch to Bar Chart
                  </button>
                </div>
              </div>
            )
          )}

          {chartType === 'histogram' && (
            histogramData.length > 0 ? (
              <div className="h-[360px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={histogramData} margin={{ top: 10, right: 16, left: 8, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis dataKey="range" stroke="var(--chart-axis)" fontSize={10} tickLine={false} />
                    <YAxis stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="count" name="Frequency" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-[var(--text-muted)]">
                No numeric data available for histogram binning.
              </p>
            )
          )}

          {chartType === 'boxplot' && (
            boxPlotStats.length > 0 ? (
              <div className="overflow-x-auto">
                <svg viewBox="0 0 760 280" className="w-full min-w-[540px] h-[280px]">
                  {boxPlotStats.map((stat, idx) => {
                    const colWidth = 760 / boxPlotStats.length;
                    const cx = colWidth * idx + colWidth / 2;
                    const span = Math.max(stat.max - stat.min, 1e-9);
                    const yMap = (v: number) => 225 - ((v - stat.min) / span) * 180;
                    const yHigh = yMap(stat.whiskerHigh);
                    const yLow = yMap(stat.whiskerLow);
                    const yQ3 = yMap(stat.q3);
                    const yQ1 = yMap(stat.q1);
                    const yMed = yMap(stat.median);
                    const boxH = Math.max(4, yQ1 - yQ3);

                    return (
                      <g key={stat.column}>
                        <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke="#64748B" strokeWidth={1.5} />
                        <line x1={cx - 14} y1={yHigh} x2={cx + 14} y2={yHigh} stroke="#64748B" strokeWidth={1.5} />
                        <line x1={cx - 14} y1={yLow} x2={cx + 14} y2={yLow} stroke="#64748B" strokeWidth={1.5} />
                        <rect
                          x={cx - 22}
                          y={yQ3}
                          width={44}
                          height={boxH}
                          rx={4}
                          fill="rgba(59, 130, 246, 0.25)"
                          stroke="#3B82F6"
                          strokeWidth={1.8}
                        />
                        <line x1={cx - 22} y1={yMed} x2={cx + 22} y2={yMed} stroke="#10B981" strokeWidth={2.5} />
                        {stat.outliers.map((ov, oIdx) => (
                          <circle key={oIdx} cx={cx} cy={yMap(ov)} r={3} fill="#F59E0B" />
                        ))}
                        <text
                          x={cx}
                          y={254}
                          textAnchor="middle"
                          fill="currentColor"
                          className="text-[11px] fill-[var(--text-primary)]"
                        >
                          {stat.column.length > 12 ? `${stat.column.slice(0, 11)}…` : stat.column}
                        </text>
                        <text
                          x={cx}
                          y={270}
                          textAnchor="middle"
                          className="text-[10px] font-mono fill-[var(--text-muted)]"
                        >
                          Med {formatNumber(stat.median, 1)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-[var(--text-muted)]">
                Box plots require at least one numeric column.
              </p>
            )
          )}

          {chartType === 'heatmap' && (
            analysis.correlations.columns.length >= 2 ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                  <span>Pearson r scale:</span>
                  <div className="flex items-center gap-2 font-mono">
                    <span className="text-red-400">-1.0 (Inverse)</span>
                    <div className="h-2 w-28 rounded-full bg-gradient-to-r from-red-500/80 via-slate-500/20 to-blue-500/80" />
                    <span className="text-blue-500">+1.0 (Direct)</span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="p-2 text-left text-[var(--text-muted)]">Feature</th>
                      {analysis.correlations.columns.map((col) => (
                        <th key={col} className="p-2 text-center font-mono text-[11px] text-[var(--text-secondary)]">
                          {col.length > 10 ? `${col.slice(0, 9)}…` : col}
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
                              title={`${rowCol} × ${analysis.correlations.columns[j]}: r = ${val}`}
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
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-[var(--text-muted)]">
                Correlation heatmap requires at least 2 numeric columns.
              </p>
            )
          )}
        </div>

        {/* AI Chart Explanation Output */}
        {explainError && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{explainError}</span>
          </div>
        )}
        {aiExplain && (
          <div className="mt-4 rounded-xl border border-blue-500/30 bg-blue-500/5 p-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-blue-500">
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Chart Interpretation</span>
            </div>
            <MarkdownContent content={aiExplain} />
          </div>
        )}
      </div>
    </div>
  );
};
