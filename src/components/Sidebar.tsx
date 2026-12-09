import React from 'react';
import { motion } from 'motion/react';
import {
  LayoutDashboard,
  MessageSquareText,
  TableProperties,
  BarChart3,
  Microscope,
  Sparkles,
  BrainCircuit,
  FileOutput,
  History,
  Settings,
  PlusCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  X,
  Database,
} from 'lucide-react';
import type { ParsedDataset, ThemeMode, WorkspaceTab } from '../types/data';
import { formatBytes, formatNumber } from '../utils/formatters';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onNewAnalysis: () => void;
  dataset: ParsedDataset | null;
  hasLastFile: boolean;
  onSheetChange: (sheetName: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  chatCount: number;
  mlCount: number;
  isCleaned: boolean;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    requiresDataset?: boolean;
  }>;
}> = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'chat', label: 'AI Data Chat', icon: MessageSquareText, requiresDataset: true },
      { id: 'explorer', label: 'Dataset Explorer', icon: TableProperties, requiresDataset: true },
      { id: 'visualization', label: 'Data Visualization', icon: BarChart3, requiresDataset: true },
      { id: 'eda', label: 'Exploratory Analysis', icon: Microscope, requiresDataset: true },
    ],
  },
  {
    label: 'Engineering & ML',
    items: [
      { id: 'cleaning', label: 'Smart Data Cleaning', icon: Sparkles, requiresDataset: true },
      { id: 'ml', label: 'Machine Learning Lab', icon: BrainCircuit, requiresDataset: true },
      { id: 'reports', label: 'Reports & Exports', icon: FileOutput, requiresDataset: true },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'history', label: 'Chat History', icon: History },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  onNewAnalysis,
  dataset,
  hasLastFile,
  onSheetChange,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  theme,
  onToggleTheme,
  chatCount,
  mlCount,
  isCleaned,
}) => {
  const renderNavContent = (isMobile = false) => {
    const isMini = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <button
            type="button"
            onClick={() => {
              onSelectTab('dashboard');
              if (isMobile) onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer min-w-0 group"
            title="DataMind AI Dashboard"
          >
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/25 transition-transform duration-150 group-hover:scale-105">
              <BrainCircuit className="h-4 w-4" />
            </div>
            {!isMini && (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                    DataMind AI
                  </span>
                  <span className="rounded-md bg-blue-500/12 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-blue-500">
                    Pro
                  </span>
                </div>
                <span className="block text-[10px] font-medium text-[var(--text-muted)] tracking-wider uppercase">
                  Data Science Studio
                </span>
              </div>
            )}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="hidden lg:flex rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* New Analysis CTA */}
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              onNewAnalysis();
              if (isMobile) onCloseMobile();
            }}
            title="New Analysis"
            className={`dm-btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold cursor-pointer ${
              isMini ? 'px-0' : ''
            }`}
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            {!isMini && <span>New Analysis</span>}
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!isMini && (
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const disabled = Boolean(item.requiresDataset && !dataset);
                  const isActive = activeTab === item.id;
                  const badge =
                    item.id === 'history' && chatCount > 0
                      ? chatCount
                      : item.id === 'ml' && mlCount > 0
                        ? mlCount
                        : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={disabled}
                      title={
                        disabled
                          ? `${item.label} (Upload or load a dataset first)`
                          : item.label
                      }
                      onClick={() => {
                        onSelectTab(item.id);
                        if (isMobile) onCloseMobile();
                      }}
                      className={`group relative flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isActive
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                      } ${isMini ? 'justify-center px-2' : ''}`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={isMobile ? 'sidebar-pill-mobile' : 'sidebar-pill-desktop'}
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600/14 to-indigo-600/10 border border-blue-500/25 shadow-xs"
                        />
                      )}
                      {isActive && !isMini && (
                        <span className="relative z-10 -ml-3 mr-1.5 h-4 w-[3px] rounded-r-full bg-blue-500" />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                            isActive ? 'text-blue-500' : 'group-hover:scale-105'
                          }`}
                        />
                        {!isMini && <span className="truncate">{item.label}</span>}
                      </span>
                      {!isMini && badge !== null && (
                        <span className="relative z-10 ml-2 rounded-full bg-blue-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-500 tabular-nums">
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Active Dataset Card */}
        {dataset && !isMini && (
          <div className="mx-3 mb-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                <Database className="h-3.5 w-3.5 text-blue-500" />
                Active Dataset
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase ${
                  isCleaned
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-blue-500/12 text-blue-500'
                }`}
              >
                {isCleaned ? 'Cleaned' : dataset.fileType}
              </span>
            </div>
            <p
              className="mt-1.5 truncate font-mono text-xs font-medium text-[var(--text-primary)]"
              title={dataset.fileName}
            >
              {dataset.fileName}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatNumber(dataset.rows.length, 0)} rows · {dataset.columns.length} cols ·{' '}
              {formatBytes(dataset.fileSizeBytes)}
            </p>

            {dataset.sheetNames && dataset.sheetNames.length > 1 && hasLastFile && (
              <div className="mt-2.5">
                <label
                  htmlFor={isMobile ? 'sheet-select-mobile' : 'sheet-select'}
                  className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  Excel Sheet
                </label>
                <select
                  id={isMobile ? 'sheet-select-mobile' : 'sheet-select'}
                  value={dataset.activeSheet ?? ''}
                  onChange={(e) => onSheetChange(e.target.value)}
                  className="dm-input w-full rounded-lg px-2.5 py-1.5 text-xs"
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

        {/* Footer Theme Toggle */}
        <div className="border-t border-[var(--border-subtle)] p-3">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className={`dm-btn-secondary flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer ${
              isMini ? 'justify-center px-0' : 'justify-between'
            }`}
          >
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-indigo-500" />
              )}
              {!isMini && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
            </span>
            {!isMini && (
              <span className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                {theme}
              </span>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-all duration-200 z-30 ${
          collapsed ? 'lg:w-[74px]' : 'lg:w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] shadow-2xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
