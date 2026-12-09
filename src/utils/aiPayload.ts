import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  ParsedDataset,
} from '../types/data';

export function buildAiSummaryPayload(
  dataset: ParsedDataset,
  roles: ColumnRoles,
  analysis: DatasetAnalysis,
  anomalies: AnomalySummary,
  forecast: ForecastResult
): Record<string, unknown> {
  return {
    fileName: dataset.fileName,
    currency: 'INR (Indian Rupees, ₹, Indian numbering system)',
    rowCount: dataset.rows.length,
    columnCount: dataset.columns.length,
    columns: dataset.columns.map((c) => ({
      name: c.name,
      type: c.type,
      missingCount: c.missingCount,
      uniqueCount: c.uniqueCount,
    })),
    mappedRoles: roles,
    financialTotals: {
      currency: 'INR',
      totalSales: analysis.totals.hasSales ? analysis.totals.totalSales : null,
      totalExpenses: analysis.totals.hasExpenses ? analysis.totals.totalExpenses : null,
      totalProfit: analysis.totals.hasProfit ? analysis.totals.totalProfit : null,
      formattedTotalSales: analysis.totals.hasSales
        ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(analysis.totals.totalSales)
        : null,
      formattedTotalExpenses: analysis.totals.hasExpenses
        ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(analysis.totals.totalExpenses)
        : null,
      formattedTotalProfit: analysis.totals.hasProfit
        ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(analysis.totals.totalProfit)
        : null,
      profitDerivedFromSalesMinusExpenses: analysis.totals.profitDerived,
      profitMarginPct: analysis.totals.profitMarginPct,
      salesGrowthFirstToLastPeriodPct: analysis.totals.salesGrowthPct,
    },
    dataQuality: {
      qualityScore: analysis.qualityScore,
      totalMissingCells: analysis.quality.totalMissingCells,
      missingRatePct: Number(analysis.quality.missingRatePct.toFixed(2)),
      duplicateRowCount: analysis.quality.duplicateRowCount,
      columnsWithMissingValues: analysis.quality.missingByColumn.filter((m) => m.missingCount > 0),
    },
    topCorrelations: analysis.correlations.strongestPairs.slice(0, 8),
    numericStatistics: analysis.numericStats.map((s) => ({
      column: s.column,
      mean: Number(s.mean.toFixed(2)),
      median: Number(s.median.toFixed(2)),
      stdDev: Number(s.stdDev.toFixed(2)),
      min: s.min,
      max: s.max,
    })),
    categoryBreakdown: analysis.categoryBreakdown.slice(0, 8),
    timeSeriesSummary: {
      granularity: analysis.granularity,
      periodCount: analysis.timeSeries.length,
      recentPeriods: analysis.timeSeries.slice(-10),
    },
    anomalyDetection: {
      thresholdSigma: anomalies.thresholdSigma,
      uniqueFlaggedRows: anomalies.totalFlaggedRows,
      totalAlerts: anomalies.totalAlerts,
      highSeverityCount: anomalies.highSeverityCount,
      mediumSeverityCount: anomalies.mediumSeverityCount,
      lowSeverityCount: anomalies.lowSeverityCount,
      topAnomalies: anomalies.anomalies.slice(0, 10).map((a) => ({
        rowNumber: a.rowNumber,
        severity: a.severity,
        type: a.type,
        column: a.column,
        value: a.valueLabel,
        reason: a.reason,
      })),
    },
    predictiveAnalytics: forecast.available
      ? {
          available: true,
          targetMetric: forecast.targetLabel,
          granularity: forecast.granularity,
          historicalPeriodsUsed: forecast.historicalCount,
          slopePerPeriod: forecast.slopePerPeriod,
          rSquared: forecast.rSquared,
          rmse: forecast.rmse,
          mae: forecast.mae,
          confidenceLevel: forecast.confidenceLabel,
          projectedNextPeriodsTotal: forecast.projectedNextTotal,
          projectedChangePct: forecast.projectedChangePct,
          forecastPeriods: forecast.points.filter((p) => p.isForecast),
        }
      : {
          available: false,
          reason: forecast.reasonIfUnavailable,
        },
  };
}
