import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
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
  Upload,
  Sun,
  Moon,
  Database,
  CornerDownLeft,
} from 'lucide-react';
import type { ThemeMode, WorkspaceTab } from '../types/data';
import type { SampleDatasetId } from '../utils/fileParser';

interface CommandItem {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  hasDataset: boolean;
  theme: ThemeMode;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenUpload: () => void;
  onLoadSample: (id: SampleDatasetId) => void;
  onToggleTheme: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  hasDataset,
  theme,
  onSelectTab,
  onOpenUpload,
  onLoadSample,
  onToggleTheme,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  const items: CommandItem[] = useMemo(
    () => [
      {
        id: 'act-upload',
        label: 'Upload CSV, Excel, or JSON Dataset',
        group: 'Actions',
        hint: 'Import',
        icon: Upload,
        action: () => onOpenUpload(),
      },
      {
        id: 'act-theme',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        group: 'Actions',
        hint: 'Theme',
        icon: theme === 'dark' ? Sun : Moon,
        action: () => onToggleTheme(),
      },
      {
        id: 'nav-dashboard',
        label: 'Go to Dashboard',
        group: 'Navigation',
        icon: LayoutDashboard,
        action: () => onSelectTab('dashboard'),
      },
      {
        id: 'nav-chat',
        label: 'Open AI Data Analyst Chat',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: MessageSquareText,
        disabled: !hasDataset,
        action: () => onSelectTab('chat'),
      },
      {
        id: 'nav-explorer',
        label: 'Open Dataset Explorer',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: TableProperties,
        disabled: !hasDataset,
        action: () => onSelectTab('explorer'),
      },
      {
        id: 'nav-viz',
        label: 'Open Interactive Visualization Studio',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: BarChart3,
        disabled: !hasDataset,
        action: () => onSelectTab('visualization'),
      },
      {
        id: 'nav-eda',
        label: 'Open Exploratory Data Analysis (EDA)',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: Microscope,
        disabled: !hasDataset,
        action: () => onSelectTab('eda'),
      },
      {
        id: 'nav-clean',
        label: 'Open Smart Data Cleaning',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: Sparkles,
        disabled: !hasDataset,
        action: () => onSelectTab('cleaning'),
      },
      {
        id: 'nav-ml',
        label: 'Open Machine Learning Lab',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: BrainCircuit,
        disabled: !hasDataset,
        action: () => onSelectTab('ml'),
      },
      {
        id: 'nav-reports',
        label: 'Open Reports & Exports',
        group: 'Navigation',
        hint: hasDataset ? undefined : 'Requires dataset',
        icon: FileOutput,
        disabled: !hasDataset,
        action: () => onSelectTab('reports'),
      },
      {
        id: 'nav-history',
        label: 'View Chat History',
        group: 'Navigation',
        icon: History,
        action: () => onSelectTab('history'),
      },
      {
        id: 'nav-settings',
        label: 'Workspace Settings & API Diagnostics',
        group: 'Navigation',
        icon: Settings,
        action: () => onSelectTab('settings'),
      },
      {
        id: 'sample-retail',
        label: 'Load Sample: B2B Operations & Revenue',
        group: 'Sample Datasets',
        hint: 'EDA',
        icon: Database,
        action: () => onLoadSample('retail'),
      },
      {
        id: 'sample-churn',
        label: 'Load Sample: SaaS Customer Churn',
        group: 'Sample Datasets',
        hint: 'Classification',
        icon: Database,
        action: () => onLoadSample('churn'),
      },
      {
        id: 'sample-housing',
        label: 'Load Sample: Property Valuation',
        group: 'Sample Datasets',
        hint: 'Regression',
        icon: Database,
        action: () => onLoadSample('housing'),
      },
    ],
    [hasDataset, theme, onOpenUpload, onToggleTheme, onSelectTab, onLoadSample]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q) ||
        (it.hint && it.hint.toLowerCase().includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter') {
        const chosen = filtered[selectedIdx];
        if (chosen && !chosen.disabled) {
          e.preventDefault();
          chosen.action();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, selectedIdx, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="Command palette"
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIdx(0);
                }}
                placeholder="Type a command or jump to a workspace..."
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No matching commands found.
                </p>
              ) : (
                filtered.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === selectedIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      onMouseEnter={() => setSelectedIdx(idx)}
                      onClick={() => {
                        if (item.disabled) return;
                        item.action();
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'bg-blue-600/12 text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-500' : ''}`} />
                        <span className="truncate font-medium">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        {item.hint && (
                          <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                            {item.hint}
                          </span>
                        )}
                        {active && !item.disabled && (
                          <CornerDownLeft className="h-3.5 w-3.5 text-blue-500" />
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
