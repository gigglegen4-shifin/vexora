import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  language: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  return (
    <div className="my-3 rounded-xl overflow-hidden border border-[#2A2A2A] bg-[#0B0B0B]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#161616] border-b border-[#252525]">
        <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-[#FFD000] transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <div className="overflow-x-auto text-xs">
        <SyntaxHighlighter
          language={language || 'text'}
          style={oneDark}
          customStyle={{
            margin: 0,
            padding: '0.875rem 1rem',
            background: '#0B0B0B',
            fontSize: '0.78rem',
            lineHeight: 1.55,
          }}
          wrapLongLines={false}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

interface MarkdownMessageProps {
  content: string;
  isStreaming?: boolean;
}

export function MarkdownMessage({ content, isStreaming }: MarkdownMessageProps) {
  return (
    <div className="text-sm leading-relaxed text-neutral-100 break-words space-y-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => (
            <h1 className="font-display font-bold text-lg text-white mt-4 mb-2 border-b border-[#262626] pb-1">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="font-display font-bold text-base text-[#FFD000] mt-3.5 mb-1.5">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-semibold text-sm text-white mt-3 mb-1">{children}</h3>
          ),
          p: ({ children }) => <p className="my-1.5 leading-relaxed">{children}</p>,
          ul: ({ children }) => <ul className="list-disc pl-5 my-2 space-y-1">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal pl-5 my-2 space-y-1">{children}</ol>,
          li: ({ children }) => <li className="text-neutral-200">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-[#FFD000] bg-[#141414] px-3.5 py-2 my-2.5 rounded-r-lg text-neutral-300 italic">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="border-[#292929] my-3" />,
          strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
          a: ({ href, children }) => {
            const safeHref = href && /^https?:\/\//i.test(href) ? href : '';
            if (!safeHref) return <span>{children}</span>;
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#FFD000] underline underline-offset-2 hover:text-[#FFE055]"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-[#2A2A2A]">
              <table className="w-full text-left border-collapse text-xs">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-[#191919] text-[#FFD000]">{children}</thead>,
          th: ({ children }) => (
            <th className="px-3 py-2 font-semibold border-b border-[#2A2A2A] whitespace-nowrap">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 border-b border-[#1E1E1E] text-neutral-200 align-top">
              {children}
            </td>
          ),
          code: ({ className, children }) => {
            const match = /language-([\w-]+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            if (match || text.includes('\n')) {
              return <CodeBlock language={match?.[1] || 'text'} code={text} />;
            }
            return (
              <code className="px-1.5 py-0.5 rounded bg-[#1E1E1E] border border-[#2E2E2E] text-[#FFD000] font-mono text-[0.82em]">
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block w-2 h-4 ml-0.5 align-middle bg-[#FFD000] animate-pulse rounded-[2px]"
        />
      )}
    </div>
  );
}
