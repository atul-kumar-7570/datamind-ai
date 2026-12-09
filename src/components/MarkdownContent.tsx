import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Check, Copy } from 'lucide-react';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

const CodeBlock: React.FC<{ codeText: string; language?: string }> = ({ codeText, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[#0b1020] text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5 text-[11px] text-slate-400">
        <span className="font-mono uppercase">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code className="font-mono text-slate-200">{codeText}</code>
      </pre>
    </div>
  );
};

export const MarkdownContent: React.FC<MarkdownContentProps> = ({ content, className = '' }) => {
  return (
    <div className={`space-y-2.5 text-sm leading-relaxed text-[var(--text-primary)] ${className}`}>
      <ReactMarkdown
        components={{
          h1: ({ children }) => (
            <h4 className="mt-3 mb-1.5 font-display text-base font-semibold text-[var(--text-primary)] first:mt-0">
              {children}
            </h4>
          ),
          h2: ({ children }) => (
            <h4 className="mt-3 mb-1.5 font-display text-sm font-semibold text-[var(--text-primary)] first:mt-0">
              {children}
            </h4>
          ),
          h3: ({ children }) => (
            <h5 className="mt-2.5 mb-1 font-display text-sm font-semibold text-blue-500 first:mt-0">
              {children}
            </h5>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1.5 pl-5 text-[var(--text-secondary)]">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-[var(--text-secondary)]">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--text-primary)]">{children}</strong>
          ),
          em: ({ children }) => <em className="italic text-[var(--text-secondary)]">{children}</em>,
          pre: ({ children }) => <>{children}</>,
          code: ({ className: codeClass, children }) => {
            const match = /language-(\w+)/.exec(codeClass || '');
            const text = String(children).replace(/\n$/, '');
            if (match || text.includes('\n')) {
              return <CodeBlock codeText={text} language={match?.[1]} />;
            }
            return (
              <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-xs text-blue-500">
                {children}
              </code>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="my-2 rounded-lg border-l-2 border-blue-500 bg-[var(--bg-elevated)] px-3.5 py-2 text-[var(--text-secondary)]">
              {children}
            </blockquote>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
