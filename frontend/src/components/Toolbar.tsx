import type React from 'react';
import type { EditorView } from '@codemirror/view';
import { insertBlock, wrapSelection } from '../lib/latex';
import { Icon, IconButton, type IconName } from './ui';

export type ToolbarModal = 'math' | 'table' | 'figure' | 'cite';

export default function Toolbar({ getView, onModal, disabled }: { getView: () => EditorView | null; onModal: (m: ToolbarModal) => void; disabled?: boolean }) {
  const run = (fn: (v: EditorView) => void) => () => {
    const v = getView();
    if (v) fn(v);
  };
  const sep = <span className="mx-1.5 h-5 w-px bg-slate-300 dark:bg-slate-700" aria-hidden />;
  const group = (label: string, children: React.ReactNode) => (
    <div className="flex items-center gap-0.5" role="group" aria-label={label}>
      <span className="tf-eyebrow mr-1.5 hidden !text-[9px] xl:inline">{label}</span>
      {children}
    </div>
  );
  const B = (p: { title: string; icon?: IconName; label?: string; className?: string; onClick: () => void }) => (
    <IconButton disabled={disabled} title={p.title} className={p.className} onClick={p.onClick}>
      {p.icon && <Icon name={p.icon} />}
      {p.label && <span>{p.label}</span>}
    </IconButton>
  );
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1 border-b border-slate-200 bg-slate-50 px-3 py-1 dark:border-slate-800 dark:bg-slate-950" role="toolbar" aria-label="Formatting">
      {group('Text', <>
        <B title="Bold (Ctrl+B)" label="B" className="w-8 font-display !text-[15px] font-bold" onClick={run((v) => wrapSelection(v, '\\textbf{', '}', 'bold text'))} />
        <B title="Italic (Ctrl+I)" label="I" className="w-8 font-display !text-[15px] italic" onClick={run((v) => wrapSelection(v, '\\textit{', '}', 'italic text'))} />
        <B title="Underline" label="U" className="w-8 font-display !text-[15px] underline underline-offset-2" onClick={run((v) => wrapSelection(v, '\\underline{', '}', 'text'))} />
        <B title="Monospace" label="Tt" className="w-8 font-mono !text-[13px]" onClick={run((v) => wrapSelection(v, '\\texttt{', '}', 'code'))} />
      </>)}
      {sep}
      {group('Structure', <>
        <select
          disabled={disabled}
          aria-label="Insert heading"
          className="h-8 cursor-pointer border-0 border-b-2 border-slate-300 bg-transparent px-1.5 text-[12.5px] font-semibold outline-none hover:border-unam-yellow focus:border-unam-red disabled:opacity-35 dark:border-slate-700"
          value=""
          onChange={(e) => {
            const cmd = e.target.value;
            e.target.value = '';
            const v = getView();
            if (v && cmd) wrapSelection(v, `\\${cmd}{`, '}', 'Heading');
          }}
        >
          <option value="">Heading</option>
          <option value="chapter">Chapter</option>
          <option value="section">Section</option>
          <option value="subsection">Subsection</option>
          <option value="subsubsection">Subsubsection</option>
          <option value="paragraph">Paragraph</option>
        </select>
        <B title="Bulleted list" icon="list" onClick={run((v) => insertBlock(v, '\\begin{itemize}\n  \\item §\n\\end{itemize}\n'))} />
        <B title="Numbered list" icon="listOrdered" onClick={run((v) => insertBlock(v, '\\begin{enumerate}\n  \\item §\n\\end{enumerate}\n'))} />
      </>)}
      {sep}
      {group('Insert', <>
        <B title="Insert equation" icon="sigma" label="Math" onClick={() => onModal('math')} />
        <B title="Insert table" icon="table" label="Table" onClick={() => onModal('table')} />
        <B title="Upload and insert a figure" icon="image" label="Figure" onClick={() => onModal('figure')} />
      </>)}
      {sep}
      {group('Reference', <>
        <B title="Insert a citation" icon="quote" label="Cite" onClick={() => onModal('cite')} />
        <B title="Insert a cross-reference" icon="hash" label="Ref" onClick={run((v) => wrapSelection(v, '\\ref{', '}'))} />
        <B title="Footnote" icon="footnote" label="Note" onClick={run((v) => wrapSelection(v, '\\footnote{', '}', 'Footnote text'))} />
        <B title="Link" icon="link" onClick={run((v) => wrapSelection(v, '\\href{https://}{', '}', 'link text'))} />
        <B title="Comment / uncomment lines" icon="comment" onClick={run(toggleComment)} />
      </>)}
    </div>
  );
}

function toggleComment(v: EditorView) {
  const { from, to } = v.state.selection.main;
  const first = v.state.doc.lineAt(from).number;
  const last = v.state.doc.lineAt(to).number;
  const lines = [];
  for (let n = first; n <= last; n++) lines.push(v.state.doc.line(n));
  const allCommented = lines.every((l) => /^\s*%/.test(l.text) || !l.text.trim());
  v.dispatch({
    changes: lines.map((l) => {
      if (allCommented) {
        const m = l.text.match(/^(\s*)% ?/);
        return m ? { from: l.from + m[1].length, to: l.from + m[0].length, insert: '' } : { from: l.from, insert: '' };
      }
      return { from: l.from, insert: '% ' };
    }),
  });
  v.focus();
}
