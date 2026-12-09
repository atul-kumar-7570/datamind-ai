import React, { useState } from 'react';
import { Sparkles, Send, AlertCircle, RefreshCw } from 'lucide-react';
import type {
  AnomalySummary,
  ColumnRoles,
  DatasetAnalysis,
  ForecastResult,
  GeminiInsightsResponse,
  ParsedDataset,
} from '../types/data';
import { buildAiSummaryPayload } from '../utils/aiPayload';
import { MarkdownContent } from './MarkdownContent';

interface AiInsightsSectionProps {
  dataset: ParsedDataset;
  roles: ColumnRoles;
  analysis: DatasetAnalysis;
  anomalies: AnomalySummary;
  forecast: ForecastResult;
  insights: GeminiInsightsResponse | null;
  onInsightsLoaded: (data: GeminiInsightsResponse) => void;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export const AiInsightsSection: React.FC<AiInsightsSectionProps> = ({
  dataset,
  roles,
  analysis,
  anomalies,
  forecast,
  insights,
  onInsightsLoaded,
}) => {
  const [isGenerating, setIsGenerating] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const handleGenerateInsights = async () => {
    setIsGenerating(true);
    setInsightsError(null);
    try {
      const summary = buildAiSummaryPayload(dataset, roles, analysis, anomalies, forecast);
      const response = await fetch('/api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName: dataset.fileName,
          summary,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate insights from Gemini API.');
      }
      onInsightsLoaded(data.insights as GeminiInsightsResponse);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Unable to reach AI insights service.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAskSubmit = async (qText?: string) => {
    const trimmed = (qText ?? question).trim();
    if (!trimmed || isAsking) return;

    setAskError(null);
    const updatedHistory: ChatMessage[] = [...chatHistory, { role: 'user', text: trimmed }];
    setChatHistory(updatedHistory);
    if (!qText) setQuestion('');
    setIsAsking(true);

    try {
      const summary = buildAiSummaryPayload(dataset, roles, analysis, anomalies, forecast);
      const response = await fetch('/api/ask-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName: dataset.fileName,
          question: trimmed,
          summary,
          history: chatHistory,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to get an answer from Gemini API.');
      }
      setChatHistory([...updatedHistory, { role: 'assistant', text: data.answer }]);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to answer question.');
    } finally {
      setIsAsking(false);
    }
  };

  const starterQuestions = [
    'Which category is driving the highest profit margin?',
    'What caused the largest flagged anomaly in this dataset?',
    'What should we prioritize first to improve net profit?',
  ];

  return (
    <div className="space-y-6">
      {/* Header & Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] p-6">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Google Gemini Intelligence & Action Plan
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Analyzes your calculated totals, quality audit, flagged anomalies, and regression forecast using Gemini.
          </p>
        </div>

        <button
          type="button"
          disabled={isGenerating}
          onClick={handleGenerateInsights}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isGenerating ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          <span>
            {isGenerating
              ? 'Generating Insights...'
              : insights
                ? 'Regenerate AI Insights'
                : 'Generate AI Insights'}
          </span>
        </button>
      </div>

      {insightsError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/40 p-4 text-sm text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <div>
            <p className="font-medium text-red-100">AI Insights Error</p>
            <p className="mt-0.5 text-red-300">{insightsError}</p>
          </div>
        </div>
      )}

      {isGenerating && !insights && (
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div className="h-5 w-48 animate-pulse rounded bg-slate-800" />
          <div className="h-4 w-full animate-pulse rounded bg-slate-800/80" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-slate-800/80" />
          <div className="grid grid-cols-1 gap-4 pt-4 md:grid-cols-2">
            <div className="h-24 animate-pulse rounded-lg bg-slate-800/60" />
            <div className="h-24 animate-pulse rounded-lg bg-slate-800/60" />
          </div>
        </div>
      )}

      {!insights && !isGenerating && !insightsError && (
        <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-purple-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-100">
            Ready to interpret {dataset.fileName}
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-400">
            Click &ldquo;Generate AI Insights&rdquo; above to receive a structured executive briefing, anomaly diagnosis, and practical recommendations grounded strictly in your computed data.
          </p>
        </div>
      )}

      {insights && (
        <div className="space-y-6">
          {/* Executive Summary */}
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
            <h3 className="font-display text-sm font-semibold text-blue-400">Executive Summary</h3>
            <MarkdownContent
              content={insights.executiveSummary}
              className="mt-2 text-base text-slate-100"
            />

            <div className="mt-5 grid grid-cols-1 gap-6 border-t border-slate-800 pt-5 md:grid-cols-2">
              <div>
                <h4 className="text-xs font-semibold text-slate-300">Anomaly Diagnosis</h4>
                <MarkdownContent
                  content={insights.anomalyInterpretation}
                  className="mt-1.5 text-slate-400"
                />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-300">Forecast Outlook</h4>
                <MarkdownContent
                  content={insights.forecastInterpretation}
                  className="mt-1.5 text-slate-400"
                />
              </div>
            </div>
          </div>

          {/* Key Findings & Practical Actions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
              <h3 className="font-display text-base font-semibold text-slate-100">Key Findings</h3>
              <div className="mt-4 divide-y divide-slate-800">
                {insights.keyFindings.map((finding, idx) => {
                  const impactColor =
                    finding.impact === 'positive'
                      ? 'text-emerald-400'
                      : finding.impact === 'critical'
                        ? 'text-red-400'
                        : finding.impact === 'warning'
                          ? 'text-amber-400'
                          : 'text-blue-400';
                  return (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <MarkdownContent
                          content={finding.title}
                          className="font-medium text-slate-100"
                        />
                        <span className={`font-mono text-xs capitalize shrink-0 ${impactColor}`}>
                          {finding.impact}
                        </span>
                      </div>
                      <MarkdownContent
                        content={finding.detail}
                        className="mt-1 text-slate-400"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
              <h3 className="font-display text-base font-semibold text-slate-100">
                Recommended Actions
              </h3>
              <div className="mt-4 divide-y divide-slate-800">
                {insights.recommendedActions.map((item, idx) => {
                  const prioLower = item.priority.toLowerCase();
                  const prioColor =
                    prioLower === 'high'
                      ? 'text-red-400'
                      : prioLower === 'medium'
                        ? 'text-amber-400'
                        : 'text-blue-400';
                  return (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <MarkdownContent
                          content={item.action}
                          className="font-medium text-slate-100"
                        />
                        <span className={`font-mono text-xs shrink-0 ${prioColor}`}>
                          {item.priority} Priority
                        </span>
                      </div>
                      <MarkdownContent
                        content={item.rationale}
                        className="mt-1 text-slate-400"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ask Your Data Interactive Panel */}
      <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
        <h3 className="font-display text-base font-semibold text-slate-100">
          Ask Questions About This Dataset
        </h3>
        <p className="mt-0.5 text-xs text-slate-400">
          Answers are grounded strictly in the computed statistics, anomalies, and trends of {dataset.fileName}.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {starterQuestions.map((sq) => (
            <button
              key={sq}
              type="button"
              disabled={isAsking}
              onClick={() => handleAskSubmit(sq)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>

        {chatHistory.length > 0 && (
          <div className="mt-5 space-y-4 border-t border-slate-800 pt-4">
            {chatHistory.map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-lg p-4 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'border border-blue-500/30 bg-blue-950/20 text-slate-100'
                    : 'border border-slate-800 bg-slate-950/60 text-slate-200'
                }`}
              >
                <p className="mb-1.5 font-mono text-xs text-slate-400">
                  {msg.role === 'user' ? 'You' : 'Gemini Analyst'}
                </p>
                {msg.role === 'assistant' ? (
                  <MarkdownContent content={msg.text} />
                ) : (
                  <p className="whitespace-pre-line">{msg.text}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {askError && (
          <div className="mt-4 flex items-center gap-2 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{askError}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAskSubmit();
          }}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a follow-up question about sales, expenses, or anomalies..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isAsking || !question.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span>{isAsking ? 'Thinking...' : 'Ask'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
