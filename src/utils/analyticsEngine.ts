import type {
  CategoryBreakdownItem,
  ColumnRoles,
  CorrelationMatrix,
  CorrelationPair,
  DataQualityReport,
  DatasetAnalysis,
  NumericColumnStats,
  ParsedDataset,
  TimeSeriesPoint,
} from '../types/data';
import { parseDateValue, parseNumericValue } from './fileParser';

function computeMedian(sorted: number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function computeQuantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function getIsoWeekKey(date: Date): { key: string; label: string } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const key = `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return { key, label: key };
}

export function analyzeDataset(dataset: ParsedDataset, roles: ColumnRoles): DatasetAnalysis {
  const { rows, columns } = dataset;
  const totalRows = rows.length;
  const totalColumns = columns.length;
  const totalCells = totalRows * totalColumns;

  // 1. Quality audit: missing values & duplicates
  const missingByColumn = columns.map((col) => {
    let missingCount = 0;
    for (const row of rows) {
      const v = row[col.name];
      if (v === null || v === undefined || String(v).trim() === '') {
        missingCount++;
      }
    }
    return {
      column: col.name,
      missingCount,
      missingPct: totalRows > 0 ? (missingCount / totalRows) * 100 : 0,
    };
  });

  const totalMissingCells = missingByColumn.reduce((acc, c) => acc + c.missingCount, 0);

  const seenHashes = new Map<string, number>();
  const duplicateRowNumbers: number[] = [];
  const rowsWithMissingValues: number[] = [];

  rows.forEach((row, idx) => {
    const rowNum = idx + 1;
    let hasMissing = false;
    const signatureParts: string[] = [];
    for (const col of columns) {
      const val = row[col.name];
      if (val === null || val === undefined || String(val).trim() === '') {
        hasMissing = true;
        signatureParts.push('__NULL__');
      } else {
        signatureParts.push(String(val).trim());
      }
    }
    if (hasMissing) rowsWithMissingValues.push(rowNum);
    const hash = signatureParts.join('||');
    if (seenHashes.has(hash)) {
      duplicateRowNumbers.push(rowNum);
    } else {
      seenHashes.set(hash, rowNum);
    }
  });

  const quality: DataQualityReport = {
    totalRows,
    totalColumns,
    totalCells,
    totalMissingCells,
    missingRatePct: totalCells > 0 ? (totalMissingCells / totalCells) * 100 : 0,
    missingByColumn,
    duplicateRowCount: duplicateRowNumbers.length,
    duplicateRowNumbers,
    rowsWithMissingValues,
  };

  const qualityScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        100 -
          quality.missingRatePct * 1.4 -
          (totalRows > 0 ? (quality.duplicateRowCount / totalRows) * 40 : 0)
      )
    )
  );

  // 2. Numeric column statistics & Pearson correlations
  const numericCols = columns.filter((c) => c.type === 'number' || c.type === 'currency');
  const numericStats: NumericColumnStats[] = numericCols.map((col) => {
    const vals: number[] = [];
    for (const row of rows) {
      const n = parseNumericValue(row[col.name]);
      if (n !== null) vals.push(n);
    }
    const sorted = [...vals].sort((a, b) => a - b);
    const count = vals.length;
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = count > 0 ? sum / count : 0;
    const variance =
      count > 1 ? vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (count - 1) : 0;

    return {
      column: col.name,
      count,
      missing: totalRows - count,
      sum,
      mean,
      median: computeMedian(sorted),
      stdDev: Math.sqrt(variance),
      min: count > 0 ? sorted[0] : 0,
      max: count > 0 ? sorted[sorted.length - 1] : 0,
      q1: computeQuantile(sorted, 0.25),
      q3: computeQuantile(sorted, 0.75),
    };
  });

  // 3. Financial totals
  const hasSales = Boolean(roles.salesCol);
  const hasExpenses = Boolean(roles.expensesCol);
  const hasDirectProfit = Boolean(roles.profitCol);

  let totalSales = 0;
  let salesValidCount = 0;
  let totalExpenses = 0;
  let expensesValidCount = 0;
  let totalProfit = 0;

  for (const row of rows) {
    const s = roles.salesCol ? parseNumericValue(row[roles.salesCol]) : null;
    const e = roles.expensesCol ? parseNumericValue(row[roles.expensesCol]) : null;
    const p = roles.profitCol ? parseNumericValue(row[roles.profitCol]) : null;

    if (s !== null) {
      totalSales += s;
      salesValidCount++;
    }
    if (e !== null) {
      totalExpenses += e;
      expensesValidCount++;
    }

    if (hasDirectProfit) {
      if (p !== null) totalProfit += p;
    } else if (hasSales && hasExpenses) {
      if (s !== null || e !== null) {
        totalProfit += (s ?? 0) - (e ?? 0);
      }
    }
  }

  const profitDerived = !hasDirectProfit && hasSales && hasExpenses;
  const hasProfit = hasDirectProfit || profitDerived;
  const profitMarginPct = hasProfit && hasSales && totalSales !== 0 ? (totalProfit / totalSales) * 100 : null;

  // 4. Time-series aggregation
  let granularity: DatasetAnalysis['granularity'] = 'sequence';
  const timeSeriesMap = new Map<string, { label: string; sales: number; expenses: number; profit: number; count: number; sortKey: string }>();

  const datedRows = roles.dateCol
    ? rows
        .map((row, idx) => ({
          row,
          idx,
          date: parseDateValue(row[roles.dateCol!]),
        }))
        .filter((item): item is { row: typeof rows[number]; idx: number; date: Date } => item.date !== null)
    : [];

  if (datedRows.length >= 2) {
    const timestamps = datedRows.map((d) => d.date.getTime());
    const minTs = Math.min(...timestamps);
    const maxTs = Math.max(...timestamps);
    const spanDays = (maxTs - minTs) / 86400000;

    if (spanDays <= 45) granularity = 'day';
    else if (spanDays <= 180) granularity = 'week';
    else granularity = 'month';

    for (const item of datedRows) {
      let key = '';
      let label = '';
      if (granularity === 'day') {
        key = item.date.toISOString().slice(0, 10);
        label = item.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      } else if (granularity === 'week') {
        const wk = getIsoWeekKey(item.date);
        key = wk.key;
        label = wk.label;
      } else {
        key = `${item.date.getFullYear()}-${String(item.date.getMonth() + 1).padStart(2, '0')}`;
        label = item.date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      }

      const s = roles.salesCol ? parseNumericValue(item.row[roles.salesCol]) ?? 0 : 0;
      const e = roles.expensesCol ? parseNumericValue(item.row[roles.expensesCol]) ?? 0 : 0;
      const p = hasDirectProfit
        ? parseNumericValue(item.row[roles.profitCol!]) ?? 0
        : hasSales && hasExpenses
          ? s - e
          : 0;

      const existing = timeSeriesMap.get(key);
      if (existing) {
        existing.sales += s;
        existing.expenses += e;
        existing.profit += p;
        existing.count += 1;
      } else {
        timeSeriesMap.set(key, { label, sales: s, expenses: e, profit: p, count: 1, sortKey: key });
      }
    }
  } else {
    // Fallback: bucket by row index if no date column is mapped (or < 2 valid dates)
    const bucketSize = Math.max(1, Math.ceil(totalRows / 20));
    rows.forEach((row, idx) => {
      const bucketIdx = Math.floor(idx / bucketSize);
      const key = String(bucketIdx).padStart(4, '0');
      const label = bucketSize === 1 ? `Row ${idx + 1}` : `Rows ${bucketIdx * bucketSize + 1}-${Math.min((bucketIdx + 1) * bucketSize, totalRows)}`;
      const s = roles.salesCol ? parseNumericValue(row[roles.salesCol]) ?? 0 : 0;
      const e = roles.expensesCol ? parseNumericValue(row[roles.expensesCol]) ?? 0 : 0;
      const p = hasDirectProfit
        ? parseNumericValue(row[roles.profitCol!]) ?? 0
        : hasSales && hasExpenses
          ? s - e
          : 0;

      const existing = timeSeriesMap.get(key);
      if (existing) {
        existing.sales += s;
        existing.expenses += e;
        existing.profit += p;
        existing.count += 1;
      } else {
        timeSeriesMap.set(key, { label, sales: s, expenses: e, profit: p, count: 1, sortKey: key });
      }
    });
  }

  const timeSeries: TimeSeriesPoint[] = Array.from(timeSeriesMap.values())
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((item) => ({
      periodKey: item.sortKey,
      label: item.label,
      sales: Number(item.sales.toFixed(2)),
      expenses: Number(item.expenses.toFixed(2)),
      profit: Number(item.profit.toFixed(2)),
      recordCount: item.count,
    }));

  // Period-over-period sales growth (first half vs second half or latest vs earliest)
  let salesGrowthPct: number | null = null;
  if (hasSales && timeSeries.length >= 2) {
    const first = timeSeries[0].sales;
    const last = timeSeries[timeSeries.length - 1].sales;
    if (first !== 0) {
      salesGrowthPct = ((last - first) / Math.abs(first)) * 100;
    }
  }

  // 5. Category breakdown
  const catMap = new Map<string, { sales: number; expenses: number; profit: number; count: number }>();
  if (roles.categoryCol) {
    for (const row of rows) {
      const rawCat = row[roles.categoryCol];
      const cat = rawCat === null || rawCat === undefined || String(rawCat).trim() === '' ? '(Uncategorized)' : String(rawCat).trim();
      const s = roles.salesCol ? parseNumericValue(row[roles.salesCol]) ?? 0 : 0;
      const e = roles.expensesCol ? parseNumericValue(row[roles.expensesCol]) ?? 0 : 0;
      const p = hasDirectProfit
        ? parseNumericValue(row[roles.profitCol!]) ?? 0
        : hasSales && hasExpenses
          ? s - e
          : 0;

      const existing = catMap.get(cat);
      if (existing) {
        existing.sales += s;
        existing.expenses += e;
        existing.profit += p;
        existing.count += 1;
      } else {
        catMap.set(cat, { sales: s, expenses: e, profit: p, count: 1 });
      }
    }
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, agg]) => ({
      category,
      sales: Number(agg.sales.toFixed(2)),
      expenses: Number(agg.expenses.toFixed(2)),
      profit: Number(agg.profit.toFixed(2)),
      marginPct: agg.sales !== 0 ? (agg.profit / agg.sales) * 100 : 0,
      count: agg.count,
    }))
    .sort((a, b) => (hasSales ? b.sales - a.sales : b.count - a.count))
    .slice(0, 12);

  const corrCols = numericCols.slice(0, 14).map((c) => c.name);
  const corrMatrix: number[][] = corrCols.map(() => corrCols.map(() => 0));
  const strongestPairs: CorrelationPair[] = [];

  for (let i = 0; i < corrCols.length; i++) {
    corrMatrix[i][i] = 1;
    for (let j = i + 1; j < corrCols.length; j++) {
      const colA = corrCols[i];
      const colB = corrCols[j];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of rows) {
        const vx = parseNumericValue(row[colA]);
        const vy = parseNumericValue(row[colB]);
        if (vx !== null && vy !== null) {
          xs.push(vx);
          ys.push(vy);
        }
      }
      let r = 0;
      if (xs.length >= 3) {
        const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
        const my = ys.reduce((a, b) => a + b, 0) / ys.length;
        let num = 0;
        let dx2 = 0;
        let dy2 = 0;
        for (let k = 0; k < xs.length; k++) {
          const dx = xs[k] - mx;
          const dy = ys[k] - my;
          num += dx * dy;
          dx2 += dx * dx;
          dy2 += dy * dy;
        }
        const denom = Math.sqrt(dx2 * dy2);
        r = denom > 0 ? Number((num / denom).toFixed(4)) : 0;
      }
      corrMatrix[i][j] = r;
      corrMatrix[j][i] = r;
      strongestPairs.push({ colA, colB, r, pairCount: xs.length });
    }
  }
  strongestPairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  const correlations: CorrelationMatrix = {
    columns: corrCols,
    matrix: corrMatrix,
    strongestPairs: strongestPairs.slice(0, 12),
  };

  return {
    totals: {
      hasSales,
      hasExpenses,
      hasProfit,
      profitDerived,
      totalSales,
      totalExpenses,
      totalProfit,
      profitMarginPct,
      avgSalesPerRecord: salesValidCount > 0 ? totalSales / salesValidCount : null,
      avgExpensesPerRecord: expensesValidCount > 0 ? totalExpenses / expensesValidCount : null,
      salesGrowthPct,
    },
    quality,
    qualityScore,
    numericStats,
    correlations,
    timeSeries,
    granularity,
    categoryBreakdown,
  };
}
