// CodeMirror 6 support for LaTeX: highlighting, folding, autocomplete, keys.
import { StreamLanguage, foldService, syntaxHighlighting, HighlightStyle, indentUnit } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { tags as t } from '@lezer/highlight';
import type { CompletionContext, CompletionResult, Completion } from '@codemirror/autocomplete';
import { EditorSelection, type Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

export const latexLanguage = StreamLanguage.define(stex);

export const latexHighlight = HighlightStyle.define([
  { tag: t.keyword, color: 'var(--cm-keyword)' },
  { tag: t.tagName, color: 'var(--cm-tag)' },
  { tag: t.atom, color: 'var(--cm-atom)' },
  { tag: t.bracket, color: 'var(--cm-bracket)' },
  { tag: t.comment, color: 'var(--cm-comment)', fontStyle: 'italic' },
  { tag: t.string, color: 'var(--cm-string)' },
  { tag: t.number, color: 'var(--cm-number)' },
  { tag: t.variableName, color: 'var(--cm-variable)' },
  { tag: t.typeName, color: 'var(--cm-tag)' },
  { tag: t.meta, color: 'var(--cm-meta)' },
  { tag: t.invalid, color: '#ef4444' },
]);

const SECTION_LEVELS: Record<string, number> = {
  part: 0, chapter: 1, section: 2, subsection: 3, subsubsection: 4, paragraph: 5, subparagraph: 6,
};

// Fold \begin{x}...\end{x} blocks and sectioning commands.
export const latexFolding = foldService.of((state, lineStart, lineEnd) => {
  const text = state.sliceDoc(lineStart, lineEnd);
  const begin = text.match(/\\begin\{([^}]+)\}/);
  if (begin) {
    const env = begin[1];
    let depth = 0;
    for (let ln = state.doc.lineAt(lineStart).number; ln <= state.doc.lines; ln++) {
      const line = state.doc.line(ln);
      const re = new RegExp(`\\\\(begin|end)\\{${env.replace(/[*]/g, '\\*')}\\}`, 'g');
      let m: RegExpExecArray | null;
      while ((m = re.exec(line.text))) {
        depth += m[1] === 'begin' ? 1 : -1;
        if (depth === 0) {
          if (line.from <= lineEnd) return null;
          return { from: lineEnd, to: line.from - 1 >= lineEnd ? line.from - 1 : lineEnd };
        }
      }
    }
    return null;
  }
  const sec = text.match(/^\s*\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?[[{]/);
  if (sec) {
    const level = SECTION_LEVELS[sec[1]];
    const startNo = state.doc.lineAt(lineStart).number;
    let endPos = state.doc.length;
    for (let ln = startNo + 1; ln <= state.doc.lines; ln++) {
      const line = state.doc.line(ln);
      const m = line.text.match(/^\s*\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?[[{]/);
      if ((m && SECTION_LEVELS[m[1]] <= level) || /\\end\{document\}/.test(line.text)) {
        endPos = line.from - 1;
        break;
      }
    }
    return endPos > lineEnd ? { from: lineEnd, to: endPos } : null;
  }
  return null;
});

// ---------- autocomplete ----------

const CMDS: [string, string][] = [
  ['section{}', 'Section'], ['subsection{}', 'Subsection'], ['subsubsection{}', 'Subsubsection'], ['chapter{}', 'Chapter'],
  ['paragraph{}', 'Paragraph'], ['textbf{}', 'Bold'], ['textit{}', 'Italic'], ['emph{}', 'Emphasis'], ['underline{}', 'Underline'],
  ['texttt{}', 'Monospace'], ['textsc{}', 'Small caps'], ['label{}', 'Label'], ['ref{}', 'Reference'], ['eqref{}', 'Equation ref'],
  ['pageref{}', 'Page ref'], ['autoref{}', 'Auto ref'], ['cref{}', 'Clever ref'], ['cite{}', 'Citation'], ['citep{}', 'Cite (paren)'],
  ['citet{}', 'Cite (text)'], ['parencite{}', 'biblatex paren'], ['textcite{}', 'biblatex text'], ['footnote{}', 'Footnote'],
  ['includegraphics[width=\\linewidth]{}', 'Image'], ['caption{}', 'Caption'], ['centering', 'Centre'], ['item ', 'List item'],
  ['usepackage{}', 'Load package'], ['documentclass{}', 'Document class'], ['input{}', 'Input file'], ['include{}', 'Include file'],
  ['title{}', 'Title'], ['author{}', 'Author'], ['date{}', 'Date'], ['maketitle', 'Make title'], ['tableofcontents', 'TOC'],
  ['newpage', 'New page'], ['clearpage', 'Clear page'], ['hline', 'Table rule'], ['toprule', 'booktabs'], ['midrule', 'booktabs'],
  ['bottomrule', 'booktabs'], ['frac{}{}', 'Fraction'], ['sqrt{}', 'Root'], ['sum_{}^{}', 'Sum'], ['prod_{}^{}', 'Product'],
  ['int_{}^{}', 'Integral'], ['lim_{}', 'Limit'], ['infty', '∞'], ['partial', '∂'], ['nabla', '∇'], ['cdot', '·'], ['times', '×'],
  ['leq', '≤'], ['geq', '≥'], ['neq', '≠'], ['approx', '≈'], ['equiv', '≡'], ['in', '∈'], ['subset', '⊂'], ['cup', '∪'], ['cap', '∩'],
  ['forall', '∀'], ['exists', '∃'], ['rightarrow', '→'], ['Rightarrow', '⇒'], ['leftrightarrow', '↔'], ['mathbb{}', 'Blackboard'],
  ['mathcal{}', 'Calligraphic'], ['mathrm{}', 'Roman'], ['mathbf{}', 'Bold math'], ['vec{}', 'Vector'], ['hat{}', 'Hat'],
  ['bar{}', 'Bar'], ['dots', '…'], ['ldots', '…'], ['cdots', '⋯'], ['left(', 'Left delimiter'], ['right)', 'Right delimiter'],
  ['quad', 'Space'], ['qquad', 'Wide space'], ['text{}', 'Text in math'], ['url{}', 'URL'], ['href{}{}', 'Link'],
  ['newcommand{}{}', 'New command'], ['renewcommand{}{}', 'Renew command'], ['bibliography{}', 'BibTeX file'],
  ['bibliographystyle{}', 'BibTeX style'], ['addbibresource{}', 'biblatex file'], ['printbibliography', 'biblatex print'],
  ['vspace{}', 'Vertical space'], ['hspace{}', 'Horizontal space'], ['noindent', 'No indent'], ['today', 'Today'],
  ['LaTeX', 'LaTeX logo'], ['TeX', 'TeX logo'], ['tikz', 'TikZ inline'], ['draw', 'TikZ draw'], ['node', 'TikZ node'],
  ['addplot', 'PGFPlots plot'], ['frametitle{}', 'Beamer title'], ['pause', 'Beamer pause'],
];

const GREEK = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho', 'sigma', 'varsigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega'];

const ENVS = [
  'document', 'itemize', 'enumerate', 'description', 'figure', 'figure*', 'table', 'table*', 'tabular', 'tabularx', 'equation', 'equation*',
  'align', 'align*', 'gather', 'multline', 'split', 'cases', 'matrix', 'pmatrix', 'bmatrix', 'array', 'center', 'flushleft', 'flushright',
  'quote', 'quotation', 'verbatim', 'abstract', 'minipage', 'tikzpicture', 'axis', 'frame', 'block', 'columns', 'column', 'lstlisting',
  'minted', 'theorem', 'lemma', 'proof', 'definition', 'thebibliography', 'subfigure', 'titlepage', 'appendix',
];

const BIB_ENTRY = /@\w+\s*\{\s*([^,\s]+)\s*,/g;
const LABEL = /\\label\{([^}]+)\}/g;

export interface ProjectIndex {
  /** Get all project text files: path -> content. */
  texts: () => Record<string, string>;
}

function envSnippet(env: string) {
  if (env === 'itemize' || env === 'enumerate') return `${env}}\n  \\item \n\\end{${env}}`;
  if (env === 'tabular') return `${env}}{lll}\n  \n\\end{${env}}`;
  if (env === 'figure') return `${env}}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{}\n  \\caption{}\n  \\label{fig:}\n\\end{${env}}`;
  return `${env}}\n  \n\\end{${env}}`;
}

export function latexCompletions(index: ProjectIndex) {
  return (ctx: CompletionContext): CompletionResult | null => {
    // \begin{ / \end{
    const env = ctx.matchBefore(/\\(begin|end)\{[\w*]*/);
    if (env) {
      const isBegin = env.text.startsWith('\\begin');
      const from = env.from + env.text.indexOf('{') + 1;
      return {
        from,
        options: ENVS.map((e) => ({
          label: e,
          type: 'type',
          apply: isBegin
            ? (view: EditorView, _c: Completion, f: number, to: number) => {
                const after = view.state.sliceDoc(to, to + 1) === '}' ? 1 : 0;
                const snippet = envSnippet(e);
                const indent = view.state.doc.lineAt(f).text.match(/^\s*/)?.[0] || '';
                const text = snippet.replace(/\n/g, '\n' + indent);
                const cursor = f + text.indexOf('\n  ') + 3 + indent.length;
                view.dispatch({ changes: { from: f, to: to + after, insert: text }, selection: EditorSelection.cursor(cursor) });
              }
            : e + '}',
        })),
        validFor: /^[\w*]*$/,
      };
    }
    // \cite{key, key
    const cite = ctx.matchBefore(/\\(?:no)?(?:cite|citep|citet|parencite|textcite|autocite|footcite|citeauthor|citeyear)\*?(?:\[[^\]]*\])*\{[^}]*/);
    if (cite) {
      const keys = new Set<string>();
      for (const [p, txt] of Object.entries(index.texts())) {
        if (!p.endsWith('.bib')) continue;
        for (const m of txt.matchAll(BIB_ENTRY)) keys.add(m[1]);
      }
      const lastSep = Math.max(cite.text.lastIndexOf('{'), cite.text.lastIndexOf(','));
      return { from: cite.from + lastSep + 1, options: [...keys].map((k) => ({ label: k, type: 'text', detail: 'bib' })), validFor: /^[^,}\s]*$/ };
    }
    // \ref{label
    const ref = ctx.matchBefore(/\\(?:ref|eqref|pageref|autoref|cref|Cref|nameref|vref)\{[^}]*/);
    if (ref) {
      const labels = new Set<string>();
      for (const [p, txt] of Object.entries(index.texts())) {
        if (!p.endsWith('.tex')) continue;
        for (const m of txt.matchAll(LABEL)) labels.add(m[1]);
      }
      return { from: ref.from + ref.text.indexOf('{') + 1, options: [...labels].map((l) => ({ label: l, type: 'variable' })), validFor: /^[^}]*$/ };
    }
    // \input{ / \includegraphics{ -> project files
    const inc = ctx.matchBefore(/\\(?:input|include|includegraphics|addbibresource|bibliography|lstinputlisting|inputminted\{\w+\})(?:\[[^\]]*\])?\{[^}]*/);
    if (inc) {
      const files = Object.keys(index.texts());
      return { from: inc.from + inc.text.lastIndexOf('{') + 1, options: files.map((f) => ({ label: f, type: 'text' })), validFor: /^[^}]*$/ };
    }
    // \command
    const cmd = ctx.matchBefore(/\\[a-zA-Z]*/);
    if (!cmd || (cmd.from === cmd.to && !ctx.explicit)) return null;
    const options: Completion[] = [
      ...CMDS.map(([c, d]) => ({
        label: '\\' + c.replace(/\{\}|\[.*?\]|_\{\}\^\{\}|_\{\}/g, '').replace(/[ (]$/, ''),
        detail: d,
        type: 'keyword',
        apply: (view: EditorView, _c: Completion, from: number, to: number) => {
          const ins = '\\' + c;
          const brace = ins.indexOf('{}');
          view.dispatch({
            changes: { from, to, insert: ins },
            selection: EditorSelection.cursor(from + (brace >= 0 ? brace + 1 : ins.length)),
          });
        },
      })),
      ...GREEK.map((g) => ({ label: '\\' + g, detail: 'Greek', type: 'constant' })),
      { label: '\\begin', detail: 'Environment', type: 'keyword', apply: '\\begin{' },
    ];
    return { from: cmd.from, options, validFor: /^\\[a-zA-Z]*$/ };
  };
}

// ---------- formatting helpers ----------

export function wrapSelection(view: EditorView, before: string, after: string, placeholder = '') {
  const changes = view.state.changeByRange((range) => {
    const text = view.state.sliceDoc(range.from, range.to) || placeholder;
    const insert = before + text + after;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.range(range.from + before.length, range.from + before.length + text.length),
    };
  });
  view.dispatch(view.state.update(changes, { scrollIntoView: true, userEvent: 'input' }));
  view.focus();
  return true;
}

export function insertText(view: EditorView, text: string, cursorOffset?: number) {
  const { from, to } = view.state.selection.main;
  view.dispatch({
    changes: { from, to, insert: text },
    selection: EditorSelection.cursor(from + (cursorOffset ?? text.length)),
    scrollIntoView: true,
    userEvent: 'input',
  });
  view.focus();
}

export function insertBlock(view: EditorView, text: string, cursorMarker = '§') {
  const { from, to } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  const needNl = from > line.from && line.text.trim() !== '' ? '\n' : '';
  const raw = needNl + text;
  const idx = raw.indexOf(cursorMarker);
  const insert = raw.replace(cursorMarker, '');
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.cursor(from + (idx >= 0 ? idx : insert.length)),
    scrollIntoView: true,
    userEvent: 'input',
  });
  view.focus();
}

export const latexExtensions = (): Extension[] => [latexLanguage, syntaxHighlighting(latexHighlight), latexFolding, indentUnit.of('  ')];
