import React, { useState } from 'react';
import { History, MessageSquareText, Trash2, Search, ArrowRight } from 'lucide-react';
import type { ChatThread } from '../types/data';

interface ChatHistorySectionProps {
  threads: ChatThread[];
  activeThreadId: string | null;
  hasDataset: boolean;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onClearAll: () => void;
}

export const ChatHistorySection: React.FC<ChatHistorySectionProps> = ({
  threads,
  activeThreadId,
  hasDataset,
  onSelectThread,
  onDeleteThread,
  onClearAll,
}) => {
  const [query, setQuery] = useState('');

  const filtered = threads.filter((t) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.datasetName.toLowerCase().includes(q) ||
      t.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="dm-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/12 text-blue-500">
              <History className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Chat History
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Saved AI Data Analyst conversations stored locally in your browser.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search conversations..."
                className="dm-input w-56 rounded-lg py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
            {threads.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="dm-input inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-red-400 hover:border-red-500/40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="dm-card p-10 text-center">
          <MessageSquareText className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
          <p className="mt-3 font-display text-sm font-semibold text-[var(--text-primary)]">
            No Saved Conversations Found
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Start chatting in AI Data Chat after loading a dataset to build your analysis history.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((thread) => {
            const lastMsg = thread.messages[thread.messages.length - 1];
            const isCurrent = thread.id === activeThreadId;
            return (
              <div
                key={thread.id}
                className={`dm-card flex flex-wrap items-center justify-between gap-4 p-5 ${
                  isCurrent ? 'border-blue-500/40' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-display text-sm font-semibold text-[var(--text-primary)]">
                      {thread.title}
                    </span>
                    <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {thread.datasetName}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {thread.messages.length} msg(s)
                    </span>
                  </div>
                  {lastMsg && (
                    <p className="mt-1.5 truncate text-xs text-[var(--text-secondary)]">
                      {lastMsg.role === 'user' ? 'You: ' : 'AI: '}
                      {lastMsg.text}
                    </p>
                  )}
                  <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                    Updated {new Date(thread.updatedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!hasDataset}
                    onClick={() => onSelectThread(thread.id)}
                    title={hasDataset ? 'Open in AI Data Chat' : 'Load a dataset first to open chat'}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-40 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThread(thread.id)}
                    className="dm-input rounded-lg p-1.5 text-[var(--text-muted)] hover:text-red-400 cursor-pointer"
                    title="Delete conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
