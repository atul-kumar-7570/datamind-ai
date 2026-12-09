export type ColumnDataType = 'number' | 'currency' | 'date' | 'boolean' | 'category' | 'text';

export interface ColumnSchema {
  name: string;
  type: ColumnDataType;
  nonNullCount: number;
  missingCount: number;
  uniqueCount: number;
  sampleValues: string[];
}

export interface ColumnRoles {
  dateCol: string | null;
  salesCol: string | null;
  expensesCol: string | null;
  profitCol: string | null;
  categoryCol: string | null;
}

export type RawRow = Record<string, string | number | boolean | null>;

export interface ParsedDataset {
  fileName: string;
  fileSizeBytes: number;
  fileType: 'csv' | 'xlsx' | 'xls' | 'sample';
  uploadedAt: string;
  columns: ColumnSchema[];
  rows: RawRow[];
  detectedRoles: ColumnRoles;
  sheetNames?: string[];
  activeSheet?: string;
}

export interface NumericColumnStats {
  column: string;
  count: number;
  missing: number;
  sum: number;
  mean: number;
  median: number;
  stdDev: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
}

export interface TimeSeriesPoint {
  periodKey: string;
  label: string;
  sales: number;
  expenses: number;
  profit: number;
  recordCount: number;
}

export interface CategoryBreakdownItem {
  category: string;
  sales: number;
  expenses: number;
  profit: number;
  marginPct: number;
  count: number;
}

export interface DataQualityReport {
  totalRows: number;
  totalColumns: number;
  totalCells: number;
  totalMissingCells: number;
  missingRatePct: number;
  missingByColumn: Array<{ column: string; missingCount: number; missingPct: number }>;
  duplicateRowCount: number;
  duplicateRowNumbers: number[]; // 1-based row numbers (matching spreadsheet row index after header)
  rowsWithMissingValues: number[];
}

export interface DatasetAnalysis {
  totals: {
    hasSales: boolean;
    hasExpenses: boolean;
    hasProfit: boolean;
    profitDerived: boolean;
    totalSales: number;
    totalExpenses: number;
    totalProfit: number;
    profitMarginPct: number | null;
    avgSalesPerRecord: number | null;
    avgExpensesPerRecord: number | null;
    salesGrowthPct: number | null;
  };
  quality: DataQualityReport;
  numericStats: NumericColumnStats[];
  timeSeries: TimeSeriesPoint[];
  granularity: 'day' | 'week' | 'month' | 'sequence';
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface AnomalyRecord {
  id: string;
  rowNumber: number; // 1-based data row index
  severity: 'high' | 'medium' | 'low';
  type: 'statistical_outlier' | 'negative_profit' | 'period_spike' | 'data_quality';
  column: string;
  valueLabel: string;
  expectedRange: string;
  zScore: number | null;
  reason: string;
  rowPreview: RawRow;
}

export interface AnomalySummary {
  totalFlaggedRows: number;
  totalAlerts: number;
  highSeverityCount: number;
  mediumSeverityCount: number;
  lowSeverityCount: number;
  anomalies: AnomalyRecord[];
  flaggedRowSet: Set<number>;
  thresholdSigma: number;
}

export interface ForecastPoint {
  periodKey: string;
  label: string;
  actual: number | null;
  predicted: number | null;
  lowerBound: number | null;
  upperBound: number | null;
  isForecast: boolean;
}

export interface ForecastResult {
  available: boolean;
  reasonIfUnavailable?: string;
  targetMetric: 'sales' | 'expenses' | 'profit';
  targetLabel: string;
  granularity: 'day' | 'week' | 'month' | 'sequence';
  historicalCount: number;
  forecastHorizon: number;
  slopePerPeriod: number;
  rSquared: number;
  rmse: number;
  mae: number;
  projectedNextTotal: number;
  projectedChangePct: number | null;
  trendDirection: 'upward' | 'downward' | 'flat';
  confidenceLabel: 'High' | 'Moderate' | 'Low';
  explanation: string;
  points: ForecastPoint[];
}

export interface GeminiFinding {
  title: string;
  detail: string;
  impact: 'positive' | 'warning' | 'critical' | 'neutral';
}

export interface GeminiAction {
  priority: 'High' | 'Medium' | 'Low' | string;
  action: string;
  rationale: string;
}

export interface GeminiInsightsResponse {
  executiveSummary: string;
  keyFindings: GeminiFinding[];
  anomalyInterpretation: string;
  forecastInterpretation: string;
  recommendedActions: GeminiAction[];
}
