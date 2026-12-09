import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  TableProperties,
  AlertTriangle,
  TrendingUp,
  Sparkles,
  Upload,
  Menu,
  X,
} from 'lucide-react';
import type { ColumnRoles, GeminiInsightsResponse, ParsedDataset } from './types/data';
import { loadSampleDataset, parseUploadedFile } from './utils/fileParser';
import { analyzeDataset } from './utils/analyticsEngine';
import { detectAnomalies } from './utils/anomalyEngine';
import { generateForecast } from './utils/forecastEngine';
import { formatBytes, formatNumber } from './utils/formatters';
import { UploadZone } from './components/UploadZone';
import { OverviewSection, type DashboardTab } from './components/OverviewSection';
import { DataAnalysisSection } from './components/DataAnalysisSection';
import { AnomalySection } from './components/AnomalySection';
import { PredictionsSection } from './components/PredictionsSection';
import { AiInsightsSection } from './components/AiInsightsSection';

const NAV_ITEMS: Array<{ id: DashboardTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analysis', label: 'Data Analysis', icon: TableProperties },
  { id: 'anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
  { id: 'predictions', label: 'Predictions', icon: TrendingUp },
  { id: 'insights', label: 'AI Insights', icon: Sparkles },
];

export default function App() {
  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [roles, setRoles] = useState<ColumnRoles>({
    dateCol: null,
    salesCol: null,
    expensesCol: null,
    profitCol: null,
    categoryCol: null,
  });
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Interactive analysis parameters
  const [thresholdSigma, setThresholdSigma] = useState<number>(2.5);
  const [forecastMetric, setForecastMetric] = useState<'sales' | 'expenses' | 'profit'>('sales');
  const [forecastHorizon, setForecastHorizon] = useState<number>(4);
  const [aiInsights, setAiInsights] = useState<GeminiInsightsResponse | null>(null);

  const handleFileUpload = async (file: File, preferredSheet?: string) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const parsed = await parseUploadedFile(file, preferredSheet);
      setLastFile(file);
      setDataset(parsed);
      setRoles(parsed.detectedRoles);
      setAiInsights(null);
      setShowUploadPanel(false);
      setActiveTab('overview');

      // Choose sensible default forecast target based on detected columns
      if (parsed.detectedRoles.salesCol) setForecastMetric('sales');
      else if (parsed.detectedRoles.profitCol) setForecastMetric('profit');
      else if (parsed.detectedRoles.expensesCol) setForecastMetric('expenses');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = () => {
    setUploadError(null);
    const sample = loadSampleDataset();
    setLastFile(null);
    setDataset(sample);
    setRoles(sample.detectedRoles);
    setAiInsights(null);
    setShowUploadPanel(false);
    setForecastMetric('sales');
    setActiveTab('overview');
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!lastFile) return;
    await handleFileUpload(lastFile, sheetName);
  };

  const handleRolesChange = (nextRoles: ColumnRoles) => {
    setRoles(nextRoles);
    setAiInsights(null);
  };

  const analysis = useMemo(() => {
    if (!dataset) return null;
    return analyzeDataset(dataset, roles);
  }, [dataset, roles]);

  const anomalies = useMemo(() => {
    if (!dataset || !analysis) return null;
    return detectAnomalies(dataset, analysis, roles, thresholdSigma);
  }, [dataset, analysis, roles, thresholdSigma]);

  const forecast = useMemo(() => {
    if (!analysis) return null;
    return generateForecast(analysis, forecastMetric, forecastHorizon);
  }, [analysis, forecastMetric, forecastHorizon]);

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/90 bg-[#0E1422]">
        <div className="flex h-16 items-center px-6 border-b border-slate-800/90">
          <span className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap">
            Make Data Think
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const disabled = !dataset;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setActiveTab(item.id);
                  setShowUploadPanel(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isActive && !showUploadPanel && dataset
                    ? 'bg-gradient-to-r from-blue-600/20 to-purple-600/15 text-blue-300 border border-blue-500/30'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {dataset && (
          <div className="border-t border-slate-800/90 p-4">
            <p className="text-xs font-medium text-slate-400">Active Dataset</p>
            <p className="mt-1 truncate font-mono text-xs text-slate-200" title={dataset.fileName}>
              {dataset.fileName}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
              {formatNumber(dataset.rows.length, 0)} rows · {dataset.columns.length} cols ·{' '}
              {formatBytes(dataset.fileSizeBytes)}
            </p>
            {dataset.sheetNames && dataset.sheetNames.length > 1 && lastFile && (
              <div className="mt-3">
                <label htmlFor="sheet-select" className="block text-xs text-slate-400 mb-1">
                  Excel Sheet
                </label>
                <select
                  id="sheet-select"
                  value={dataset.activeSheet ?? ''}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                >
                  {dataset.sheetNames.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 border-r border-slate-800 bg-[#0E1422] p-4 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <span className="font-display text-base font-bold text-slate-50">
                Make Data Think
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-100"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 space-y-1 flex-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!dataset}
                    onClick={() => {
                      setActiveTab(item.id);
                      setShowUploadPanel(false);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 ${
                      isActive && dataset
                        ? 'bg-blue-600/20 text-blue-300'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0B0F19]/95 px-4 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">Data Intelligence</span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <span className="font-display font-semibold text-slate-100 truncate">
                {dataset ? (showUploadPanel ? 'Upload New Dataset' : activeNavLabel) : 'Upload Dataset'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {dataset && (
              <button
                type="button"
                onClick={() => setShowUploadPanel(!showUploadPanel)}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{showUploadPanel ? 'Back to Dashboard' : 'Upload File'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-[1320px]">
            {!dataset || showUploadPanel ? (
              <UploadZone
                onFileSelected={(file) => handleFileUpload(file)}
                onLoadSample={handleLoadSample}
                isLoading={isUploading}
                error={uploadError}
                compact={Boolean(dataset && showUploadPanel)}
              />
            ) : (
              analysis &&
              anomalies &&
              forecast && (
                <>
                  {activeTab === 'overview' && (
                    <OverviewSection
                      dataset={dataset}
                      roles={roles}
                      analysis={analysis}
                      anomalies={anomalies}
                      forecast={forecast}
                      insights={aiInsights}
                      onInsightsLoaded={setAiInsights}
                      onNavigate={(tab) => setActiveTab(tab)}
                    />
                  )}
                  {activeTab === 'analysis' && (
                    <DataAnalysisSection
                      dataset={dataset}
                      roles={roles}
                      onRolesChange={handleRolesChange}
                      analysis={analysis}
                      anomalies={anomalies}
                    />
                  )}
                  {activeTab === 'anomalies' && (
                    <AnomalySection
                      dataset={dataset}
                      roles={roles}
                      analysis={analysis}
                      anomalies={anomalies}
                      thresholdSigma={thresholdSigma}
                      onThresholdChange={setThresholdSigma}
                    />
                  )}
                  {activeTab === 'predictions' && (
                    <PredictionsSection
                      analysis={analysis}
                      forecast={forecast}
                      targetMetric={forecastMetric}
                      onTargetMetricChange={setForecastMetric}
                      horizon={forecastHorizon}
                      onHorizonChange={setForecastHorizon}
                    />
                  )}
                  {activeTab === 'insights' && (
                    <AiInsightsSection
                      dataset={dataset}
                      roles={roles}
                      analysis={analysis}
                      anomalies={anomalies}
                      forecast={forecast}
                      insights={aiInsights}
                      onInsightsLoaded={setAiInsights}
                    />
                  )}
                </>
              )
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
