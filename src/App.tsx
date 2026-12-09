import { useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { Upload, Menu, Sun, Moon, Database, MessageSquareText, ShieldCheck, Search } from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import type {
  ActivityLogItem,
  ChatMessage,
  ChatThread,
  ColumnRoles,
  GeminiInsightsResponse,
  MLTrainResult,
  ParsedDataset,
  RecentDatasetEntry,
  WorkspaceSettings,
  WorkspaceTab,
} from './types/data';
import { loadSampleDataset, parseUploadedFile, type SampleDatasetId } from './utils/fileParser';
import { analyzeDataset } from './utils/analyticsEngine';
import { detectAnomalies } from './utils/anomalyEngine';
import { generateForecast } from './utils/forecastEngine';
import { setActiveCurrency } from './utils/formatters';
import { Sidebar } from './components/Sidebar';
import { DashboardHome } from './components/DashboardHome';
import { UploadZone } from './components/UploadZone';
import { DataAnalysisSection } from './components/DataAnalysisSection';
import { VisualizationSection } from './components/VisualizationSection';
import { EdaSection } from './components/EdaSection';
import { DataCleaningSection } from './components/DataCleaningSection';
import { MachineLearningSection } from './components/MachineLearningSection';
import { AiInsightsSection } from './components/AiInsightsSection';
import { ReportsSection } from './components/ReportsSection';
import { ChatHistorySection } from './components/ChatHistorySection';
import { SettingsSection } from './components/SettingsSection';

const STORAGE_KEYS = {
  settings: 'datamind_settings_v1',
  threads: 'datamind_chat_threads_v1',
  recent: 'datamind_recent_datasets_v1',
  activity: 'datamind_activity_v1',
};

const DEFAULT_SETTINGS: WorkspaceSettings = {
  theme: 'dark',
  currency: 'INR',
  thresholdSigma: 2.5,
  defaultTestSplit: 0.2,
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Workspace Dashboard',
  chat: 'AI Data Analyst Chat',
  explorer: 'Dataset Explorer',
  visualization: 'Data Visualization Studio',
  eda: 'Exploratory Data Analysis',
  cleaning: 'Smart Data Cleaning',
  ml: 'Machine Learning Lab',
  reports: 'Reports & Exports',
  history: 'Chat History',
  settings: 'Settings',
};

export default function App() {
  const [settings, setSettings] = useState<WorkspaceSettings>(() =>
    loadJsonStorage<WorkspaceSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [showUploadPanel, setShowUploadPanel] = useState(false);

  const [originalDataset, setOriginalDataset] = useState<ParsedDataset | null>(null);
  const [dataset, setDataset] = useState<ParsedDataset | null>(null);
  const [datasetUndoStack, setDatasetUndoStack] = useState<ParsedDataset[]>([]);
  const [lastFile, setLastFile] = useState<File | null>(null);

  const [roles, setRoles] = useState<ColumnRoles>({
    dateCol: null,
    salesCol: null,
    expensesCol: null,
    profitCol: null,
    categoryCol: null,
  });

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [forecastMetric, setForecastMetric] = useState<'sales' | 'expenses' | 'profit'>('sales');
  const [forecastHorizon, setForecastHorizon] = useState<number>(4);
  const [aiInsights, setAiInsights] = useState<GeminiInsightsResponse | null>(null);
  const [mlResults, setMlResults] = useState<MLTrainResult[]>([]);

  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() =>
    loadJsonStorage<ChatThread[]>(STORAGE_KEYS.threads, [])
  );
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [recentDatasets, setRecentDatasets] = useState<RecentDatasetEntry[]>(() =>
    loadJsonStorage<RecentDatasetEntry[]>(STORAGE_KEYS.recent, [])
  );
  const [activities, setActivities] = useState<ActivityLogItem[]>(() =>
    loadJsonStorage<ActivityLogItem[]>(STORAGE_KEYS.activity, [])
  );

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Sync theme & currency
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    setActiveCurrency(settings.currency);
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.threads, JSON.stringify(chatThreads.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [chatThreads]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.recent, JSON.stringify(recentDatasets.slice(0, 10)));
    } catch {
      // ignore
    }
  }, [recentDatasets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.activity, JSON.stringify(activities.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [activities]);

  const logActivity = (type: ActivityLogItem['type'], title: string, detail: string) => {
    const item: ActivityLogItem = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      title,
      detail,
      timestamp: new Date().toISOString(),
    };
    setActivities((prev) => [item, ...prev].slice(0, 30));
  };

  const createNewThreadForDataset = (datasetName: string): ChatThread => {
    const now = new Date().toISOString();
    const thread: ChatThread = {
      id: `thread-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Analysis: ${datasetName}`,
      datasetName,
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    setChatThreads((prev) => [thread, ...prev]);
    setActiveThreadId(thread.id);
    return thread;
  };

  const activateLoadedDataset = (parsed: ParsedDataset, fileObj: File | null) => {
    setLastFile(fileObj);
    setOriginalDataset(parsed);
    setDataset(parsed);
    setDatasetUndoStack([]);
    setRoles(parsed.detectedRoles);
    setAiInsights(null);
    setShowUploadPanel(false);

    if (parsed.detectedRoles.salesCol) setForecastMetric('sales');
    else if (parsed.detectedRoles.profitCol) setForecastMetric('profit');
    else if (parsed.detectedRoles.expensesCol) setForecastMetric('expenses');

    const quickAnalysis = analyzeDataset(parsed, parsed.detectedRoles);
    const entry: RecentDatasetEntry = {
      id: `ds-${Date.now()}`,
      fileName: parsed.fileName,
      fileType: parsed.fileType,
      fileSizeBytes: parsed.fileSizeBytes,
      rowCount: parsed.rows.length,
      columnCount: parsed.columns.length,
      loadedAt: new Date().toISOString(),
      qualityScore: quickAnalysis.qualityScore,
    };
    setRecentDatasets((prev) => [entry, ...prev.filter((r) => r.fileName !== parsed.fileName)].slice(0, 8));
    logActivity(
      'upload',
      `Loaded ${parsed.fileName}`,
      `${parsed.rows.length} rows × ${parsed.columns.length} cols (${parsed.fileType.toUpperCase()})`
    );

    createNewThreadForDataset(parsed.fileName);
  };

  const handleFileUpload = async (file: File, preferredSheet?: string) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const parsed = await parseUploadedFile(file, preferredSheet);
      activateLoadedDataset(parsed, file);
      setActiveTab('explorer');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to parse file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = (sampleId: SampleDatasetId = 'retail') => {
    setUploadError(null);
    const sample = loadSampleDataset(sampleId);
    activateLoadedDataset(sample, null);
    setActiveTab('dashboard');
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!lastFile) return;
    await handleFileUpload(lastFile, sheetName);
  };

  const handleRolesChange = (nextRoles: ColumnRoles) => {
    setRoles(nextRoles);
    setAiInsights(null);
  };

  const handleApplyCleaned = (nextDataset: ParsedDataset, summary: string) => {
    if (!dataset) return;
    setDatasetUndoStack((prev) => [...prev, dataset]);
    setDataset(nextDataset);
    setRoles(nextDataset.detectedRoles);
    setAiInsights(null);
    logActivity('clean', 'Applied Data Cleaning', summary);
  };

  const handleUndoClean = () => {
    if (datasetUndoStack.length === 0) return;
    const prev = datasetUndoStack[datasetUndoStack.length - 1];
    setDatasetUndoStack((stack) => stack.slice(0, -1));
    setDataset(prev);
    setRoles(prev.detectedRoles);
    setAiInsights(null);
  };

  const handleResetOriginal = () => {
    if (!originalDataset) return;
    setDataset(originalDataset);
    setDatasetUndoStack([]);
    setRoles(originalDataset.detectedRoles);
    setAiInsights(null);
    logActivity('clean', 'Reset Dataset to Original', originalDataset.fileName);
  };

  const analysis = useMemo(() => {
    if (!dataset) return null;
    return analyzeDataset(dataset, roles);
  }, [dataset, roles]);

  const anomalies = useMemo(() => {
    if (!dataset || !analysis) return null;
    return detectAnomalies(dataset, analysis, roles, settings.thresholdSigma);
  }, [dataset, analysis, roles, settings.thresholdSigma]);

  const forecast = useMemo(() => {
    if (!analysis) return null;
    return generateForecast(analysis, forecastMetric, forecastHorizon);
  }, [analysis, forecastMetric, forecastHorizon]);

  const activeThread = useMemo(() => {
    if (!dataset) return null;
    const found = chatThreads.find((t) => t.id === activeThreadId);
    if (found) return found;
    const forDataset = chatThreads.find((t) => t.datasetName === dataset.fileName);
    return forDataset ?? null;
  }, [chatThreads, activeThreadId, dataset]);

  useEffect(() => {
    if (activeTab === 'chat' && dataset && !activeThread) {
      createNewThreadForDataset(dataset.fileName);
    }
  }, [activeTab, dataset, activeThread]);

  const handleUpdateThreadMessages = (
    threadId: string,
    messages: ChatMessage[],
    titleHint?: string
  ) => {
    setChatThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              messages,
              title: titleHint ? titleHint : t.title,
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  };

  const handleClearLocalWorkspace = () => {
    setChatThreads([]);
    setRecentDatasets([]);
    setActivities([]);
    setActiveThreadId(null);
    Object.values(STORAGE_KEYS).forEach((k) => {
      if (k !== STORAGE_KEYS.settings) localStorage.removeItem(k);
    });
  };

  const isModified = Boolean(
    dataset && originalDataset && dataset !== originalDataset
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setShowUploadPanel(false);
        }}
        onNewAnalysis={() => {
          setShowUploadPanel(true);
          setActiveTab('dashboard');
        }}
        dataset={dataset}
        hasLastFile={Boolean(lastFile)}
        onSheetChange={handleSheetChange}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        theme={settings.theme}
        onToggleTheme={() =>
          setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
        }
        chatCount={chatThreads.filter((t) => t.messages.length > 0).length}
        mlCount={mlResults.length}
        isCleaned={isModified}
      />

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-[74px]' : 'lg:pl-64'
        }`}
      >
        {/* Top Header */}
        <header className="dm-glass sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="dm-btn-secondary rounded-xl p-2 lg:hidden cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--text-muted)] hidden sm:inline font-medium">DataMind AI</span>
              <span className="text-[var(--border-strong)] hidden sm:inline">/</span>
              <span className="font-display font-semibold text-[var(--text-primary)] truncate">
                {showUploadPanel ? 'Upload Dataset' : TAB_TITLES[activeTab]}
              </span>
              {isModified && !showUploadPanel && (
                <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                  Cleaned
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="dm-btn-secondary hidden lg:inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Open Command Palette (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump...</span>
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px]">
                ⌘K
              </kbd>
            </button>

            {dataset && (
              <div className="hidden md:inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-3 py-1.5 text-xs text-[var(--text-secondary)] max-w-[240px]">
                <Database className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                <span className="truncate font-mono">{dataset.fileName}</span>
                <span className="hidden xl:inline font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  ({dataset.rows.length}×{dataset.columns.length})
                </span>
              </div>
            )}

            {dataset && activeTab !== 'chat' && !showUploadPanel && (
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="dm-btn-secondary hidden sm:inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
                title="Open AI Data Analyst Chat"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-blue-500" />
                <span>Ask AI</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
              }
              className="dm-btn-secondary rounded-xl p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Toggle Light / Dark Theme"
              aria-label="Toggle Light / Dark Theme"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-indigo-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowUploadPanel((v) => !v)}
              className="dm-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden xs:inline sm:inline">
                {showUploadPanel ? 'Back to Workspace' : 'Upload Dataset'}
              </span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="dm-canvas-glow flex-1 flex flex-col px-4 py-6 sm:px-6 lg:px-8 sm:py-8">
          <div
            key={`${activeTab}-${showUploadPanel ? 'upload' : 'view'}`}
            className="dm-page-enter mx-auto w-full max-w-[1380px] flex-1"
          >
            {showUploadPanel ? (
              <UploadZone
                onFileSelected={(file) => handleFileUpload(file)}
                onLoadSample={handleLoadSample}
                isLoading={isUploading}
                error={uploadError}
                compact={Boolean(dataset)}
              />
            ) : activeTab === 'dashboard' ? (
              <DashboardHome
                dataset={dataset}
                roles={roles}
                analysis={analysis}
                anomalies={anomalies}
                mlResults={mlResults}
                recentDatasets={recentDatasets}
                activities={activities}
                onNavigate={(tab) => setActiveTab(tab)}
                onOpenUpload={() => setShowUploadPanel(true)}
                onNewAnalysis={() => setShowUploadPanel(true)}
                onFileSelected={(file) => handleFileUpload(file)}
                onLoadSample={handleLoadSample}
                isUploading={isUploading}
                uploadError={uploadError}
              />
            ) : activeTab === 'history' ? (
              <ChatHistorySection
                threads={chatThreads.filter((t) => t.messages.length > 0)}
                activeThreadId={activeThreadId}
                hasDataset={Boolean(dataset)}
                onSelectThread={(threadId) => {
                  setActiveThreadId(threadId);
                  setActiveTab('chat');
                }}
                onDeleteThread={(threadId) => {
                  setChatThreads((prev) => prev.filter((t) => t.id !== threadId));
                  if (activeThreadId === threadId) setActiveThreadId(null);
                }}
                onClearAll={() => {
                  setChatThreads([]);
                  setActiveThreadId(null);
                }}
              />
            ) : activeTab === 'settings' ? (
              <SettingsSection
                settings={settings}
                onUpdateSettings={setSettings}
                onClearLocalWorkspace={handleClearLocalWorkspace}
              />
            ) : dataset && analysis && anomalies && forecast ? (
              <>
                {activeTab === 'explorer' && (
                  <DataAnalysisSection
                    dataset={dataset}
                    roles={roles}
                    onRolesChange={handleRolesChange}
                    analysis={analysis}
                    anomalies={anomalies}
                  />
                )}
                {activeTab === 'visualization' && (
                  <VisualizationSection
                    dataset={dataset}
                    roles={roles}
                    analysis={analysis}
                    theme={settings.theme}
                  />
                )}
                {activeTab === 'eda' && (
                  <EdaSection
                    dataset={dataset}
                    roles={roles}
                    analysis={analysis}
                    anomalies={anomalies}
                    thresholdSigma={settings.thresholdSigma}
                    onThresholdChange={(sigma) =>
                      setSettings((s) => ({ ...s, thresholdSigma: sigma }))
                    }
                    forecast={forecast}
                    forecastMetric={forecastMetric}
                    onForecastMetricChange={setForecastMetric}
                    forecastHorizon={forecastHorizon}
                    onForecastHorizonChange={setForecastHorizon}
                  />
                )}
                {activeTab === 'cleaning' && (
                  <DataCleaningSection
                    dataset={dataset}
                    analysis={analysis}
                    isModified={isModified}
                    canUndo={datasetUndoStack.length > 0}
                    onApplyCleaned={handleApplyCleaned}
                    onUndo={handleUndoClean}
                    onResetOriginal={handleResetOriginal}
                  />
                )}
                {activeTab === 'ml' && (
                  <MachineLearningSection
                    dataset={dataset}
                    defaultTestSplit={settings.defaultTestSplit}
                    mlResults={mlResults}
                    onModelTrained={(res) => {
                      setMlResults((prev) => [res, ...prev]);
                      logActivity(
                        'ml',
                        `Trained ${res.algorithmLabel}`,
                        `${res.task} on ${res.datasetName}`
                      );
                    }}
                    onClearModels={() => setMlResults([])}
                  />
                )}
                {activeTab === 'chat' && activeThread && (
                  <AiInsightsSection
                    dataset={dataset}
                    roles={roles}
                    analysis={analysis}
                    anomalies={anomalies}
                    forecast={forecast}
                    mlResults={mlResults}
                    insights={aiInsights}
                    onInsightsLoaded={setAiInsights}
                    activeThread={activeThread}
                    onUpdateThreadMessages={handleUpdateThreadMessages}
                    onNewThread={() => createNewThreadForDataset(dataset.fileName)}
                    onLogActivity={logActivity}
                  />
                )}
                {activeTab === 'reports' && (
                  <ReportsSection
                    dataset={dataset}
                    roles={roles}
                    analysis={analysis}
                    anomalies={anomalies}
                    forecast={forecast}
                    mlResults={mlResults}
                    insights={aiInsights}
                    onInsightsLoaded={setAiInsights}
                    onLogActivity={logActivity}
                  />
                )}
              </>
            ) : (
              <UploadZone
                onFileSelected={(file) => handleFileUpload(file)}
                onLoadSample={handleLoadSample}
                isLoading={isUploading}
                error={uploadError}
              />
            )}
          </div>

          {/* Clean SaaS Footer */}
          <footer className="mx-auto mt-10 w-full max-w-[1380px] border-t border-[var(--border-subtle)] pt-5 pb-2">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-[var(--text-muted)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display font-semibold text-[var(--text-secondary)]">
                  DataMind AI
                </span>
                <span>·</span>
                <span>AI-Powered Data Science Studio</span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  Server-side Gemini API &amp; ML engine
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                {dataset && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowUploadPanel(false);
                      setActiveTab('reports');
                    }}
                    className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Reports &amp; Exports
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadPanel(false);
                    setActiveTab('history');
                  }}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Chat History
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowUploadPanel(false);
                    setActiveTab('settings');
                  }}
                  className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Settings &amp; Health
                </button>
              </div>
            </div>
          </footer>
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        hasDataset={Boolean(dataset)}
        theme={settings.theme}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setShowUploadPanel(false);
        }}
        onOpenUpload={() => setShowUploadPanel(true)}
        onLoadSample={handleLoadSample}
        onToggleTheme={() =>
          setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
        }
      />
    </div>
    </MotionConfig>
  );
}
