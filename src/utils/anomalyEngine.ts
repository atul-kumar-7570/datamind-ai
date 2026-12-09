import type {
  AnomalyRecord,
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ParsedDataset,
} from '../types/data';
import { parseNumericValue } from './fileParser';

function fmtNum(val: number, isCurrency: boolean): string {
  if (isCurrency) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(val);
  }
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(val);
}

export function detectAnomalies(
  dataset: ParsedDataset,
  analysis: DatasetAnalysis,
  roles: ColumnRoles,
  thresholdSigma = 2.5
): AnomalySummary {
  const anomalies: AnomalyRecord[] = [];
  const { rows, columns } = dataset;

  const currencyCols = new Set(
    columns
      .filter(
        (c) =>
          c.type === 'currency' ||
          c.name === roles.salesCol ||
          c.name === roles.expensesCol ||
          c.name === roles.profitCol
      )
      .map((c) => c.name)
  );

  // 1. Statistical Outliers (Z-score + IQR fences) across numeric columns
  for (const stat of analysis.numericStats) {
    if (stat.count < 5 || stat.stdDev === 0) continue;

    const iqr = stat.q3 - stat.q1;
    const upperFence = stat.q3 + 1.5 * iqr;
    const lowerFence = stat.q1 - 1.5 * iqr;
    const isCur = currencyCols.has(stat.column);

    rows.forEach((row, idx) => {
      const rowNumber = idx + 1;
      const val = parseNumericValue(row[stat.column]);
      if (val === null) return;

      const z = (val - stat.mean) / stat.stdDev;
      const absZ = Math.abs(z);
      const outsideIqr = iqr > 0 && (val > upperFence || val < lowerFence);

      if (absZ >= thresholdSigma || (outsideIqr && absZ >= thresholdSigma * 0.8)) {
        const direction = val > stat.mean ? 'above' : 'below';
        const severity: 'high' | 'medium' | 'low' =
          absZ >= thresholdSigma + 0.75
            ? 'high'
            : absZ >= thresholdSigma
              ? 'medium'
              : 'low';

        const reasons: string[] = [
          `${stat.column} (${fmtNum(val, isCur)}) is ${absZ.toFixed(2)}σ ${direction} the column mean (${fmtNum(stat.mean, isCur)}).`,
        ];
        if (outsideIqr) {
          reasons.push(
            `Exceeds normal IQR range [${fmtNum(lowerFence, isCur)} to ${fmtNum(upperFence, isCur)}].`
          );
        }

        anomalies.push({
          id: `outlier-${stat.column}-${rowNumber}`,
          rowNumber,
          severity,
          type: 'statistical_outlier',
          column: stat.column,
          valueLabel: fmtNum(val, isCur),
          expectedRange: `${fmtNum(stat.mean - thresholdSigma * stat.stdDev, isCur)} – ${fmtNum(
            stat.mean + thresholdSigma * stat.stdDev,
            isCur
          )}`,
          zScore: Number(z.toFixed(2)),
          reason: reasons.join(' '),
          rowPreview: row,
        });
      }
    });
  }

  // 2. Negative Profit / Expense Overrun Check
  if (roles.salesCol && (roles.expensesCol || roles.profitCol)) {
    rows.forEach((row, idx) => {
      const rowNumber = idx + 1;
      const s = parseNumericValue(row[roles.salesCol!]);
      const e = roles.expensesCol ? parseNumericValue(row[roles.expensesCol]) : null;
      const p = roles.profitCol
        ? parseNumericValue(row[roles.profitCol])
        : s !== null && e !== null
          ? s - e
          : null;

      if (p !== null && p < 0) {
        const alreadyFlagged = anomalies.some(
          (a) => a.rowNumber === rowNumber && a.column === (roles.profitCol ?? roles.expensesCol)
        );
        if (!alreadyFlagged) {
          const marginInfo =
            s !== null && s > 0 ? ` (${((p / s) * 100).toFixed(1)}% margin)` : '';
          const expInfo =
            e !== null && s !== null
              ? ` Expenses (${fmtNum(e, true)}) exceeded Sales (${fmtNum(s, true)}).`
              : '';
          anomalies.push({
            id: `neg-profit-${rowNumber}`,
            rowNumber,
            severity: s !== null && Math.abs(p) > s * 0.15 ? 'high' : 'medium',
            type: 'negative_profit',
            column: roles.profitCol ?? 'Computed Profit',
            valueLabel: fmtNum(p, true),
            expectedRange: '≥ ₹0.00',
            zScore: null,
            reason: `Negative profit recorded${marginInfo}.${expInfo}`,
            rowPreview: row,
          });
        }
      }
    });
  }

  // 3. Duplicate Record Flags
  const dupSet = new Set(analysis.quality.duplicateRowNumbers);
  for (const rowNumber of dupSet) {
    const row = rows[rowNumber - 1];
    if (!row) continue;
    anomalies.push({
      id: `dup-${rowNumber}`,
      rowNumber,
      severity: 'medium',
      type: 'data_quality',
      column: 'Full Row',
      valueLabel: 'Duplicate',
      expectedRange: 'Unique record',
      zScore: null,
      reason: `Row #${rowNumber} is an exact duplicate of an earlier record in the dataset, which may inflate totals.`,
      rowPreview: row,
    });
  }

  // 4. Missing Critical Financial Values (Medium) & Secondary Missing Values (Low)
  const criticalCols = [roles.salesCol, roles.expensesCol, roles.dateCol].filter(
    (c): c is string => Boolean(c)
  );
  const criticalColSet = new Set(criticalCols);

  rows.forEach((row, idx) => {
    const rowNumber = idx + 1;
    const missingCritical = criticalCols.filter((col) => {
      const v = row[col];
      return v === null || v === undefined || String(v).trim() === '';
    });
    if (missingCritical.length > 0) {
      anomalies.push({
        id: `missing-crit-${rowNumber}`,
        rowNumber,
        severity: 'medium',
        type: 'data_quality',
        column: missingCritical.join(', '),
        valueLabel: 'Missing',
        expectedRange: 'Non-empty value',
        zScore: null,
        reason: `Critical field(s) missing in row #${rowNumber}: ${missingCritical.join(', ')}.`,
        rowPreview: row,
      });
    }

    const missingSecondary = columns
      .map((c) => c.name)
      .filter((col) => !criticalColSet.has(col))
      .filter((col) => {
        const v = row[col];
        return v === null || v === undefined || String(v).trim() === '';
      });
    if (missingSecondary.length > 0) {
      anomalies.push({
        id: `missing-sec-${rowNumber}`,
        rowNumber,
        severity: 'low',
        type: 'data_quality',
        column: missingSecondary.join(', '),
        valueLabel: 'Missing',
        expectedRange: 'Non-empty value',
        zScore: null,
        reason: `Optional or descriptive field(s) missing in row #${rowNumber}: ${missingSecondary.join(', ')}.`,
        rowPreview: row,
      });
    }
  });

  // Sort high -> medium -> low, then row number
  const severityRank: Record<AnomalyRecord['severity'], number> = {
    high: 0,
    medium: 1,
    low: 2,
  };
  anomalies.sort((a, b) => {
    if (a.severity !== b.severity) return severityRank[a.severity] - severityRank[b.severity];
    return a.rowNumber - b.rowNumber;
  });

  const flaggedRowSet = new Set(anomalies.map((a) => a.rowNumber));

  return {
    totalFlaggedRows: flaggedRowSet.size,
    totalAlerts: anomalies.length,
    highSeverityCount: anomalies.filter((a) => a.severity === 'high').length,
    mediumSeverityCount: anomalies.filter((a) => a.severity === 'medium').length,
    lowSeverityCount: anomalies.filter((a) => a.severity === 'low').length,
    anomalies,
    flaggedRowSet,
    thresholdSigma,
  };
}
