import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightSpecialChars,
  Decoration,
  type DecorationSet,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, foldGutter, foldKeymap, indentOnInput } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete';
import { highlightSelectionMatches, searchKeymap, search } from '@codemirror/search';
import { lintGutter, setDiagnostics, type Diagnostic as CMDiagnostic } from '@codemirror/lint';
import { latexCompletions, latexExtensions, wrapSelection, type ProjectIndex } from '../lib/latex';
import type { Diagnostic } from '../lib/types';

export interface EditorApi {
  view: () => EditorView | null;
  open: (fileId: string, content: string, opts?: { readOnly?: boolean; plain?: boolean }) => void;
  replaceContent: (fileId: string, content: string) => void;
  getContent: (fileId: string) => string | undefined;
  forget: (fileId: string) => void;
  revealLine: (line: number) => void;
  cursorLine: () => number;
}

interface Props {
  index: ProjectIndex;
  fontSize: number;
  diagnostics: Diagnostic[];
  onChange: (fileId: string, content: string) => void;
  onCompile: () => void;
  onSave: () => void;
  onSyncToPdf?: () => void;
}

const flashEffect = StateEffect.define<number>();
const flashField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(flashEffect)) {
        const line = tr.state.doc.line(Math.min(Math.max(1, e.value), tr.state.doc.lines));
        deco = Decoration.set([Decoration.line({ class: 'cm-sync-flash' }).range(line.from)]);
      }
    }
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const CodeEditor = forwardRef<EditorApi, Props>(function CodeEditor(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const states = useRef(new Map<string, EditorState>());
  const current = useRef<string | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const readOnlyComp = useRef(new Compartment());
  const langComp = useRef(new Compartment());

  const baseExtensions = (readOnly: boolean, plain: boolean): Extension[] => [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    search({ top: true }),
    lintGutter(),
    flashField,
    EditorView.lineWrapping,
    langComp.current.of(plain ? [] : latexExtensions()),
    autocompletion({ override: [latexCompletions({ texts: () => propsRef.current.index.texts() })], activateOnTyping: true, maxRenderedOptions: 80 }),
    readOnlyComp.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
    keymap.of([
      { key: 'Mod-s', preventDefault: true, run: () => (propsRef.current.onSave(), true) },
      { key: 'Mod-Enter', preventDefault: true, run: () => (propsRef.current.onCompile(), true) },
      { key: 'Mod-b', preventDefault: true, run: (v) => wrapSelection(v, '\\textbf{', '}') },
      { key: 'Mod-i', preventDefault: true, run: (v) => wrapSelection(v, '\\textit{', '}') },
      { key: 'Mod-Alt-j', preventDefault: true, run: () => (propsRef.current.onSyncToPdf?.(), true) },
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...foldKeymap,
      ...completionKeymap,
      indentWithTab,
    ]),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && current.current) propsRef.current.onChange(current.current, u.state.doc.toString());
    }),
  ];

  useEffect(() => {
    view.current = new EditorView({ parent: host.current!, state: EditorState.create({ doc: '', extensions: baseExtensions(true, true) }) });
    return () => view.current?.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Map compile diagnostics for the open file onto the gutter.
  const applyDiagnostics = () => {
    const v = view.current;
    if (!v) return;
    const doc = v.state.doc;
    const diags: CMDiagnostic[] = propsRef.current.diagnostics
      .filter((d) => d.line && d.line <= doc.lines)
      .map((d) => {
        const line = doc.line(d.line!);
        return {
          from: line.from,
          to: line.to,
          severity: d.kind === 'error' ? 'error' : d.kind === 'badbox' ? 'info' : 'warning',
          message: d.message,
          source: d.source || 'LaTeX',
        };
      });
    v.dispatch(setDiagnostics(v.state, diags));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(applyDiagnostics, [props.diagnostics]);

  useImperativeHandle(ref, () => ({
    view: () => view.current,
    open(fileId, content, opts = {}) {
      const v = view.current!;
      if (current.current) states.current.set(current.current, v.state);
      current.current = fileId;
      const st = states.current.get(fileId) || EditorState.create({ doc: content, extensions: baseExtensions(!!opts.readOnly, !!opts.plain) });
      v.setState(st);
      if (st.facet(EditorState.readOnly) !== !!opts.readOnly) {
        v.dispatch({ effects: readOnlyComp.current.reconfigure([EditorState.readOnly.of(!!opts.readOnly), EditorView.editable.of(!opts.readOnly)]) });
      }
      queueMicrotask(applyDiagnostics);
    },
    replaceContent(fileId, content) {
      const v = view.current!;
      if (current.current === fileId) {
        if (v.state.doc.toString() !== content) {
          const sel = v.state.selection.main.head;
          v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: content }, selection: { anchor: Math.min(sel, content.length) } });
        }
      } else {
        const st = states.current.get(fileId);
        if (st && st.doc.toString() !== content) states.current.set(fileId, st.update({ changes: { from: 0, to: st.doc.length, insert: content } }).state);
      }
    },
    getContent(fileId) {
      if (current.current === fileId) return view.current?.state.doc.toString();
      return states.current.get(fileId)?.doc.toString();
    },
    forget(fileId) {
      states.current.delete(fileId);
    },
    revealLine(line) {
      const v = view.current!;
      const l = v.state.doc.line(Math.min(Math.max(1, line), v.state.doc.lines));
      v.dispatch({ selection: { anchor: l.from }, effects: [EditorView.scrollIntoView(l.from, { y: 'center' }), flashEffect.of(l.number)] });
      v.focus();
    },
    cursorLine() {
      const v = view.current!;
      return v.state.doc.lineAt(v.state.selection.main.head).number;
    },
  }));

  return <div ref={host} className="h-full overflow-hidden" style={{ ['--editor-font-size' as string]: `${props.fontSize}px` }} />;
});

export default CodeEditor;
