import type { DatasetAnalysis, ForecastPoint, ForecastResult } from '../types/data';

function getNextPeriodLabels(
  lastKey: string,
  granularity: DatasetAnalysis['granularity'],
  horizon: number
): Array<{ key: string; label: string }> {
  const out: Array<{ key: string; label: string }> = [];

  if (granularity === 'month' && /^\d{4}-\d{2}$/.test(lastKey)) {
    const [yearStr, monthStr] = lastKey.split('-');
    let y = Number(yearStr);
    let m = Number(monthStr) - 1;
    for (let i = 1; i <= horizon; i++) {
      m += 1;
      if (m > 11) {
        m = 0;
        y += 1;
      }
      const d = new Date(y, m, 1);
      out.push({
        key: `${y}-${String(m + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
      });
    }
    return out;
  }

  if (granularity === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(lastKey)) {
    const base = new Date(`${lastKey}T00:00:00Z`);
    for (let i = 1; i <= horizon; i++) {
      const next = new Date(base.getTime() + i * 86400000);
      out.push({
        key: next.toISOString().slice(0, 10),
        label: next.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      });
    }
    return out;
  }

  if (granularity === 'week' && /^\d{4}-W\d{2}$/.test(lastKey)) {
    const [yStr, wStr] = lastKey.split('-W');
    let y = Number(yStr);
    let w = Number(wStr);
    for (let i = 1; i <= horizon; i++) {
      w += 1;
      if (w > 52) {
        w = 1;
        y += 1;
      }
      const key = `${y}-W${String(w).padStart(2, '0')}`;
      out.push({ key, label: key });
    }
    return out;
  }

  for (let i = 1; i <= horizon; i++) {
    out.push({ key: `F+${i}`, label: `Next +${i}` });
  }
  return out;
}

export function generateForecast(
  analysis: DatasetAnalysis,
  targetMetric: 'sales' | 'expenses' | 'profit',
  horizon = 4
): ForecastResult {
  const targetLabel =
    targetMetric === 'sales' ? 'Sales' : targetMetric === 'expenses' ? 'Expenses' : 'Profit';

  const hasMetric =
    (targetMetric === 'sales' && analysis.totals.hasSales) ||
    (targetMetric === 'expenses' && analysis.totals.hasExpenses) ||
    (targetMetric === 'profit' && analysis.totals.hasProfit);

  if (!hasMetric) {
    return {
      available: false,
      reasonIfUnavailable: `No "${targetLabel}" column is mapped in the current dataset. Assign a column in Data Analysis to forecast ${targetLabel}.`,
      targetMetric,
      targetLabel,
      granularity: analysis.granularity,
      historicalCount: 0,
      forecastHorizon: horizon,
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
    };
  }

  if (analysis.granularity === 'sequence') {
    return {
      available: false,
      reasonIfUnavailable:
        'Predictive forecasting requires a valid Date or Time Period column so records can be ordered chronologically. Map a Date column in Data Analysis to enable trend forecasting.',
      targetMetric,
      targetLabel,
      granularity: analysis.granularity,
      historicalCount: analysis.timeSeries.length,
      forecastHorizon: horizon,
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
    };
  }

  const series = analysis.timeSeries;
  const n = series.length;
  if (n < 4) {
    return {
      available: false,
      reasonIfUnavailable: `Insufficient historical periods (${n} detected). At least 4 distinct time periods are required to fit a statistically meaningful regression trend without fabricating results.`,
      targetMetric,
      targetLabel,
      granularity: analysis.granularity,
      historicalCount: n,
      forecastHorizon: horizon,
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
    };
  }

  // Ordinary Least Squares (OLS) Linear Regression on x = 0..n-1
  const yValues = series.map((pt) => pt[targetMetric]);
  const meanX = (n - 1) / 2;
  const meanY = yValues.reduce((a, b) => a + b, 0) / n;

  let ssXY = 0;
  let ssXX = 0;
  for (let i = 0; i < n; i++) {
    ssXY += (i - meanX) * (yValues[i] - meanY);
    ssXX += (i - meanX) * (i - meanX);
  }

  const slope = ssXX !== 0 ? ssXY / ssXX : 0;
  const intercept = meanY - slope * meanX;

  let ssRes = 0;
  let ssTot = 0;
  let sumAbsErr = 0;
  for (let i = 0; i < n; i++) {
    const fitted = intercept + slope * i;
    const err = yValues[i] - fitted;
    ssRes += err * err;
    sumAbsErr += Math.abs(err);
    ssTot += Math.pow(yValues[i] - meanY, 2);
  }

  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const rmse = Math.sqrt(ssRes / n);
  const mae = sumAbsErr / n;
  // Standard error of the estimate (degrees of freedom = n - 2)
  const se = n > 2 ? Math.sqrt(ssRes / (n - 2)) : rmse;

  const points: ForecastPoint[] = series.map((pt, idx) => {
    const fitted = intercept + slope * idx;
    return {
      periodKey: pt.periodKey,
      label: pt.label,
      actual: Number(pt[targetMetric].toFixed(2)),
      predicted: Number(fitted.toFixed(2)),
      lowerBound: null,
      upperBound: null,
      isForecast: false,
    };
  });

  const lastKey = series[n - 1].periodKey;
  const futureLabels = getNextPeriodLabels(lastKey, analysis.granularity, horizon);
  let projectedNextTotal = 0;

  futureLabels.forEach((meta, idx) => {
    const x = n + idx;
    const pred = intercept + slope * x;
    // Prediction interval widens slightly with distance from meanX
    const leverage = 1 + 1 / n + Math.pow(x - meanX, 2) / Math.max(ssXX, 1);
    const margin = 1.96 * se * Math.sqrt(leverage);

    projectedNextTotal += pred;

    points.push({
      periodKey: meta.key,
      label: meta.label,
      actual: null,
      predicted: Number(pred.toFixed(2)),
      lowerBound: Number((pred - margin).toFixed(2)),
      upperBound: Number((pred + margin).toFixed(2)),
      isForecast: true,
    });
  });

  const recentWindow = yValues.slice(-horizon);
  const recentAvg = recentWindow.reduce((a, b) => a + b, 0) / recentWindow.length;
  const projectedAvg = projectedNextTotal / horizon;
  const projectedChangePct =
    recentAvg !== 0 ? ((projectedAvg - recentAvg) / Math.abs(recentAvg)) * 100 : null;

  const relSlope = meanY !== 0 ? Math.abs(slope) / Math.abs(meanY) : 0;
  const trendDirection: ForecastResult['trendDirection'] =
    relSlope < 0.01 ? 'flat' : slope > 0 ? 'upward' : 'downward';

  const confidenceLabel: ForecastResult['confidenceLabel'] =
    rSquared >= 0.7 && n >= 6 ? 'High' : rSquared >= 0.4 ? 'Moderate' : 'Low';

  const unitNoun =
    analysis.granularity === 'day'
      ? 'day'
      : analysis.granularity === 'week'
        ? 'week'
        : 'month';

  const formattedSlope = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.abs(slope));

  const explanation = [
    `Analyzed ${n} historical ${unitNoun}ly periods using ordinary least squares (OLS) linear regression.`,
    trendDirection === 'flat'
      ? `${targetLabel} has remained relatively stable across the observed timeline.`
      : `${targetLabel} shows a ${trendDirection} historical trajectory of approximately ${formattedSlope} per ${unitNoun}.`,
    `Model fit R² is ${(rSquared * 100).toFixed(1)}% (${confidenceLabel} predictive confidence, RMSE ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(rmse)}).`,
    confidenceLabel === 'Low'
      ? 'Low Confidence Warning: Historical volatility or outliers cause weak linear fit (R² < 40%). Treat these figures strictly as directional estimates rather than certain outcomes.'
      : 'Shaded bands represent the 95% statistical prediction interval.',
  ].join(' ');

  return {
    available: true,
    targetMetric,
    targetLabel,
    granularity: analysis.granularity,
    historicalCount: n,
    forecastHorizon: horizon,
    slopePerPeriod: Number(slope.toFixed(2)),
    rSquared: Number(rSquared.toFixed(4)),
    rmse: Number(rmse.toFixed(2)),
    mae: Number(mae.toFixed(2)),
    projectedNextTotal: Number(projectedNextTotal.toFixed(2)),
    projectedChangePct: projectedChangePct !== null ? Number(projectedChangePct.toFixed(1)) : null,
    trendDirection,
    confidenceLabel,
    explanation,
    points,
  };
}
