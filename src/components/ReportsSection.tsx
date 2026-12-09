import React, { useState } from 'react';
import {
  FileOutput,
  FileText,
  FileSpreadsheet,
  FileJson,
  Download,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  GeminiInsightsResponse,
  MLTrainResult,
  ParsedDataset,
} from '../types/data';
import { buildAiSummaryPayload } from '../utils/aiPayload';
import { apiRequest } from '../utils/apiClient';
import { generateBusinessPdfReport } from '../utils/pdfReport';
import { exportAnalysisJson, exportDatasetCsv, exportDatasetExcel } from '../utils/exportUtils';
import { formatNumber } from '../utils/formatters';

interface ReportsSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  forecast: ForecastResult;
  mlResults: MLTrainResult[];
  insights: GeminiInsightsResponse | null;
  onInsightsLoaded: (data: GeminiInsightsResponse) => void;
  onLogActivity: (type: 'export', title: string, detail: string) => void;
}

export const ReportsSection: React.FC<ReportsSectionProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  forecast,
  mlResults,
  insights,
  onInsightsLoaded,
  onLogActivity,
}) => {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const datasetMlResults = mlResults.filter((m) => m.datasetName === dataset.fileName);

  const handlePdfExport = async () => {
    setIsExportingPdf(true);
    setError(null);
    setSuccessMsg(null);
    try {
      let resolvedInsights = insights;
      let insightsFetchErr: string | null = null;

      if (!resolvedInsights) {
        try {
          const summary = buildAiSummaryPayload(dataset, roles, analysis, anomalies, forecast);
          const data = await apiRequest<{ insights?: GeminiInsightsResponse }>('/api/insights', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              datasetName: dataset.fileName,
              summary,
            }),
          });
          if (data.insights) {
            resolvedInsights = data.insights;
            onInsightsLoaded(resolvedInsights);
          } else {
            insightsFetchErr = 'Gemini AI Insights response was empty.';
          }
        } catch (err) {
          insightsFetchErr = err instanceof Error ? err.message : 'Unable to reach Gemini API.';
        }
      }

      await generateBusinessPdfReport({
        dataset,
        roles,
        analysis,
        anomalies,
        forecast,
        insights: resolvedInsights,
        insightsError: insightsFetchErr,
        mlResults: datasetMlResults,
      });

      onLogActivity('export', 'Exported PDF Intelligence Report', dataset.fileName);
      setSuccessMsg('PDF intelligence report generated and downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="dm-card p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/12 text-cyan-500">
            <FileOutput className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Reports & Exports
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Export publication-ready PDF executive reports, multi-sheet Excel workbooks, CSV data, or full JSON analysis snapshots.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-500">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
      </div>

      {/* Included Sections Preview */}
      <div className="dm-card p-6">
        <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
          Included in Current Report Bundle ({dataset.fileName})
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
            <p className="text-[var(--text-muted)]">Overview & Quality</p>
            <p className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
              {formatNumber(analysis.quality.totalRows, 0)} rows · Score {analysis.qualityScore}/100
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
            <p className="text-[var(--text-muted)]">EDA & Anomalies</p>
            <p className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
              {analysis.numericStats.length} stats · {anomalies.totalAlerts} alerts
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
            <p className="text-[var(--text-muted)]">AI Executive Narrative</p>
            <p className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
              {insights ? 'Ready (Cached)' : 'Auto-fetches on PDF export'}
            </p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
            <p className="text-[var(--text-muted)]">ML Lab Results</p>
            <p className="mt-1 font-mono font-semibold text-[var(--text-primary)]">
              {datasetMlResults.length} trained model(s)
            </p>
          </div>
        </div>
      </div>

      {/* Export Formats */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="dm-card dm-card-interactive flex flex-col justify-between p-6">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/12 text-blue-500">
              <FileText className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
              Executive PDF Report
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Multi-page formatted PDF containing executive KPIs, data quality audit, rendered charts, anomaly table, AI recommendations, and trained ML results.
            </p>
          </div>
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={handlePdfExport}
            className="dm-btn-primary mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
          >
            {isExportingPdf ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            <span>{isExportingPdf ? 'Building PDF Report...' : 'Download PDF Report'}</span>
          </button>
        </div>

        <div className="dm-card dm-card-interactive flex flex-col justify-between p-6">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-500">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
              Multi-Sheet Excel Workbook (.xlsx)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Exports the active/cleaned dataset alongside Summary Statistics, Pearson Correlations, and Machine Learning comparison sheets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportDatasetExcel(dataset, analysis, datasetMlResults);
              onLogActivity('export', 'Exported Excel Workbook', dataset.fileName);
              setSuccessMsg('Excel workbook (.xlsx) downloaded.');
            }}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 active:scale-[0.985] transition-all cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Download Excel (.xlsx)</span>
          </button>
        </div>

        <div className="dm-card dm-card-interactive flex flex-col justify-between p-6">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-500">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
              CSV Dataset Export
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Downloads the current working rows (including any applied data cleaning steps) as a standard UTF-8 CSV file.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportDatasetCsv(dataset, 'data');
              onLogActivity('export', 'Exported CSV Dataset', dataset.fileName);
              setSuccessMsg('CSV dataset downloaded.');
            }}
            className="dm-btn-secondary mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Download CSV</span>
          </button>
        </div>

        <div className="dm-card dm-card-interactive flex flex-col justify-between p-6">
          <div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/12 text-violet-500">
              <FileJson className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-[var(--text-primary)]">
              Full Analysis JSON Snapshot
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Machine-readable JSON containing schema, quality metrics, numeric stats, correlation pairs, and trained ML evaluations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              exportAnalysisJson(dataset, analysis, datasetMlResults);
              onLogActivity('export', 'Exported Analysis JSON', dataset.fileName);
              setSuccessMsg('Analysis JSON snapshot downloaded.');
            }}
            className="dm-btn-secondary mt-5 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Download Analysis JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
};
