import React, { useState } from 'react';
import {
  Settings,
  Sun,
  Moon,
  Activity,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { CurrencyCode, WorkspaceSettings } from '../types/data';
import { apiRequest } from '../utils/apiClient';

interface SettingsSectionProps {
  settings: WorkspaceSettings;
  onUpdateSettings: (next: WorkspaceSettings) => void;
  onClearLocalWorkspace: () => void;
}

interface HealthCheckState {
  checked: boolean;
  loading: boolean;
  ok?: boolean;
  geminiConfigured?: boolean;
  mlEngine?: string;
  error?: string;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  settings,
  onUpdateSettings,
  onClearLocalWorkspace,
}) => {
  const [health, setHealth] = useState<HealthCheckState>({ checked: false, loading: false });

  const runHealthCheck = async () => {
    setHealth({ checked: false, loading: true });
    try {
      const data = await apiRequest<{
        ok?: boolean;
        geminiConfigured?: boolean;
        mlEngine?: string;
      }>('/api/health');
      setHealth({
        checked: true,
        loading: false,
        ok: Boolean(data.ok),
        geminiConfigured: Boolean(data.geminiConfigured),
        mlEngine: data.mlEngine ?? 'typescript-node',
      });
    } catch (err) {
      setHealth({
        checked: true,
        loading: false,
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach /api/health',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="dm-card p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-500/12 text-[var(--text-primary)]">
            <Settings className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Workspace Settings
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Customize appearance, currency formatting, statistical defaults, and verify backend API connectivity.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Appearance & Preferences */}
        <div className="dm-card p-6 space-y-5">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
            Appearance & Formatting
          </h2>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Theme Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'border-blue-500 bg-blue-500/15 text-blue-500'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark Theme</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  settings.theme === 'light'
                    ? 'border-blue-500 bg-blue-500/15 text-blue-500'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Light Theme</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Display Currency
            </label>
            <select
              value={settings.currency}
              onChange={(e) =>
                onUpdateSettings({ ...settings, currency: e.target.value as CurrencyCode })
              }
              className="dm-input w-full rounded-lg px-3 py-2 text-xs"
            >
              <option value="INR">Indian Rupee (INR ₹)</option>
              <option value="USD">US Dollar (USD $)</option>
              <option value="EUR">Euro (EUR €)</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              Anomaly Z-Score Threshold ({settings.thresholdSigma}σ)
            </label>
            <select
              value={settings.thresholdSigma}
              onChange={(e) =>
                onUpdateSettings({ ...settings, thresholdSigma: Number(e.target.value) })
              }
              className="dm-input w-full rounded-lg px-3 py-2 text-xs"
            >
              <option value={2.0}>2.0σ (Strict)</option>
              <option value={2.5}>2.5σ (Standard)</option>
              <option value={3.0}>3.0σ (Conservative)</option>
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-secondary)]">
                Default ML Test Split
              </span>
              <span className="font-mono text-[var(--text-primary)]">
                {Math.round(settings.defaultTestSplit * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.4}
              step={0.05}
              value={settings.defaultTestSplit}
              onChange={(e) =>
                onUpdateSettings({ ...settings, defaultTestSplit: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        {/* Backend Status & Local Storage */}
        <div className="space-y-6">
          <div className="dm-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-[var(--text-primary)]">
                <Activity className="h-4 w-4 text-blue-500" />
                <span>Backend & Gemini API Diagnostics</span>
              </h2>
              <button
                type="button"
                disabled={health.loading}
                onClick={runHealthCheck}
                className="dm-input inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium hover:border-blue-500/40 cursor-pointer"
              >
                {health.loading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                <span>Test /api/health</span>
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              API keys remain exclusively on the Express backend (`process.env.GEMINI_API_KEY`).
            </p>

            {health.checked && (
              <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">Express Backend</span>
                  {health.ok ? (
                    <span className="inline-flex items-center gap-1 font-mono text-emerald-500">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-red-400">
                      <AlertCircle className="h-3.5 w-3.5" /> Offline
                    </span>
                  )}
                </div>
                {health.ok && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">Gemini API Key Configured</span>
                      <span
                        className={`font-mono ${
                          health.geminiConfigured ? 'text-emerald-500' : 'text-amber-500'
                        }`}
                      >
                        {health.geminiConfigured ? 'Yes (Server Secret Ready)' : 'No (Set in .env)'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">ML Training Engine</span>
                      <span className="font-mono text-[var(--text-primary)]">{health.mlEngine}</span>
                    </div>
                  </>
                )}
                {health.error && <p className="text-red-400">{health.error}</p>}
              </div>
            )}
          </div>

          <div className="dm-card p-6">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
              Local Workspace Storage
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Clears saved chat threads, recent dataset logs, and activity history from browser `localStorage`.
            </p>
            <button
              type="button"
              onClick={onClearLocalWorkspace}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Saved Workspace History</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
