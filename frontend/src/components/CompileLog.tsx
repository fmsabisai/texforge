import { useState } from 'react';
import type { CompileResult, Diagnostic } from '../lib/types';
import { cx, Icon, IconButton } from './ui';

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
      <p className="flex items-center gap-2 p-4 text-sm text-slate-600 dark:text-slate-400">{empty}</p>
    ) : (
      <ol className="divide-y divide-slate-200 dark:divide-slate-800">
        {items.map((d, i) => {
          const hint = d.kind === 'error' ? hintFor(d.message) : undefined;
          return (
            <li key={i}>
              <button className="group w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900" onClick={() => onJump(d.file, d.line)}>
                <div className="flex items-start gap-3 text-[13px]">
                  <span
                    className={cx(
                      'mt-px flex h-5 min-w-9 shrink-0 items-center justify-center px-1 font-display text-[10.5px] font-bold tabular-nums',
                      d.kind === 'error' ? 'bg-unam-red text-white' : d.kind === 'badbox' ? 'border border-slate-300 text-slate-500' : 'bg-unam-yellow text-ink',
                    )}
                    title={d.kind}
                  >
                    {(d.kind === 'error' ? 'E' : d.kind === 'badbox' ? 'B' : 'W') + (i + 1)}
                  </span>
                  <span className="flex-1 break-words leading-snug">{d.message}</span>
                  {d.file && (
                    <span className="shrink-0 font-mono text-[11.5px] text-slate-500 underline decoration-slate-300 underline-offset-2 group-hover:text-ink group-hover:decoration-unam-yellow group-hover:decoration-2 dark:group-hover:text-white">
                      {d.file}{d.line ? `:${d.line}` : ''}
                    </span>
                  )}
                </div>
                {hint && (
                  <p className="ml-12 mt-1.5 border-l-2 border-unam-yellow pl-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    <span className="tf-eyebrow mr-1.5 !text-[9px] !text-ink dark:!text-white">Hint</span>{hint}
                  </p>
                )}
                {d.context && d.kind === 'error' && <pre className="ml-12 mt-1.5 overflow-x-auto bg-slate-100 px-2 py-1.5 text-xs dark:bg-slate-900">{d.context.trim()}</pre>}
              </button>
            </li>
          );
        })}
      </ol>
    );

  const tabBtn = (id: Tab, label: string, n?: number) => (
    <button
      onClick={() => setTab(id)}
      className={cx('tf-eyebrow flex h-full items-center gap-1.5 border-b-2 px-3', tab === id ? 'border-unam-red !text-ink dark:!text-white' : 'border-transparent hover:!text-ink dark:hover:!text-white')}
    >
      {label}
      {n !== undefined && <span className={cx('px-1.5 py-px font-display text-[10px] tabular-nums tracking-normal', n ? (id === 'errors' ? 'bg-unam-red text-white' : 'bg-unam-yellow text-ink') : 'bg-slate-200 text-slate-500 dark:bg-slate-800')}>{n}</span>}
    </button>
  );

  return (
    <div className="flex h-full flex-col border-t-2 border-ink bg-white dark:border-slate-300 dark:bg-slate-950">
      <div className="flex h-9 shrink-0 items-center border-b border-slate-200 pl-1 pr-1 dark:border-slate-800">
        {tabBtn('errors', 'Errors', errors.length)}
        {tabBtn('warnings', 'Warnings', warnings.length)}
        {tabBtn('raw', 'Raw log')}
        <span className="ml-auto mr-2 text-[11.5px] tabular-nums text-slate-500">
          {result?.durationMs ? `${(result.durationMs / 1000).toFixed(1)} s · ${result.engine}` : ''}
        </span>
        <IconButton title="Hide log" onClick={onClose}><Icon name="close" /></IconButton>
      </div>
      <div className="flex-1 overflow-auto">
        {!result && <p className="p-4 text-sm text-slate-500">Compile to see messages here.</p>}
        {result && result.error && <p className="m-3 border-l-4 border-unam-red bg-slate-50 px-3 py-2.5 text-sm dark:bg-slate-900">{result.error}</p>}
        {result && tab === 'errors' && list(errors, result.ok ? 'No errors. Your document compiled.' : 'No errors could be parsed. See the raw log.')}
        {result && tab === 'warnings' && list(warnings, 'No warnings.')}
        {result && tab === 'raw' && <pre className="whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed">{raw || '(empty)'}</pre>}
      </div>
    </div>
  );
}
