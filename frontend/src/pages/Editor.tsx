import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from 'react-resizable-panels';
import { useSession } from '../lib/session';
import {
  cacheOutputPdf,
  createFile,
  deleteFile,
  loadBinary,
  loadCachedPdf,
  loadTextContent,
  readAllFiles,
  renameFile,
  renameProject,
  saveTextFile,
  updateProject,
  watchFiles,
  watchProject,
} from '../lib/projects';
import { compileProject } from '../lib/compile';
import { texEngine, type Status } from '../lib/texEngine';
import { COMPILER_URL } from '../lib/firebase';
import { parseSyncTex, pdfToSource, sourceToPdf, type SyncTex } from '../lib/synctex';
import { insertBlock, insertText } from '../lib/latex';
import { NEW_FILE_SNIPPETS } from '../lib/templates';
import { downloadBlob, safeFileName, zipFromFiles } from '../lib/zip';
import { isTextPath, type CompileResult, type Diagnostic, type Project, type ProjectFile } from '../lib/types';
import CodeEditor, { type EditorApi } from '../components/CodeEditor';
import PdfViewer, { type PdfApi } from '../components/PdfViewer';
import FileTree from '../components/FileTree';
import CompileLog from '../components/CompileLog';
import Toolbar, { type ToolbarModal } from '../components/Toolbar';
import ThemeToggle from '../components/ThemeToggle';
import { UserMenu } from './Dashboard';
import { CitationModal, FigureModal, MathModal, PromptModal, SettingsModal, ShareModal, TableModal } from '../components/modals';
import { AppTitle, Button, cx, IconButton, Modal, Spinner, toast, UnamLogo } from '../components/ui';

const SAVE_DELAY = 1200;
const AUTO_COMPILE_DELAY = 2500;
const IMAGE_RE = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;

/** Expand the compile-log pane to a readable height (it starts collapsed so the editor gets the space). */
function openLogPanel(p: ImperativePanelHandle | null) {
  if (!p) return;
  p.expand();
  if (p.getSize() < 25) p.resize(30);
}

export default function Editor() {
  const { projectId = '' } = useParams();
  const { user, prefs, setPrefs } = useSession();
  const nav = useNavigate();

  const [project, setProject] = useState<Project | null | undefined>(undefined);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [result, setResult] = useState<CompileResult | null>(null);
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [modal, setModal] = useState<ToolbarModal | 'settings' | 'share' | 'newfile' | 'rename' | 'delete' | null>(null);
  const [newFileFolder, setNewFileFolder] = useState('');
  const [target, setTarget] = useState<ProjectFile | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [engine, setEngine] = useState<Status>(texEngine.status);

  // Start downloading the in-browser TeX Live as soon as a project opens.
  useEffect(() => {
    const unsub = texEngine.subscribe(setEngine);
    if (!COMPILER_URL) texEngine.init().catch(() => {});
    return () => { unsub(); };
  }, []);

  const editor = useRef<EditorApi>(null);
  const pdfApi = useRef<PdfApi>(null);
  const logPanel = useRef<ImperativePanelHandle>(null);
  const buffers = useRef(new Map<string, string>()); // fileId -> current text
  const saved = useRef(new Map<string, string>()); // fileId -> last saved text
  const saveTimers = useRef(new Map<string, number>());
  const compileTimer = useRef<number>();
  const synctex = useRef<SyncTex | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  const compileAbort = useRef<AbortController | null>(null);

  const role = !project || !user ? 'viewer' : project.ownerId === user.uid ? 'owner' : project.collaboratorsMap?.[user.uid]?.role || 'viewer';
  const canEdit = role === 'owner' || role === 'editor';
  const activeFile = files.find((f) => f.id === activeId) || null;

  // ---------- subscriptions ----------
  useEffect(() => watchProject(projectId, setProject, (e) => setError(e.message)), [projectId]);
  useEffect(() => watchFiles(projectId, setFiles, (e) => setError(e.message)), [projectId]);

  // Cached PDF from the last compile, so the preview shows at once.
  const loadedCache = useRef(false);
  useEffect(() => {
    if (!project || loadedCache.current) return;
    loadedCache.current = true;
    loadCachedPdf(projectId).then((d) => d && setPdf((cur) => cur || d));
  }, [project]);

  // Open the main file on first load.
  useEffect(() => {
    if (activeId || !files.length || !project) return;
    const main = files.find((f) => f.path === project.mainFile) || files.find((f) => f.type === 'text') || files[0];
    openFile(main);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files.length, project?.mainFile]);

  // Remote changes (collaborators) flow into clean buffers.
  useEffect(() => {
    for (const f of files) {
      if (f.type !== 'text' || f.chunks || dirty.has(f.id) || !buffers.current.has(f.id)) continue;
      const remote = f.content ?? '';
      if (remote !== saved.current.get(f.id)) {
        saved.current.set(f.id, remote);
        buffers.current.set(f.id, remote);
        editor.current?.replaceContent(f.id, remote);
      }
    }
  }, [files, dirty]);

  // ---------- files ----------
  const openFile = useCallback(
    async (f: ProjectFile) => {
      setActiveId(f.id);
      if (f.type === 'binary' || !isTextPath(f.path)) {
        setImageUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return null;
        });
        if (IMAGE_RE.test(f.path)) {
          const bytes = await loadBinary(projectId, f);
          const mime = f.path.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : '';
          setImageUrl(URL.createObjectURL(new Blob([bytes], mime ? { type: mime } : {})));
        }
        return;
      }
      setImageUrl(null);
      let text = buffers.current.get(f.id);
      if (text === undefined) {
        text = await loadTextContent(projectId, f);
        buffers.current.set(f.id, text);
        saved.current.set(f.id, text);
      }
      editor.current?.open(f.id, text, { readOnly: !canEdit, plain: !/\.(tex|sty|cls|ltx|bib|dtx|bbx|cbx|def)$/i.test(f.path) });
    },
    [canEdit, projectId],
  );

  // Re-open with the right read-only state once the role is known.
  useEffect(() => {
    if (activeFile && activeFile.type === 'text') editor.current?.open(activeFile.id, buffers.current.get(activeFile.id) ?? '', { readOnly: !canEdit, plain: !/\.(tex|sty|cls|ltx|bib|dtx|bbx|cbx|def)$/i.test(activeFile.path) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canEdit]);

  const saveNow = useCallback(
    async (fileId: string) => {
      const f = filesRef.current.find((x) => x.id === fileId);
      const text = buffers.current.get(fileId);
      if (!f || text === undefined || !canEdit) return;
      clearTimeout(saveTimers.current.get(fileId));
      if (text === saved.current.get(fileId)) {
        setDirty((d) => (d.has(fileId) ? new Set([...d].filter((x) => x !== fileId)) : d));
        return;
      }
      setSaving(true);
      try {
        saved.current.set(fileId, text);
        await saveTextFile(projectId, f, text);
        if (buffers.current.get(fileId) === text) setDirty((d) => new Set([...d].filter((x) => x !== fileId)));
      } catch (e) {
        saved.current.delete(fileId);
        toast(`Could not save ${f.name}: ${(e as Error).message}`, 'error');
      } finally {
        setSaving(false);
      }
    },
    [projectId, canEdit],
  );

  const saveAll = useCallback(async () => {
    await Promise.all([...buffers.current.keys()].filter((id) => buffers.current.get(id) !== saved.current.get(id)).map(saveNow));
  }, [saveNow]);

  // ---------- compile ----------
  const compile = useCallback(async () => {
    if (!project) return;
    compileAbort.current?.abort();
    const ctrl = new AbortController();
    compileAbort.current = ctrl;
    setCompiling(true);
    saveAll();
    try {
      // Gather every file: live editor buffers for text, cached bytes for binaries.
      const all = await Promise.all(
        filesRef.current.map(async (f) => {
          if (f.type === 'binary') return { path: f.path, data: await loadBinary(projectId, f) };
          let text = buffers.current.get(f.id);
          if (text === undefined) {
            text = await loadTextContent(projectId, f);
            buffers.current.set(f.id, text);
            saved.current.set(f.id, text);
          }
          return { path: f.path, content: text };
        }),
      );
      if (ctrl.signal.aborted) return;
      const r = await compileProject({ files: all, mainFile: project.mainFile, engine: project.compilerEngine, haltOnError: !!project.haltOnError });
      if (ctrl.signal.aborted) return;
      setResult(r);
      if (r.pdf) {
        setPdf(r.pdf);
        cacheOutputPdf(projectId, r.pdf).catch(() => {});
      }
      synctex.current = r.synctex ? await parseSyncTex(r.synctex) : null;
      if (r.errors.length || !r.ok) {
        setLogOpen(true);
        openLogPanel(logPanel.current);
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setResult({ ok: false, error: (e as Error).message, pdf: null, synctex: null, errors: [], warnings: [], log: '' });
      setLogOpen(true);
      openLogPanel(logPanel.current);
    } finally {
      if (compileAbort.current === ctrl) setCompiling(false);
    }
  }, [project, projectId, saveAll]);

  const compileRef = useRef(compile);
  compileRef.current = compile;

  const onChange = useCallback(
    (fileId: string, text: string) => {
      buffers.current.set(fileId, text);
      setDirty((d) => (d.has(fileId) ? d : new Set(d).add(fileId)));
      clearTimeout(saveTimers.current.get(fileId));
      saveTimers.current.set(fileId, window.setTimeout(() => saveNow(fileId), SAVE_DELAY));
      if (prefs.autoCompile) {
        clearTimeout(compileTimer.current);
        compileTimer.current = window.setTimeout(() => compileRef.current(), AUTO_COMPILE_DELAY);
      }
    },
    [saveNow, prefs.autoCompile],
  );

  // Global shortcuts (when focus is outside the editor) + unsaved warning.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 's') { e.preventDefault(); saveAll().then(() => compileRef.current()); }
      if (e.key === 'Enter') { e.preventDefault(); compileRef.current(); }
    };
    const unload = (e: BeforeUnloadEvent) => {
      if ([...buffers.current].some(([id, t]) => t !== saved.current.get(id))) { saveAll(); e.preventDefault(); }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('beforeunload', unload);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('beforeunload', unload); };
  }, [saveAll]);

  // Flush on leave.
  useEffect(() => () => { saveAll(); }, [saveAll]);

  // ---------- jumps ----------
  const findFile = (path: string | null) => {
    if (!path) return filesRef.current.find((f) => f.path === project?.mainFile);
    const clean = path.replace(/^\.\//, '');
    return filesRef.current.find((f) => f.path === clean) || filesRef.current.find((f) => clean.endsWith('/' + f.path) || f.path.endsWith('/' + clean));
  };

  const jumpTo = async (path: string | null, line: number | null) => {
    const f = findFile(path);
    if (!f) return toast(`File ${path} isn't part of the project (it may come from a package)`);
    await openFile(f);
    if (line) setTimeout(() => editor.current?.revealLine(line), 30);
  };

  const syncFromPdf = (page: number, x: number, y: number) => {
    if (!synctex.current) return toast('Compile once to turn on double-click jumping.');
    const hit = pdfToSource(synctex.current, page, x, y);
    if (hit) jumpTo(hit.file, hit.line);
  };

  const syncToPdf = () => {
    if (!synctex.current || !activeFile) return toast('Compile once to turn on jumping.');
    const line = editor.current?.cursorLine() || 1;
    const hit = sourceToPdf(synctex.current, activeFile.path, line);
    if (hit) pdfApi.current?.scrollToPosition(hit.page, hit.y);
    else toast('No matching position in the PDF for this line.');
  };

  // ---------- file operations ----------
  const uploadFiles = async (list: FileList | File[], folder: string) => {
    const arr = Array.from(list);
    toast(`Uploading ${arr.length} file${arr.length > 1 ? 's' : ''}…`);
    for (const f of arr) {
      const path = folder + f.name;
      const existing = filesRef.current.find((x) => x.path === path);
      if (existing) await deleteFile(projectId, existing);
      if (isTextPath(path)) await createFile(projectId, { path, content: await f.text() });
      else await createFile(projectId, { path, data: new Uint8Array(await f.arrayBuffer()) });
    }
    toast('Upload complete');
  };

  const newFile = async (path: string) => {
    if (files.some((f) => f.path === path)) return toast('A file with that name already exists', 'error');
    const ext = path.split('.').pop()?.toLowerCase() || '';
    const id = await createFile(projectId, { path, content: NEW_FILE_SNIPPETS[ext] ?? '' });
    setTimeout(() => {
      const f = filesRef.current.find((x) => x.id === id);
      if (f) openFile(f);
    }, 300);
  };

  const exportZip = async () => {
    await saveAll();
    downloadBlob(await zipFromFiles(await readAllFiles(projectId)), `${safeFileName(project?.title || 'project')}.zip`);
  };

  // ---------- autocomplete index ----------
  const index = useMemo(
    () => ({
      texts: () => {
        const out: Record<string, string> = {};
        for (const f of filesRef.current) {
          if (f.type !== 'text') { out[f.path] = ''; continue; }
          out[f.path] = buffers.current.get(f.id) ?? f.content ?? '';
        }
        return out;
      },
    }),
    [],
  );

  const diagnostics: Diagnostic[] = useMemo(() => {
    if (!result || !activeFile) return [];
    return [...result.errors, ...result.warnings].filter((d) => d.file && (d.file === activeFile.path || d.file.endsWith('/' + activeFile.path)));
  }, [result, activeFile]);

  const insertAtCursor = (text: string) => {
    const v = editor.current?.view();
    if (!v || !canEdit) return;
    if (text.includes('\n')) insertBlock(v, text);
    else insertText(v, text);
  };

  // ---------- render ----------
  if (project === null)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">Project not found</p>
        <p className="text-slate-500">It may have been deleted, or you no longer have access.</p>
        <Link to="/" className="font-medium text-brand-700">Back to projects</Link>
      </div>
    );
  if (error && !project)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">You can't open this project</p>
        <p className="text-slate-500">{error}</p>
        <Link to="/" className="font-medium text-brand-700">Back to projects</Link>
      </div>
    );
  if (!project || !user) return <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>;

  const errorsN = result?.errors.length || 0;
  const warnN = result?.warnings.length || 0;
  const isImage = activeFile && activeFile.type === 'binary';
  const bibTexts = files.filter((f) => f.path.endsWith('.bib')).map((f) => buffers.current.get(f.id) ?? f.content ?? '');

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="brand-rule flex h-14 shrink-0 items-center gap-2 bg-white px-3 dark:bg-slate-900">
        <Link to="/" title="All projects" className="flex items-center gap-3 rounded-md pr-2 hover:bg-slate-100 dark:hover:bg-slate-800"><UnamLogo className="h-12" /><span className="hidden lg:inline"><AppTitle compact /></span></Link>
        <input
          className="min-w-0 max-w-xs flex-shrink rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold hover:border-slate-300 focus:border-brand-500 focus:outline-none dark:hover:border-slate-700"
          defaultValue={project.title}
          key={project.title}
          readOnly={role !== 'owner'}
          aria-label="Project title"
          onBlur={(e) => e.target.value.trim() && e.target.value !== project.title && renameProject(projectId, e.target.value.trim())}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
        <span className="hidden text-xs text-slate-500 sm:inline" aria-live="polite">
          {!canEdit ? '👁 View only' : saving ? 'Saving…' : dirty.size ? 'Unsaved changes' : '✓ All changes saved'}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <label className="mr-1 hidden cursor-pointer items-center gap-1.5 text-xs text-slate-600 md:flex dark:text-slate-400" title="Recompile automatically when you stop typing">
            <input type="checkbox" checked={prefs.autoCompile} onChange={(e) => setPrefs({ autoCompile: e.target.checked })} className="accent-brand-600" />
            Auto-compile
          </label>
          <Button variant="primary" onClick={() => compile()} disabled={compiling} title="Compile (Ctrl+Enter, or Ctrl+S to save and compile)">
            {compiling ? <Spinner className="h-4 w-4 text-white" /> : '▶'} {compiling ? 'Compiling…' : 'Compile'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setLogOpen((o) => { const n = !o; if (n) openLogPanel(logPanel.current); else logPanel.current?.collapse(); return n; }); }}
            title="Show compile log"
            className={cx(errorsN ? 'text-red-600' : warnN ? 'text-amber-600' : '')}
          >
            {errorsN ? `⛔ ${errorsN}` : warnN ? `⚠ ${warnN}` : result?.ok ? '✓ Log' : 'Log'}
          </Button>
          <IconButton title="Share" onClick={() => setModal('share')}>👥</IconButton>
          <IconButton title="Download project as ZIP" onClick={exportZip}>⬇</IconButton>
          <IconButton title="Settings: compiler, main file, editor" onClick={() => setModal('settings')}>⚙</IconButton>
          <ThemeToggle />
          <UserMenu />
        </div>
      </header>

      {!COMPILER_URL && engine.phase !== 'ready' && engine.phase !== 'idle' && (
        <div className={cx('flex items-center gap-3 border-b px-3 py-1.5 text-xs', engine.phase === 'error' ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300' : 'border-brand-100 bg-brand-50 text-brand-800 dark:border-slate-800 dark:bg-slate-900 dark:text-brand-100')} role="status">
          {engine.phase === 'error' ? '⚠' : <Spinner className="h-3.5 w-3.5" />}
          <span>{engine.message}</span>
          {engine.percent !== undefined && engine.phase !== 'error' && (
            <span className="h-1.5 w-48 overflow-hidden rounded-full bg-brand-100 dark:bg-slate-800"><span className="block h-full bg-brand-600 transition-all" style={{ width: `${engine.percent}%` }} /></span>
          )}
          {engine.phase === 'loading' && <span className="text-slate-500">This happens only once. TeX Live is then cached in this browser.</span>}
          {engine.phase === 'error' && <button className="underline" onClick={() => texEngine.init().catch(() => {})}>Retry</button>}
        </div>
      )}
      {canEdit && <Toolbar getView={() => editor.current?.view() || null} onModal={setModal} disabled={!activeFile || !!isImage} />}
      <PanelGroup direction="horizontal" autoSaveId="texforge-layout-v2" className="min-h-0 flex-1">
        <Panel defaultSize={15} minSize={10} collapsible className="border-r border-slate-200 dark:border-slate-800">
          <FileTree
            files={files}
            activeId={activeId}
            mainFile={project.mainFile}
            dirty={dirty}
            canEdit={canEdit}
            onOpen={openFile}
            onNewFile={(folder) => { setNewFileFolder(folder); setModal('newfile'); }}
            onUpload={uploadFiles}
            onRename={(f) => { setTarget(f); setModal('rename'); }}
            onDelete={(f) => { setTarget(f); setModal('delete'); }}
            onSetMain={(f) => updateProject(projectId, { mainFile: f.path })}
          />
        </Panel>
        <PanelResizeHandle className="w-1 bg-slate-200 dark:bg-slate-800" />
        <Panel defaultSize={50} minSize={25}>
          <PanelGroup direction="vertical" autoSaveId="texforge-editor-log-v2">
            <Panel minSize={30} className="flex flex-col">
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <CodeEditor ref={editor} index={index} fontSize={prefs.editorFontSize} diagnostics={diagnostics} onChange={onChange} onCompile={() => compileRef.current()} onSave={() => saveAll().then(() => compileRef.current())} onSyncToPdf={syncToPdf} />
                {isImage && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-auto bg-slate-100 p-6 dark:bg-slate-900">
                    {imageUrl ? <img src={imageUrl} alt={activeFile!.name} className="max-h-[80%] max-w-full rounded shadow" /> : <p className="text-slate-500">No preview for this file type.</p>}
                    <p className="text-sm text-slate-500">{activeFile!.path} · {((activeFile!.size || 0) / 1024).toFixed(1)} KB</p>
                    {IMAGE_RE.test(activeFile!.path) && canEdit && (
                      <Button size="sm" onClick={() => { const last = files.find((f) => f.path === project.mainFile); if (last) openFile(last).then(() => setTimeout(() => insertAtCursor(`\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${activeFile!.path}}\n  \\caption{}\n\\end{figure}\n`), 50)); }}>
                        Insert into main file
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </Panel>
            <PanelResizeHandle className="h-1 bg-slate-200 dark:bg-slate-800" />
            <Panel ref={logPanel} defaultSize={0} minSize={15} collapsible collapsedSize={0} onCollapse={() => setLogOpen(false)} onExpand={() => setLogOpen(true)}>
              {logOpen && <CompileLog result={result} onJump={jumpTo} onClose={() => logPanel.current?.collapse()} />}
            </Panel>
          </PanelGroup>
        </Panel>
        <PanelResizeHandle className="w-1 bg-slate-200 dark:bg-slate-800" />
        <Panel defaultSize={35} minSize={15}>
          <PdfViewer
            ref={pdfApi}
            data={pdf}
            fileName={`${safeFileName(project.title)}.pdf`}
            onDoubleClick={syncFromPdf}
            onSyncFromEditor={syncToPdf}
            emptyMessage={
              <div>
                <p className="text-base font-medium">Your PDF will appear here</p>
                <p className="mt-1 text-sm">Press <kbd className="rounded border px-1">Ctrl</kbd>+<kbd className="rounded border px-1">Enter</kbd> or click <strong>Compile</strong>.</p>
                <p className="mt-1 text-xs">TeX Live runs inside your browser. The first compile downloads about 120 MB once. Documents that use TikZ, pgfplots or biblatex fetch a larger bundle the first time.</p>
              </div>
            }
          />
        </Panel>
      </PanelGroup>

      <MathModal open={modal === 'math'} onClose={() => setModal(null)} onInsert={insertAtCursor} />
      <TableModal open={modal === 'table'} onClose={() => setModal(null)} onInsert={insertAtCursor} />
      <FigureModal
        open={modal === 'figure'}
        onClose={() => setModal(null)}
        images={files.filter((f) => f.type === 'binary' && /\.(png|jpe?g|pdf|eps|svg)$/i.test(f.path))}
        onUpload={async (f) => {
          const path = `images/${f.name.replace(/\s+/g, '_')}`;
          await createFile(projectId, { path, data: new Uint8Array(await f.arrayBuffer()) });
          return path;
        }}
        onInsert={insertAtCursor}
      />
      <CitationModal open={modal === 'cite'} onClose={() => setModal(null)} bibTexts={bibTexts} onInsert={insertAtCursor} onNewBib={() => newFile('references.bib')} />
      <SettingsModal open={modal === 'settings'} onClose={() => setModal(null)} project={project} files={files} canEdit={canEdit} prefs={prefs} setPrefs={setPrefs} />
      <ShareModal open={modal === 'share'} onClose={() => setModal(null)} project={project} user={user} />
      <PromptModal
        open={modal === 'newfile'}
        title="New file"
        label="File name (use / for folders)"
        hint="For example: chapters/results.tex, references.bib, mystyle.sty"
        initial={newFileFolder + 'untitled.tex'}
        confirm="Create"
        onClose={() => setModal(null)}
        onSubmit={newFile}
      />
      <PromptModal
        open={modal === 'rename'}
        title="Rename or move file"
        label="New path"
        initial={target?.path || ''}
        confirm="Rename"
        onClose={() => setModal(null)}
        onSubmit={async (p) => {
          if (!target) return;
          if (files.some((f) => f.path === p)) return toast('A file with that name already exists', 'error');
          const wasMain = target.path === project.mainFile;
          await renameFile(projectId, target, p);
          if (wasMain) await updateProject(projectId, { mainFile: p });
        }}
      />
      <Modal
        open={modal === 'delete'}
        title="Delete file?"
        onClose={() => setModal(null)}
        footer={
          <>
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!target) return;
                setModal(null);
                buffers.current.delete(target.id);
                saved.current.delete(target.id);
                editor.current?.forget(target.id);
                await deleteFile(projectId, target);
                if (activeId === target.id) setActiveId(null);
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm">Delete <strong>{target?.path}</strong>? This can't be undone.</p>
      </Modal>
      {!canEdit && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-slate-900/80 px-3 py-1 text-xs text-white">
          You have view access. Ask the owner for edit access.{' '}
          <button className="pointer-events-auto underline" onClick={() => nav('/')}>Projects</button>
        </div>
      )}
    </div>
  );
}
