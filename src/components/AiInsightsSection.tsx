import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles,
  Send,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  RotateCcw,
  Plus,
  Bot,
  User,
} from 'lucide-react';
import type {
  AnomalySummary,
  ChatMessage,
  ChatThread,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  GeminiInsightsResponse,
  MLTrainResult,
  ParsedDataset,
} from '../types/data';
import { buildAiSummaryPayload } from '../utils/aiPayload';
import { apiRequest, apiStreamRequest } from '../utils/apiClient';
import { MarkdownContent } from './MarkdownContent';

interface AiInsightsSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  forecast: ForecastResult;
  mlResults: MLTrainResult[];
  insights: GeminiInsightsResponse | null;
  onInsightsLoaded: (data: GeminiInsightsResponse) => void;
  activeThread: ChatThread;
  onUpdateThreadMessages: (threadId: string, messages: ChatMessage[], titleHint?: string) => void;
  onNewThread: () => void;
  onLogActivity: (type: 'ai_chat' | 'ai_insights', title: string, detail: string) => void;
}

const SUGGESTED_PROMPTS = [
  'Analyze my dataset.',
  'Find important patterns in my data.',
  'Explain the correlation between different columns.',
  'Identify missing values and data quality issues.',
  'Find unusual values and potential outliers.',
  'Generate a visualization recommendation for this dataset.',
  'Explain the trends in simple language.',
  'Suggest suitable machine learning algorithms.',
  'Summarize the most important findings.',
  'Help me understand this dataset as a beginner.',
];

export const AiInsightsSection: React.FC<AiInsightsSectionProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  forecast,
  mlResults,
  insights,
  onInsightsLoaded,
  activeThread,
  onUpdateThreadMessages,
  onNewThread,
  onLogActivity,
}) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [streamingText, setStreamingText] = useState<string>('');
  const [askError, setAskError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeThread.messages.length, streamingText]);

  const buildGroundedSummary = () => {
    const base = buildAiSummaryPayload(dataset, roles, analysis, anomalies, forecast);
    const datasetMl = mlResults.filter((m) => m.datasetName === dataset.fileName);
    if (datasetMl.length > 0) {
      base.trainedModels = datasetMl.map((m) => ({
        task: m.task,
        algorithm: m.algorithmLabel,
        target: m.target,
        features: m.features,
        metrics: m.metrics,
      }));
    }
    return base;
  };

  const handleGenerateInsights = async () => {
    setIsGenerating(true);
    setInsightsError(null);
    try {
      const summary = buildGroundedSummary();
      const data = await apiRequest<{ insights?: GeminiInsightsResponse }>('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName: dataset.fileName,
          summary,
        }),
      });
      if (!data.insights) {
        throw new Error('AI insights response did not include insights data.');
      }
      onInsightsLoaded(data.insights);
      onLogActivity('ai_insights', 'Generated AI Executive Insights', `Analyzed ${dataset.fileName}`);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Unable to reach AI insights service.');
    } finally {
      setIsGenerating(false);
    }
  };

  const runChatRequest = async (userText: string, baseMessages: ChatMessage[]) => {
    setAskError(null);
    setIsAsking(true);
    setStreamingText('');

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      text: userText,
      createdAt: new Date().toISOString(),
    };
    const nextWithUser = [...baseMessages, userMsg];
    const titleHint = baseMessages.length === 0 ? userText.slice(0, 48) : undefined;
    onUpdateThreadMessages(activeThread.id, nextWithUser, titleHint);

    try {
      const summary = buildGroundedSummary();
      const historyPayload = baseMessages.slice(-8).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      const fullAnswer = await apiStreamRequest(
        '/api/ask-data/stream',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            datasetName: dataset.fileName,
            question: userText,
            summary,
            history: historyPayload,
          }),
        },
        (partialText) => setStreamingText(partialText)
      );

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-a`,
        role: 'assistant',
        text: fullAnswer,
        createdAt: new Date().toISOString(),
      };
      onUpdateThreadMessages(activeThread.id, [...nextWithUser, assistantMsg]);
      onLogActivity('ai_chat', 'AI Data Analyst Query', userText.slice(0, 72));
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to answer question.');
    } finally {
      setStreamingText('');
      setIsAsking(false);
    }
  };

  const handleAskSubmit = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? question).trim();
    if (!trimmed || isAsking) return;
    if (!promptOverride) setQuestion('');
    await runChatRequest(trimmed, activeThread.messages);
  };

  const handleRegenerateLast = async () => {
    if (isAsking || activeThread.messages.length === 0) return;
    const msgs = [...activeThread.messages];
    if (msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    const lastUser = msgs[msgs.length - 1];
    if (!lastUser || lastUser.role !== 'user') return;
    const prior = msgs.slice(0, -1);
    await runChatRequest(lastUser.text, prior);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
      {/* Conversational AI Data Analyst Chat (7 cols on xl) */}
      <div className="dm-card flex flex-col overflow-hidden xl:col-span-7">
        {/* Chat Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-display text-base font-semibold text-[var(--text-primary)]">
                AI Data Analyst Chat
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Context: <span className="font-mono text-[var(--text-primary)]">{dataset.fileName}</span> · Streaming Gemini analyst grounded in computed stats
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeThread.messages.some((m) => m.role === 'assistant') && (
              <button
                type="button"
                disabled={isAsking}
                onClick={handleRegenerateLast}
                className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Regenerate</span>
              </button>
            )}
            <button
              type="button"
              disabled={isAsking}
              onClick={onNewThread}
              className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Conversation</span>
            </button>
          </div>
        </div>

        {/* Suggested Data Science Prompts */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-6 py-3.5">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            Suggested Analyst Prompts
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_PROMPTS.map((sq) => (
              <button
                key={sq}
                type="button"
                disabled={isAsking}
                onClick={() => handleAskSubmit(sq)}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-[var(--text-secondary)] transition-all hover:border-blue-500/50 hover:text-[var(--text-primary)] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {sq}
              </button>
            ))}
          </div>
        </div>

        {/* Messages Thread */}
        <div className="max-h-[520px] min-h-[260px] overflow-y-auto px-6 py-5 space-y-4">
          {activeThread.messages.length === 0 && !streamingText && (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Sparkles className="h-8 w-8 text-blue-500" />
              <p className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                Ask anything about {dataset.fileName}
              </p>
              <p className="mt-1 max-w-lg text-xs text-[var(--text-secondary)]">
                Choose a prompt above or ask your own question about correlations, data quality, outliers, visualizations, or suitable ML algorithms.
              </p>
            </div>
          )}

          {activeThread.messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={`rounded-xl p-4 ${
                msg.role === 'user'
                  ? 'ml-auto max-w-2xl border border-blue-500/30 bg-blue-600/10'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
                  {msg.role === 'user' ? (
                    <>
                      <User className="h-3 w-3 text-blue-500" />
                      <span>You</span>
                    </>
                  ) : (
                    <>
                      <Bot className="h-3 w-3 text-indigo-500" />
                      <span>DataMind AI Analyst</span>
                    </>
                  )}
                </span>

                {msg.role === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => handleCopyMessage(msg.id, msg.text)}
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                    title="Copy response"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        <span className="text-emerald-500">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {msg.role === 'assistant' ? (
                <MarkdownContent content={msg.text} />
              ) : (
                <p className="whitespace-pre-line text-sm text-[var(--text-primary)]">{msg.text}</p>
              )}
            </motion.div>
          ))}

          {/* Live Streaming / Typing Bubble */}
          {isAsking && (
            <div className="rounded-xl border border-blue-500/30 bg-[var(--bg-elevated)]/70 p-4">
              <div className="mb-2 flex items-center gap-2 font-mono text-[11px] text-blue-500">
                <RefreshCw className="h-3 w-3 animate-spin" />
                <span>{streamingText ? 'DataMind AI is streaming...' : 'Analyzing dataset context...'}</span>
              </div>
              {streamingText ? (
                <MarkdownContent content={streamingText} />
              ) : (
                <div className="flex items-center gap-1.5 py-2">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-blue-500 [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-500" />
                </div>
              )}
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Error & Composer */}
        <div className="border-t border-[var(--border-subtle)] p-4">
          {askError && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{askError}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskSubmit();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about patterns, correlations, anomalies, charts, or ML algorithms..."
              className="dm-input flex-1 rounded-xl px-4 py-2.5 text-sm placeholder:text-[var(--text-muted)]"
            />
            <button
              type="submit"
              disabled={isAsking || !question.trim()}
              className="dm-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>{isAsking ? 'Streaming...' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Structured Executive AI Insights & Grounded Context Rail (5 cols on xl) */}
      <div className="space-y-6 xl:col-span-5">
      <div className="dm-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Executive AI Briefing
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              JSON-schema structured report for {dataset.fileName}.
            </p>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateInsights}
            className="dm-btn-secondary inline-flex min-h-[38px] items-center gap-2 rounded-xl border-blue-500/35 bg-blue-500/10 px-4 py-2 text-xs font-semibold text-blue-500 hover:bg-blue-500/18 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {isGenerating
                ? 'Generating Briefing...'
                : insights
                  ? 'Regenerate Briefing'
                  : 'Generate Executive Briefing'}
            </span>
          </button>
        </div>

        {insightsError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{insightsError}</span>
          </div>
        )}

        {isGenerating && !insights && (
          <div className="mt-5 space-y-3 border-t border-[var(--border-subtle)] pt-5">
            <div className="h-4 w-40 animate-pulse rounded-md bg-[var(--bg-elevated)]" />
            <div className="h-4 w-full animate-pulse rounded-md bg-[var(--bg-elevated)]" />
            <div className="h-4 w-4/5 animate-pulse rounded-md bg-[var(--bg-elevated)]" />
          </div>
        )}

        {insights && (
          <div className="mt-5 space-y-5 border-t border-[var(--border-subtle)] pt-5">
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-blue-500">
                Executive Summary
              </h3>
              <MarkdownContent content={insights.executiveSummary} className="mt-1.5" />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <h4 className="text-xs font-semibold text-[var(--text-primary)]">Anomaly Diagnosis</h4>
                <MarkdownContent content={insights.anomalyInterpretation} className="mt-1.5 text-xs" />
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <h4 className="text-xs font-semibold text-[var(--text-primary)]">Forecast Outlook</h4>
                <MarkdownContent content={insights.forecastInterpretation} className="mt-1.5 text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div>
                <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Key Findings
                </h4>
                <div className="space-y-3">
                  {insights.keyFindings.map((f, idx) => {
                    const borderAccent =
                      f.impact === 'positive'
                        ? 'border-l-emerald-500'
                        : f.impact === 'critical'
                          ? 'border-l-red-500'
                          : f.impact === 'warning'
                            ? 'border-l-amber-500'
                            : 'border-l-blue-500';
                    const badgeStyle =
                      f.impact === 'positive'
                        ? 'bg-emerald-500/12 text-emerald-500'
                        : f.impact === 'critical'
                          ? 'bg-red-500/12 text-red-400'
                          : f.impact === 'warning'
                            ? 'bg-amber-500/12 text-amber-500'
                            : 'bg-blue-500/12 text-blue-500';
                    return (
                      <div
                        key={idx}
                        className={`rounded-xl border border-[var(--border-subtle)] border-l-[3px] ${borderAccent} p-4`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">{f.title}</span>
                          <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${badgeStyle}`}>
                            {f.impact}
                          </span>
                        </div>
                        <MarkdownContent content={f.detail} className="mt-1.5 text-xs" />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Recommended Actions
                </h4>
                <div className="space-y-3">
                  {insights.recommendedActions.map((a, idx) => {
                    const p = a.priority.toLowerCase();
                    const pBadge =
                      p === 'high'
                        ? 'bg-red-500/12 text-red-400'
                        : p === 'medium'
                          ? 'bg-amber-500/12 text-amber-500'
                          : 'bg-blue-500/12 text-blue-500';
                    return (
                      <div key={idx} className="rounded-xl border border-[var(--border-subtle)] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">{a.action}</span>
                          <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${pBadge}`}>
                            {a.priority}
                          </span>
                        </div>
                        <MarkdownContent content={a.rationale} className="mt-1.5 text-xs" />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Grounded Context Summary Pill Box */}
      <div className="dm-card p-5">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Grounded Context Sent to AI
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-lg bg-[var(--bg-elevated)] p-3">
            <p className="text-[var(--text-muted)]">Dataset Shape</p>
            <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {dataset.rows.length} × {dataset.columns.length}
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)] p-3">
            <p className="text-[var(--text-muted)]">Quality / Alerts</p>
            <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {analysis.qualityScore}/100 · {anomalies.totalAlerts} alerts
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)] p-3">
            <p className="text-[var(--text-muted)]">Top Correlation</p>
            <p className="mt-0.5 truncate font-mono font-semibold text-[var(--text-primary)]">
              {analysis.correlations.strongestPairs[0]
                ? `${analysis.correlations.strongestPairs[0].colA} ↔ ${analysis.correlations.strongestPairs[0].colB}`
                : 'None'}
            </p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)] p-3">
            <p className="text-[var(--text-muted)]">Trained ML Runs</p>
            <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {mlResults.filter((m) => m.datasetName === dataset.fileName).length} model(s)
            </p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
