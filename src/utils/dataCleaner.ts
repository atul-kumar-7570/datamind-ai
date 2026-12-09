import type {
  CleaningOperation,
  CleaningPreviewResult,
  CleaningSuggestion,
  DatasetAnalysis,
  ParsedDataset,
  RawRow,
} from '../types/data';
import { parseDateValue, parseNumericValue, rebuildDatasetSchema } from './fileParser';

function isMissing(val: unknown): boolean {
  return val === null || val === undefined || String(val).trim() === '';
}

function computeNumericMean(rows: RawRow[], column: string): number {
  let sum = 0;
  let count = 0;
  for (const row of rows) {
    const n = parseNumericValue(row[column]);
    if (n !== null) {
      sum += n;
      count++;
    }
  }
  return count > 0 ? Number((sum / count).toFixed(4)) : 0;
}

function computeNumericMedian(rows: RawRow[], column: string): number {
  const vals: number[] = [];
  for (const row of rows) {
    const n = parseNumericValue(row[column]);
    if (n !== null) vals.push(n);
  }
  if (vals.length === 0) return 0;
  vals.sort((a, b) => a - b);
  const mid = Math.floor(vals.length / 2);
  const med = vals.length % 2 === 0 ? (vals[mid - 1] + vals[mid]) / 2 : vals[mid];
  return Number(med.toFixed(4));
}

function computeMode(rows: RawRow[], column: string): string | number | boolean | null {
  const counts = new Map<string, { val: string | number | boolean; count: number }>();
  for (const row of rows) {
    const v = row[column];
    if (isMissing(v)) continue;
    const key = String(v);
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      counts.set(key, { val: v as string | number | boolean, count: 1 });
    }
  }
  let best: { val: string | number | boolean; count: number } | null = null;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  return best ? best.val : null;
}

export function generateCleaningSuggestions(
  dataset: ParsedDataset,
  analysis: DatasetAnalysis
): CleaningSuggestion[] {
  const suggestions: CleaningSuggestion[] = [];

  if (analysis.quality.duplicateRowCount > 0) {
    suggestions.push({
      id: 'sug-dedup',
      title: `Remove ${analysis.quality.duplicateRowCount} duplicate row(s)`,
      description: 'Exact duplicate rows can distort averages, totals, and machine learning train/test splits.',
      severity: 'high',
      operation: { kind: 'remove_duplicates' },
    });
  }

  for (const colStat of analysis.quality.missingByColumn) {
    if (colStat.missingCount === 0) continue;
    const schema = dataset.columns.find((c) => c.name === colStat.column);
    const isNumeric = schema?.type === 'number' || schema?.type === 'currency';
    const strategy = isNumeric ? 'fill_median' : 'fill_mode';
    suggestions.push({
      id: `sug-missing-${colStat.column}`,
      title: `Impute ${colStat.missingCount} missing value(s) in "${colStat.column}"`,
      description: isNumeric
        ? `Fill missing entries with column median (${colStat.missingPct.toFixed(1)}% missing).`
        : `Fill missing entries with most frequent category/value (${colStat.missingPct.toFixed(1)}% missing).`,
      severity: colStat.missingPct > 15 ? 'high' : 'medium',
      operation: {
        kind: 'handle_missing',
        column: colStat.column,
        strategy,
      },
    });
  }

  // Detect columns typed as text that actually parse mostly as numbers or dates
  for (const col of dataset.columns) {
    if (col.type !== 'text') continue;
    const nonNull = dataset.rows.map((r) => r[col.name]).filter((v) => !isMissing(v));
    if (nonNull.length < 3) continue;
    const numericMatches = nonNull.filter((v) => parseNumericValue(v) !== null).length;
    const dateMatches = nonNull.filter((v) => parseDateValue(v) !== null).length;

    if (numericMatches / nonNull.length >= 0.65 && numericMatches < nonNull.length) {
      suggestions.push({
        id: `sug-cast-num-${col.name}`,
        title: `Standardize "${col.name}" to numeric`,
        description: `${numericMatches}/${nonNull.length} values are numeric; converting enables statistics and ML modeling.`,
        severity: 'low',
        operation: { kind: 'convert_type', column: col.name, targetType: 'number' },
      });
    } else if (dateMatches / nonNull.length >= 0.65) {
      suggestions.push({
        id: `sug-cast-date-${col.name}`,
        title: `Standardize "${col.name}" to ISO date`,
        description: `${dateMatches}/${nonNull.length} values parse as dates; normalizing ensures reliable time-series ordering.`,
        severity: 'low',
        operation: { kind: 'convert_type', column: col.name, targetType: 'date' },
      });
    }
  }

  return suggestions;
}

export function previewCleaningOperation(
  dataset: ParsedDataset,
  operation: CleaningOperation
): CleaningPreviewResult {
  const clonedRows: RawRow[] = dataset.rows.map((r) => ({ ...r }));
  const sampleChanges: CleaningPreviewResult['sampleChanges'] = [];
  let cellsModified = 0;
  let nextRows: RawRow[] = clonedRows;
  let summary = '';

  if (operation.kind === 'remove_duplicates') {
    const seen = new Set<string>();
    const kept: RawRow[] = [];
    clonedRows.forEach((row, idx) => {
      const sig = dataset.columns
        .map((c) => (isMissing(row[c.name]) ? '__NULL__' : String(row[c.name]).trim()))
        .join('||');
      if (seen.has(sig)) {
        if (sampleChanges.length < 12) {
          sampleChanges.push({
            rowNumber: idx + 1,
            column: 'Full Row',
            before: 'Duplicate record',
            after: 'Removed',
          });
        }
      } else {
        seen.add(sig);
        kept.push(row);
      }
    });
    nextRows = kept;
    const removed = clonedRows.length - kept.length;
    summary = removed > 0 ? `Removed ${removed} duplicate row(s).` : 'No duplicate rows found.';
  } else if (operation.kind === 'handle_missing') {
    const { column, strategy, customValue } = operation;
    if (strategy === 'drop_rows') {
      const kept: RawRow[] = [];
      clonedRows.forEach((row, idx) => {
        if (isMissing(row[column])) {
          if (sampleChanges.length < 12) {
            sampleChanges.push({
              rowNumber: idx + 1,
              column,
              before: '(empty)',
              after: 'Row dropped',
            });
          }
        } else {
          kept.push(row);
        }
      });
      nextRows = kept;
      const removed = clonedRows.length - kept.length;
      summary = `Dropped ${removed} row(s) with missing "${column}".`;
    } else {
      let replacement: string | number | boolean | null = null;
      if (strategy === 'fill_mean') replacement = computeNumericMean(clonedRows, column);
      else if (strategy === 'fill_median') replacement = computeNumericMedian(clonedRows, column);
      else if (strategy === 'fill_mode') replacement = computeMode(clonedRows, column) ?? 'Unknown';
      else if (strategy === 'fill_zero') replacement = 0;
      else if (strategy === 'fill_custom') replacement = customValue?.trim() ?? '';

      clonedRows.forEach((row, idx) => {
        if (isMissing(row[column])) {
          row[column] = replacement;
          cellsModified++;
          if (sampleChanges.length < 12) {
            sampleChanges.push({
              rowNumber: idx + 1,
              column,
              before: '(empty)',
              after: String(replacement),
            });
          }
        }
      });
      summary = `Filled ${cellsModified} missing cell(s) in "${column}" with "${String(replacement)}".`;
    }
  } else if (operation.kind === 'convert_type') {
    const { column, targetType } = operation;
    clonedRows.forEach((row, idx) => {
      const raw = row[column];
      if (isMissing(raw)) return;
      let converted: string | number | boolean | null = raw;
      if (targetType === 'number') {
        converted = parseNumericValue(raw);
      } else if (targetType === 'date') {
        const dt = parseDateValue(raw);
        converted = dt ? dt.toISOString().slice(0, 10) : null;
      } else if (targetType === 'boolean') {
        const s = String(raw).trim().toLowerCase();
        if (['true', '1', 'yes', 'y'].includes(s)) converted = true;
        else if (['false', '0', 'no', 'n'].includes(s)) converted = false;
        else converted = null;
      } else {
        converted = String(raw).trim();
      }

      if (converted !== raw) {
        cellsModified++;
        if (sampleChanges.length < 12) {
          sampleChanges.push({
            rowNumber: idx + 1,
            column,
            before: String(raw),
            after: converted === null ? '(null / unparseable)' : String(converted),
          });
        }
        row[column] = converted;
      }
    });
    summary = `Converted "${column}" to ${targetType} (${cellsModified} cell(s) updated).`;
  }

  if (nextRows.length === 0) {
    throw new Error('This operation would remove every row in the dataset. Choose a different strategy.');
  }

  const nextDataset = rebuildDatasetSchema(nextRows, dataset);
  return {
    nextDataset,
    rowsBefore: dataset.rows.length,
    rowsAfter: nextDataset.rows.length,
    rowsRemoved: dataset.rows.length - nextDataset.rows.length,
    cellsModified,
    summary,
    sampleChanges,
  };
}
