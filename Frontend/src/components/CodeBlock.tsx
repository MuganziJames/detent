import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { CodeTab } from '../data/docs';

interface CodeBlockProps {
  tabs: CodeTab[];
  className?: string;
}

export function CodeBlock({ tabs, className = 'my-gutter-md' }: CodeBlockProps) {
  const [active, setActive] = useState(0);
  const [copied, setCopied] = useState(false);
  const current = tabs[active] ?? tabs[0];

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(current.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={`rounded-md border border-outline-variant bg-inverse-surface overflow-hidden ${className}`}>
      <div className="flex items-center justify-between gap-gutter-sm px-gutter-md border-b border-white/10">
        <div role="tablist" aria-label="Code examples" className="flex items-center gap-gutter-md overflow-x-auto">
          {tabs.map((tab, index) => {
            const isActive = index === active;
            return (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActive(index)}
                className={`py-gutter-sm font-mono text-mono-sm whitespace-nowrap border-b-2 transition-colors duration-state-change cursor-pointer ${
                  isActive
                    ? 'border-white text-white'
                    : 'border-transparent text-white/55 hover:text-white/85'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code"
          className="inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded text-white/70 hover:text-white hover:bg-white/10 font-label text-label-sm transition-colors duration-state-change cursor-pointer shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-gutter-md font-mono text-mono-sm text-white/90 overflow-x-auto leading-relaxed">
        <code>{current.code}</code>
      </pre>
    </div>
  );
}
