// Compile a project. Default: entirely in the browser with TeX Live 2026 (WASM).
// Optional: if VITE_COMPILER_URL is set, use a self-hosted TeX Live server
// (see compiler-service/) instead.
import { auth, COMPILER_URL } from './firebase';
import { texEngine, type EngineFile } from './texEngine';
import { parseBlg, parseTexLog } from './parseLog';
import type { CompileResult, Engine } from './types';
import type { NewFile } from './projects';

export interface CompileRequest {
  files: NewFile[];
  mainFile: string;
  engine: Engine;
  haltOnError?: boolean;
}

// Classes the WASM TeX Live bundles do not ship; served from /texmf/ on demand.
const VENDORED: [RegExp, string][] = [
  [/\\documentclass(\[[^\]]*\])?\{IEEEtran\}/, 'IEEEtran.cls'],
  [/\\bibliographystyle\{IEEEtran\}/, 'IEEEtran.bst'],
];

function detectTools(texts: string) {
  const usesBiblatex = /\\usepackage(\[[^\]]*\])?\{biblatex\}/.test(texts);
  const biblatexBibtex = usesBiblatex && /backend\s*=\s*bibtex/.test(texts);
  const biber = usesBiblatex && !biblatexBibtex;
  const bibtex = !biber && (/\\bibliography\{/.test(texts) || biblatexBibtex);
  const makeindex = /\\makeindex\b|\\printindex\b/.test(texts);
  return { biber, bibtex, makeindex };
}

export async function compileProject(req: CompileRequest): Promise<CompileResult> {
  const started = performance.now();
  const files = [...req.files];
  const texts = files.filter((f) => /\.(tex|ltx)$/i.test(f.path)).map((f) => f.content || '').join('\n');

  for (const [re, name] of VENDORED) {
    if (re.test(texts) && !files.some((f) => f.path === name || f.path.endsWith('/' + name))) {
      const r = await fetch(`/texmf/${name}`);
      if (r.ok) files.push({ path: name, content: await r.text() });
    }
  }

  if (COMPILER_URL) return compileOnServer(req, files);

  const tools = detectTools(texts);
  const engineFiles: EngineFile[] = files.map((f) => ({ path: f.path, contents: f.data ?? f.content ?? '' }));
  let r = await texEngine.compile({ files: engineFiles, mainFile: req.mainFile, engine: req.engine, ...tools });
  // A package bundle occasionally fails to mount on the first try; retry once
  // with a fresh engine before reporting a missing package.
  if (!(r.pdf && r.pdf.byteLength) && /File `[^']+\.(sty|cls)' not found/.test(r.log || '')) {
    texEngine.reset();
    r = await texEngine.compile({ files: engineFiles, mainFile: req.mainFile, engine: req.engine, ...tools });
  }

  const log = r.log || '';
  const parsed = parseTexLog(log, req.mainFile);
  const bibLogs = (r.logs || []).filter((l) => /^(biber|bibtex)/.test(l.cmd));
  const blg = bibLogs.map((l) => l.log || l.stdout).join('\n');
  const bib = parseBlg(blg);
  const pdf = r.pdf && r.pdf.byteLength ? r.pdf : null;
  // "==> Fatal error occurred" only repeats the real error; keep the real one.
  const real = [...parsed.errors, ...bib.errors].filter((e) => !/^==> Fatal error|^Emergency stop/.test(e.message));
  const errors = real.length ? real : [...parsed.errors, ...bib.errors].slice(0, 1);
  if (!pdf && !errors.length) {
    errors.push({ kind: 'error', file: req.mainFile, line: null, message: 'LaTeX stopped without producing a PDF. See the raw log for details.' });
  }
  // Errors raised inside packages are reported with the package's line number;
  // drop line numbers that cannot belong to the project file they name.
  const lineCount = new Map(files.filter((f) => f.content !== undefined).map((f) => [f.path, (f.content || '').split('\n').length]));
  for (const d of [...errors, ...parsed.warnings]) {
    const n = d.file ? lineCount.get(d.file) : undefined;
    if (d.line && n !== undefined && d.line > n) d.line = null;
  }
  return {
    ok: !!pdf && r.exit_code === 0,
    engine: req.engine,
    mainFile: req.mainFile,
    durationMs: Math.round(performance.now() - started),
    pdf,
    synctex: r.synctex && r.synctex.byteLength ? r.synctex : null,
    errors,
    warnings: [...parsed.warnings, ...bib.warnings],
    log,
    blg,
    latexmkOutput: (r.logs || []).map((l) => `$ ${l.cmd}\n${l.stdout || ''}${l.stderr || ''}`).join('\n'),
  };
}

// ---------- optional self-hosted server (compiler-service/) ----------

function bytesToB64(b: Uint8Array) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compileOnServer(req: CompileRequest, files: NewFile[]): Promise<CompileResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to compile.');
  const token = await user.getIdToken();
  const body = JSON.stringify({
    mainFile: req.mainFile,
    engine: req.engine,
    haltOnError: !!req.haltOnError,
    files: files.map((f) => (f.data ? { path: f.path, content: bytesToB64(f.data), encoding: 'base64' } : { path: f.path, content: f.content || '', encoding: 'utf8' })),
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${COMPILER_URL}/api/compile`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body });
    if (res.status === 429 || res.status === 503) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    const data = await res.json().catch(() => null);
    if (!data) throw new Error(`Compiler returned HTTP ${res.status}`);
    return {
      ...data,
      pdf: data.pdf ? b64ToBytes(data.pdf) : null,
      synctex: data.synctex ? b64ToBytes(data.synctex) : null,
      errors: data.errors || [],
      warnings: data.warnings || [],
      log: data.log || '',
    };
  }
  throw new Error('Compiler busy, try again in a moment.');
}
