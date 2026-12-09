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
  fileType: 'csv' | 'xlsx' | 'xls' | 'json' | 'sample';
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

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
  pairCount: number;
}

export interface CorrelationMatrix {
  columns: string[];
  matrix: number[][];
  strongestPairs: CorrelationPair[];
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
  qualityScore: number;
  numericStats: NumericColumnStats[];
  correlations: CorrelationMatrix;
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

export type WorkspaceTab =
  | 'dashboard'
  | 'explorer'
  | 'visualization'
  | 'eda'
  | 'cleaning'
  | 'ml'
  | 'chat'
  | 'reports'
  | 'history'
  | 'settings';

export type ThemeMode = 'dark' | 'light';
export type CurrencyCode = 'INR' | 'USD' | 'EUR';

export interface WorkspaceSettings {
  theme: ThemeMode;
  currency: CurrencyCode;
  thresholdSigma: number;
  defaultTestSplit: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  title: string;
  datasetName: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface ActivityLogItem {
  id: string;
  type: 'upload' | 'clean' | 'ml' | 'ai_chat' | 'ai_insights' | 'export';
  title: string;
  detail: string;
  timestamp: string;
}

export interface RecentDatasetEntry {
  id: string;
  fileName: string;
  fileType: ParsedDataset['fileType'];
  fileSizeBytes: number;
  rowCount: number;
  columnCount: number;
  loadedAt: string;
  qualityScore: number;
}

export type MissingValueStrategy =
  | 'drop_rows'
  | 'fill_mean'
  | 'fill_median'
  | 'fill_mode'
  | 'fill_zero'
  | 'fill_custom';

export type TargetCastType = 'number' | 'text' | 'date' | 'boolean';

export type CleaningOperation =
  | {
      kind: 'remove_duplicates';
    }
  | {
      kind: 'handle_missing';
      column: string;
      strategy: MissingValueStrategy;
      customValue?: string;
    }
  | {
      kind: 'convert_type';
      column: string;
      targetType: TargetCastType;
    };

export interface CleaningSuggestion {
  id: string;
  title: string;
  description: string;
  severity: 'high' | 'medium' | 'low';
  operation: CleaningOperation;
}

export interface CleaningPreviewResult {
  nextDataset: ParsedDataset;
  rowsBefore: number;
  rowsAfter: number;
  rowsRemoved: number;
  cellsModified: number;
  summary: string;
  sampleChanges: Array<{
    rowNumber: number;
    column: string;
    before: string;
    after: string;
  }>;
}

export type MLTaskType = 'regression' | 'classification' | 'clustering';

export type MLAlgorithmId =
  | 'linear_regression'
  | 'ridge_regression'
  | 'knn_regressor'
  | 'logistic_regression'
  | 'gaussian_nb'
  | 'knn_classifier'
  | 'kmeans';

export interface MLTrainRequest {
  datasetName: string;
  task: MLTaskType;
  algorithm: MLAlgorithmId;
  features: string[];
  target?: string;
  testSize: number;
  hyperparams?: {
    k?: number;
    alpha?: number;
    clusters?: number;
  };
  rows: RawRow[];
}

export interface MLFeatureWeight {
  feature: string;
  weight: number;
  absWeight: number;
}

export interface MLTrainResult {
  id: string;
  trainedAt: string;
  datasetName: string;
  task: MLTaskType;
  algorithm: MLAlgorithmId;
  algorithmLabel: string;
  features: string[];
  target?: string;
  totalSamplesUsed: number;
  droppedRows: number;
  trainSamples: number;
  testSamples: number;
  metrics: {
    r2?: number;
    rmse?: number;
    mae?: number;
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1?: number;
    inertia?: number;
    silhouetteScore?: number;
  };
  actualVsPredicted?: Array<{
    index: number;
    actual: number;
    predicted: number;
  }>;
  confusionMatrix?: {
    labels: string[];
    matrix: number[][];
  };
  clusters?: Array<{
    cluster: number;
    count: number;
    centroid: Record<string, number>;
  }>;
  clusterPoints?: Array<{
    x: number;
    y: number;
    cluster: number;
    xLabel: string;
    yLabel: string;
  }>;
  featureWeights?: MLFeatureWeight[];
  notes: string[];
}
