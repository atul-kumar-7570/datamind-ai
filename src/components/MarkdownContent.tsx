import React from 'react';
import ReactMarkdown from 'react-markdown';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = ({ content, className = '' }) => {
  return (
    <div className={`space-y-2.5 text-sm leading-relaxed text-slate-200 ${className}`}>
      <ReactMarkdown
        components={{
          h1: ({ children }) => (
            <h4 className="mt-3 mb-1.5 font-display text-base font-semibold text-slate-50 first:mt-0">
              {children}
            </h4>
          ),
          h2: ({ children }) => (
            <h4 className="mt-3 mb-1.5 font-display text-sm font-semibold text-slate-100 first:mt-0">
              {children}
            </h4>
          ),
          h3: ({ children }) => (
            <h5 className="mt-2.5 mb-1 font-display text-sm font-semibold text-blue-300 first:mt-0">
              {children}
            </h5>
          ),
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1.5 pl-5 text-slate-300">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-slate-300">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-50">{children}</strong>
          ),
          em: ({ children }) => <em className="italic text-slate-200">{children}</em>,
          code: ({ children }) => (
            <code className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-xs text-blue-300">
              {children}
            </code>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-2 border border-slate-800 bg-slate-900/60 px-3.5 py-2 rounded-lg text-slate-300">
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
