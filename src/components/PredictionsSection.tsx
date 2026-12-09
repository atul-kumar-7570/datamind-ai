import React from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Info, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { DatasetAnalysis, ForecastResult } from '../types/data';
import { formatCurrency, formatPercent } from '../utils/formatters';

interface PredictionsSectionProps {
  analysis: DatasetAnalysis;
  forecast: ForecastResult;
  targetMetric: 'sales' | 'expenses' | 'profit';
  onTargetMetricChange: (metric: 'sales' | 'expenses' | 'profit') => void;
  horizon: number;
  onHorizonChange: (horizon: number) => void;
}

export const PredictionsSection: React.FC<PredictionsSectionProps> = ({
  analysis,
  forecast,
  targetMetric,
  onTargetMetricChange,
  horizon,
  onHorizonChange,
}) => {
  const chartData = forecast.points.map((pt) => ({
    ...pt,
    bandRange:
      pt.lowerBound !== null && pt.upperBound !== null
        ? [pt.lowerBound, pt.upperBound]
        : null,
  }));

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Predictive Trend Forecasting
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Fits an ordinary least squares (OLS) regression trend with 95% prediction intervals on historical periods.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
            {(
              [
                { key: 'sales', label: 'Sales', enabled: analysis.totals.hasSales },
                { key: 'expenses', label: 'Expenses', enabled: analysis.totals.hasExpenses },
                { key: 'profit', label: 'Profit', enabled: analysis.totals.hasProfit },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={!opt.enabled}
                onClick={() => onTargetMetricChange(opt.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  targetMetric === opt.key
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
            {[3, 4, 6].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onHorizonChange(h)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  horizon === h
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                +{h} Periods
              </button>
            ))}
          </div>
        </div>
      </div>

      {!forecast.available ? (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-8">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-100">
                Forecast Unavailable for Current Configuration
              </h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                {forecast.reasonIfUnavailable}
              </p>
              <p className="mt-3 text-xs text-slate-400">
                This platform never invents synthetic forecasts when historical time series data is missing or too short.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Low Confidence Warning Banner */}
          {forecast.confidenceLabel === 'Low' && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 p-5 text-sm text-amber-100"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              <div>
                <h3 className="font-display text-sm font-semibold text-amber-200">
                  Low Predictive Confidence Warning (R² = {(forecast.rSquared * 100).toFixed(1)}%)
                </h3>
                <p className="mt-1 leading-relaxed text-amber-100/90">
                  The historical {forecast.targetLabel.toLowerCase()} series exhibits high variance or sudden spikes (RMSE {formatCurrency(forecast.rmse)}), so a linear trend explains little of the period-to-period change. Treat the values below strictly as rough directional estimates—not certain outcomes—and inspect flagged anomalies before planning around this forecast.
                </p>
              </div>
            </div>
          )}

          {/* Forecast Metrics Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
              <p className="text-xs font-medium text-slate-400">
                {forecast.confidenceLabel === 'Low'
                  ? `Directional Estimate (+${forecast.forecastHorizon} Periods)`
                  : `Projected Next ${forecast.forecastHorizon} Periods`}
              </p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-50 tabular-nums">
                {formatCurrency(forecast.projectedNextTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                {forecast.projectedChangePct !== null
                  ? `${formatPercent(forecast.projectedChangePct)} vs recent average`
                  : 'Total projected cumulative value'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
              <p className="text-xs font-medium text-slate-400">Trend Trajectory</p>
              <div className="mt-2 flex items-center gap-2">
                {forecast.trendDirection === 'upward' && (
                  <TrendingUp className="h-5 w-5 text-emerald-400" />
                )}
                {forecast.trendDirection === 'downward' && (
                  <TrendingDown className="h-5 w-5 text-red-400" />
                )}
                {forecast.trendDirection === 'flat' && (
                  <Minus className="h-5 w-5 text-slate-400" />
                )}
                <p className="font-mono text-2xl font-semibold text-slate-50 tabular-nums">
                  {forecast.slopePerPeriod >= 0 ? '+' : ''}
                  {formatCurrency(forecast.slopePerPeriod)}
                </p>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Average change per {forecast.granularity}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
              <p className="text-xs font-medium text-slate-400">Model Fit (R²) & Confidence</p>
              <p
                className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                  forecast.confidenceLabel === 'High'
                    ? 'text-emerald-400'
                    : forecast.confidenceLabel === 'Moderate'
                      ? 'text-blue-400'
                      : 'text-amber-400'
                }`}
              >
                {(forecast.rSquared * 100).toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {forecast.confidenceLabel} Confidence · {forecast.historicalCount} periods
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-5">
              <p className="text-xs font-medium text-slate-400">Historical Error (RMSE)</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-200 tabular-nums">
                {formatCurrency(forecast.rmse)}
              </p>
              <p className="mt-1 text-xs text-slate-400 tabular-nums">
                MAE: {formatCurrency(forecast.mae)}
              </p>
            </div>
          </div>

          {/* Forecast Chart */}
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-100">
                  {forecast.targetLabel}: Historical Actuals vs. Regression Forecast
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Solid blue shows observed historical totals; dashed purple shows projected trajectory with 95% confidence range.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-300">
                <span className="text-blue-400">─ Actual</span>
                <span className="text-purple-400">┈ Forecast</span>
              </div>
            </div>

            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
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
                    width={70}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      color: '#F1F5F9',
                      fontSize: '12px',
                    }}
                    formatter={(value, name) => {
                      if (Array.isArray(value)) {
                        return [
                          `${formatCurrency(Number(value[0]))} – ${formatCurrency(Number(value[1]))}`,
                          '95% Interval',
                        ];
                      }
                      return [formatCurrency(Number(value)), String(name)];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="bandRange"
                    name="95% Interval"
                    stroke="none"
                    fill="#A855F7"
                    fillOpacity={0.16}
                  />
                  <Line
                    type="monotone"
                    dataKey="actual"
                    name="Actual"
                    stroke="#3B82F6"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#3B82F6' }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    name="Trend / Forecast"
                    stroke="#A855F7"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 3, fill: '#A855F7' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <p className="text-xs font-medium text-slate-300">Methodology & Interpretation</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{forecast.explanation}</p>
            </div>
          </div>

          {/* Forecast Schedule Table */}
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
            <h3 className="font-display text-base font-semibold text-slate-100">
              Projected Period Schedule
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                    <th className="py-2.5 pr-4">Future Period</th>
                    <th className="py-2.5 pr-4 text-right">Projected {forecast.targetLabel}</th>
                    <th className="py-2.5 pr-4 text-right">95% Lower Bound</th>
                    <th className="py-2.5 text-right">95% Upper Bound</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {forecast.points
                    .filter((p) => p.isForecast)
                    .map((pt) => (
                      <tr key={pt.periodKey} className="hover:bg-slate-900/50">
                        <td className="py-2.5 pr-4 font-medium text-slate-200">{pt.label}</td>
                        <td className="py-2.5 pr-4 text-right font-mono text-xs font-semibold text-purple-300 tabular-nums">
                          {formatCurrency(pt.predicted)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono text-xs text-slate-400 tabular-nums">
                          {formatCurrency(pt.lowerBound)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-xs text-slate-400 tabular-nums">
                          {formatCurrency(pt.upperBound)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
