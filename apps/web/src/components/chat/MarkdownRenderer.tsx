'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';

interface MarkdownRendererProps {
    content: string;
    className?: string;
}

const components: Components = {
    // Headings
    h1: ({ children }) => (
        <h1 className="text-base font-bold text-zinc-100 mt-4 mb-2 first:mt-0">{children}</h1>
    ),
    h2: ({ children }) => (
        <h2 className="text-sm font-bold text-zinc-100 mt-3 mb-1.5 first:mt-0">{children}</h2>
    ),
    h3: ({ children }) => (
        <h3 className="text-sm font-semibold text-zinc-200 mt-2.5 mb-1 first:mt-0">{children}</h3>
    ),

    // Paragraphs
    p: ({ children }) => (
        <p className="text-sm text-zinc-200 leading-relaxed mb-2 last:mb-0">{children}</p>
    ),

    // Lists
    ul: ({ children }) => (
        <ul className="list-disc list-outside ml-4 mb-2 space-y-0.5 text-sm text-zinc-200">{children}</ul>
    ),
    ol: ({ children }) => (
        <ol className="list-decimal list-outside ml-4 mb-2 space-y-0.5 text-sm text-zinc-200">{children}</ol>
    ),
    li: ({ children }) => (
        <li className="leading-relaxed">{children}</li>
    ),

    // Inline code
    code: ({ children, className }) => {
        const isBlock = className?.includes('language-');
        if (isBlock) {
            return (
                <code className={`text-xs ${className || ''}`}>
                    {children}
                </code>
            );
        }
        return (
            <code className="px-1.5 py-0.5 rounded bg-zinc-700/60 text-indigo-300 text-xs font-mono">
                {children}
            </code>
        );
    },

    // Code blocks
    pre: ({ children }) => (
        <pre className="bg-zinc-900/80 border border-zinc-700/50 rounded-lg p-3 mb-2 overflow-x-auto text-xs leading-relaxed">
            {children}
        </pre>
    ),

    // Strong / emphasis
    strong: ({ children }) => (
        <strong className="font-semibold text-zinc-100">{children}</strong>
    ),
    em: ({ children }) => (
        <em className="italic text-zinc-300">{children}</em>
    ),

    // Links
    a: ({ href, children }) => (
        <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2 transition-colors"
        >
            {children}
        </a>
    ),

    // Blockquotes
    blockquote: ({ children }) => (
        <blockquote className="border-l-2 border-indigo-500/50 pl-3 my-2 text-zinc-400 italic">
            {children}
        </blockquote>
    ),

    // Horizontal rules
    hr: () => <hr className="border-zinc-700/50 my-3" />,

    // Tables
    table: ({ children }) => (
        <div className="overflow-x-auto mb-2">
            <table className="w-full text-xs border-collapse">{children}</table>
        </div>
    ),
    thead: ({ children }) => (
        <thead className="border-b border-zinc-700">{children}</thead>
    ),
    th: ({ children }) => (
        <th className="text-left py-1.5 px-2 text-zinc-300 font-medium">{children}</th>
    ),
    td: ({ children }) => (
        <td className="py-1.5 px-2 text-zinc-400 border-b border-zinc-800/50">{children}</td>
    ),
};

export function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
    return (
        <div className={`markdown-body ${className}`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
                {content}
            </ReactMarkdown>
        </div>
    );
}
