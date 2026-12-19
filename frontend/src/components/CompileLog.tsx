import { useState } from 'react';
import type { CompileResult, Diagnostic } from '../lib/types';
import { cx, IconButton } from './ui';

type Tab = 'errors' | 'warnings' | 'raw';

// Plain-language hints for the errors beginners hit most often.
const HINTS: [RegExp, string][] = [
  [/Undefined control sequence/, 'A command on this line is misspelled, or comes from a package you have not loaded with \\usepackage.'],
  [/Missing \$ inserted/, 'A math-only symbol (like _ or ^) is outside math mode. Wrap it in $...$, or escape it as \\_.'],
  [/File `(.+)' not found/, 'LaTeX cannot find that file. Check the name and folder. Upload images in the file tree.'],
  [/Environment (\w+) undefined/, 'This environment does not exist. Check the spelling or load the package that defines it.'],
  [/\\begin\{(.+)\} .*ended by \\end/, 'An environment was closed with the wrong \\end{...}. Check that each \\begin has a matching \\end.'],
  [/Missing \} inserted|Extra \}/, 'The braces { } do not balance. Look for one missing or extra brace near this line.'],
  [/Misplaced alignment tab character &/, 'The & character works only inside tables and align environments. Write \\& for a literal ampersand.'],
  [/Citation .* undefined/, 'The citation key is not in your .bib file, or the bibliography has not run yet. Compile again.'],
  [/Reference .* undefined/, 'No \\label matches this \\ref. Check the label name. A second compile can also fix it.'],
  [/Emergency stop|Fatal error/, 'LaTeX stopped early. Fix the first error in the list. The ones after it are often side effects.'],
];

const hintFor = (msg: string) => HINTS.find(([re]) => re.test(msg))?.[1];

export default function CompileLog({
  result,
  onJump,
  onClose,
}: {
  result: CompileResult | null;
  onJump: (file: string | null, line: number | null) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('errors');
  const errors = result?.errors || [];
  const warnings = result?.warnings || [];
  const raw = [result?.log, result?.blg && `\n===== Bibliography log =====\n${result.blg}`, result?.latexmkOutput && `\n===== latexmk output =====\n${result.latexmkOutput}`]
    .filter(Boolean)
    .join('\n');

  const list = (items: Diagnostic[], empty: string) =>
    items.length === 0 ? (
      <p className="p-4 text-sm text-slate-500">{empty}</p>
    ) : (
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((d, i) => {
          const hint = d.kind === 'error' ? hintFor(d.message) : undefined;
          return (
            <li key={i}>
              <button className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60" onClick={() => onJump(d.file, d.line)}>
                <div className="flex items-start gap-2 text-sm">
                  <span className={cx('mt-0.5 rounded px-1.5 text-[11px] font-semibold uppercase', d.kind === 'error' ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : d.kind === 'badbox' ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300')}>
                    {d.kind === 'badbox' ? 'box' : d.kind}
                  </span>
                  <span className="flex-1 break-words">{d.message}</span>
                  {d.file && (
                    <span className="shrink-0 font-mono text-xs text-brand-700 underline dark:text-brand-500">
                      {d.file}{d.line ? `:${d.line}` : ''}
                    </span>
                  )}
                </div>
                {hint && <p className="ml-14 mt-1 text-xs text-slate-600 dark:text-slate-400">💡 {hint}</p>}
                {d.context && d.kind === 'error' && <pre className="ml-14 mt-1 overflow-x-auto rounded bg-slate-100 p-1.5 text-xs dark:bg-slate-900">{d.context.trim()}</pre>}
              </button>
            </li>
          );
        })}
      </ul>
    );

  const tabBtn = (id: Tab, label: string, n?: number) => (
    <button
      onClick={() => setTab(id)}
      className={cx('h-full border-b-2 px-3 text-sm', tab === id ? 'border-brand-600 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200')}
    >
      {label}
      {n !== undefined && <span className={cx('ml-1.5 rounded-full px-1.5 text-xs', n ? (id === 'errors' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white') : 'bg-slate-200 dark:bg-slate-800')}>{n}</span>}
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      <div className="flex h-9 shrink-0 items-center border-b border-slate-200 px-1 dark:border-slate-800">
        {tabBtn('errors', 'Errors', errors.length)}
        {tabBtn('warnings', 'Warnings', warnings.length)}
        {tabBtn('raw', 'Raw log')}
        <span className="ml-auto mr-2 text-xs text-slate-500">
          {result?.durationMs ? `${(result.durationMs / 1000).toFixed(1)} s · ${result.engine}` : ''}
        </span>
        <IconButton title="Hide log" onClick={onClose}>✕</IconButton>
      </div>
      <div className="flex-1 overflow-auto">
        {!result && <p className="p-4 text-sm text-slate-500">Compile to see messages here.</p>}
        {result && result.error && <p className="m-3 rounded bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{result.error}</p>}
        {result && tab === 'errors' && list(errors, result.ok ? '🎉 No errors. Your document compiled.' : 'No errors could be parsed. See the raw log.')}
        {result && tab === 'warnings' && list(warnings, 'No warnings.')}
        {result && tab === 'raw' && <pre className="whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed">{raw || '(empty)'}</pre>}
      </div>
    </div>
  );
}
