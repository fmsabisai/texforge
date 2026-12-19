import type { EditorView } from '@codemirror/view';
import { insertBlock, wrapSelection } from '../lib/latex';
import { IconButton } from './ui';

export type ToolbarModal = 'math' | 'table' | 'figure' | 'cite';

export default function Toolbar({ getView, onModal, disabled }: { getView: () => EditorView | null; onModal: (m: ToolbarModal) => void; disabled?: boolean }) {
  const run = (fn: (v: EditorView) => void) => () => {
    const v = getView();
    if (v) fn(v);
  };
  const sep = <span className="mx-1 h-5 w-px bg-slate-300 dark:bg-slate-700" />;
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-0.5 gap-y-1 border-b border-slate-200 bg-slate-50 px-2 py-1 dark:border-slate-800 dark:bg-slate-950" role="toolbar" aria-label="Formatting">
      <IconButton disabled={disabled} title="Bold (Ctrl+B)" className="font-bold" onClick={run((v) => wrapSelection(v, '\\textbf{', '}', 'bold text'))}>B</IconButton>
      <IconButton disabled={disabled} title="Italic (Ctrl+I)" className="italic" onClick={run((v) => wrapSelection(v, '\\textit{', '}', 'italic text'))}>I</IconButton>
      <IconButton disabled={disabled} title="Underline" className="underline" onClick={run((v) => wrapSelection(v, '\\underline{', '}', 'text'))}>U</IconButton>
      <IconButton disabled={disabled} title="Monospace" className="font-mono" onClick={run((v) => wrapSelection(v, '\\texttt{', '}', 'code'))}>T</IconButton>
      {sep}
      <select
        disabled={disabled}
        aria-label="Insert heading"
        className="h-8 rounded-md border border-slate-300 bg-white px-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
        value=""
        onChange={(e) => {
          const cmd = e.target.value;
          e.target.value = '';
          const v = getView();
          if (v && cmd) wrapSelection(v, `\\${cmd}{`, '}', 'Heading');
        }}
      >
        <option value="">Heading…</option>
        <option value="chapter">Chapter</option>
        <option value="section">Section</option>
        <option value="subsection">Subsection</option>
        <option value="subsubsection">Subsubsection</option>
        <option value="paragraph">Paragraph</option>
      </select>
      {sep}
      <IconButton disabled={disabled} title="Bulleted list" onClick={run((v) => insertBlock(v, '\\begin{itemize}\n  \\item §\n\\end{itemize}\n'))}>• List</IconButton>
      <IconButton disabled={disabled} title="Numbered list" onClick={run((v) => insertBlock(v, '\\begin{enumerate}\n  \\item §\n\\end{enumerate}\n'))}>1. List</IconButton>
      {sep}
      <IconButton disabled={disabled} title="Insert equation" onClick={() => onModal('math')}>∑ Math</IconButton>
      <IconButton disabled={disabled} title="Insert table" onClick={() => onModal('table')}>▦ Table</IconButton>
      <IconButton disabled={disabled} title="Upload and insert a figure" onClick={() => onModal('figure')}>🖼 Figure</IconButton>
      <IconButton disabled={disabled} title="Insert a citation" onClick={() => onModal('cite')}>❝ Cite</IconButton>
      <IconButton disabled={disabled} title="Insert a cross-reference" onClick={run((v) => wrapSelection(v, '\\ref{', '}'))}>⌗ Ref</IconButton>
      <IconButton disabled={disabled} title="Footnote" onClick={run((v) => wrapSelection(v, '\\footnote{', '}', 'Footnote text'))}>¹ Note</IconButton>
      <IconButton disabled={disabled} title="Link" onClick={run((v) => wrapSelection(v, '\\href{https://}{', '}', 'link text'))}>🔗</IconButton>
      <IconButton disabled={disabled} title="Comment / uncomment lines" onClick={run(toggleComment)}>%</IconButton>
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
