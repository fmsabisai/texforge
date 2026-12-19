// TeXForge compile API for Google Cloud Run.
//   GET  /api/health   -> service status + TeX Live version (no auth)
//   POST /api/compile  -> Firebase ID token required; runs latexmk in /tmp/<jobId>
import express from 'express';
import cors from 'cors';
import { spawn, execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { parseTexLog, parseBlg } from './parseLog.js';

const PORT = Number(process.env.PORT || 8080);
const COMPILE_TIMEOUT_MS = Number(process.env.COMPILE_TIMEOUT_MS || 285_000);
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
const BUCKET = process.env.STORAGE_BUCKET || (PROJECT_ID ? `${PROJECT_ID}.firebasestorage.app` : undefined);
const ENGINES = { pdflatex: '-pdf', xelatex: '-xelatex', lualatex: '-lualatex' };

initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID, storageBucket: BUCKET });
const db = getFirestore();

const allowed = new Set([
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'http://localhost:5173',
  'http://localhost:4173',
  ...(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
]);

const app = express();
app.disable('x-powered-by');
app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowed.has(origin)) return cb(null, true);
      cb(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 3600,
  }),
);
app.use(express.json({ limit: '200mb' }));

let texVersion = null;
async function getTexVersion() {
  if (texVersion) return texVersion;
  try {
    const { stdout } = await promisify(execFile)('pdftex', ['--version']);
    const first = stdout.split('\n')[0];
    const m = first.match(/TeX Live (\d{4})/);
    texVersion = { texlive: m ? `TeX Live ${m[1]}` : first, pdftex: first };
  } catch (e) {
    texVersion = { texlive: 'unknown', error: String(e.message || e) };
  }
  return texVersion;
}

app.get(['/api/health', '/health'], async (_req, res) => {
  res.json({
    status: 'ok',
    service: 'texforge-compiler',
    ...(await getTexVersion()),
    engines: Object.keys(ENGINES),
    tools: ['latexmk', 'biber', 'bibtex', 'makeindex', 'pygments'],
    timeoutSeconds: Math.round(COMPILE_TIMEOUT_MS / 1000),
    time: new Date().toISOString(),
  });
});

async function authenticate(req) {
  const h = req.get('authorization') || '';
  const m = h.match(/^Bearer (.+)$/i);
  if (!m) throw httpError(401, 'Missing Firebase ID token');
  try {
    return await getAuth().verifyIdToken(m[1]);
  } catch {
    throw httpError(401, 'Invalid or expired Firebase ID token');
  }
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// Reject absolute paths, drive letters, "..", and latexmk config files
// (latexmkrc is Perl code and would let a project run arbitrary programs).
function safeRelPath(p) {
  const clean = String(p || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const norm = path.posix.normalize(clean);
  if (!norm || norm === '.' || norm.startsWith('..') || norm.includes('/../') || /^[a-zA-Z]:/.test(norm)) {
    throw httpError(400, `Unsafe file path: ${p}`);
  }
  const base = path.posix.basename(norm).toLowerCase();
  if (base === 'latexmkrc' || base === '.latexmkrc') return null;
  return norm;
}

async function loadProjectFiles(projectId, uid) {
  const snap = await db.collection('projects').doc(projectId).get();
  if (!snap.exists) throw httpError(404, 'Project not found');
  const p = snap.data();
  const members = new Set([p.ownerId, ...(p.collaboratorIds || [])]);
  if (!members.has(uid)) throw httpError(403, 'You do not have access to this project');
  const filesSnap = await db.collection('projects').doc(projectId).collection('files').get();
  const bucket = getStorage().bucket();
  const files = [];
  await Promise.all(
    filesSnap.docs.map(async (d) => {
      const f = d.data();
      if (f.type === 'folder') return;
      if (typeof f.content === 'string' && !f.storagePath) {
        files.push({ path: f.path, content: f.content, encoding: 'utf8' });
      } else if (f.storagePath) {
        const [buf] = await bucket.file(f.storagePath).download();
        files.push({ path: f.path, buffer: buf });
      }
    }),
  );
  return { project: p, files };
}

function run(cmd, args, cwd, timeoutMs) {
  return new Promise((resolve) => {
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME || '/home/texforge',
      TEXMFVAR: process.env.TEXMFVAR,
      max_print_line: '100000',
      error_line: '254',
      half_error_line: '238',
      openout_any: 'p',
      shell_escape: 'p', // restricted \write18 (minted v3 / latexminted is allowed)
    };
    for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
    const child = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const cap = (d) => {
      if (out.length < 4_000_000) out += d.toString();
    };
    child.stdout.on('data', cap);
    child.stderr.on('data', cap);
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
    }, timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, out, timedOut });
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, out: out + String(err), timedOut });
    });
  });
}

async function readIf(p, enc) {
  try { return await fs.readFile(p, enc); } catch { return null; }
}

app.post(['/api/compile', '/compile'], async (req, res) => {
  const started = Date.now();
  const jobId = randomUUID();
  const jobDir = path.join(os.tmpdir(), `texforge-${jobId}`);
  try {
    const user = await authenticate(req);
    const body = req.body || {};
    let files = Array.isArray(body.files) ? body.files : [];
    let project = {};
    if (body.projectId) {
      ({ project, files } = await loadProjectFiles(String(body.projectId), user.uid));
    }
    // Unsaved editor buffers win over stored content.
    if (body.overrides && typeof body.overrides === 'object') {
      const byPath = new Map(files.map((f) => [f.path, f]));
      for (const [p, content] of Object.entries(body.overrides)) {
        byPath.set(p, { path: p, content: String(content), encoding: 'utf8' });
      }
      files = [...byPath.values()];
    }
    if (!files.length) throw httpError(400, 'No files to compile');

    const engine = ENGINES[body.engine || project.compilerEngine] ? body.engine || project.compilerEngine : 'pdflatex';
    const mainFile = safeRelPath(body.mainFile || project.mainFile || 'main.tex');
    if (!mainFile) throw httpError(400, 'Invalid main file');

    await fs.mkdir(jobDir, { recursive: true, mode: 0o700 });
    for (const f of files) {
      const rel = safeRelPath(f.path);
      if (!rel) continue;
      const dest = path.join(jobDir, rel);
      if (!dest.startsWith(jobDir + path.sep)) throw httpError(400, `Unsafe file path: ${f.path}`);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      if (f.buffer) await fs.writeFile(dest, f.buffer);
      else if (f.encoding === 'base64') await fs.writeFile(dest, Buffer.from(f.content || '', 'base64'));
      else await fs.writeFile(dest, f.content ?? '', 'utf8');
    }
    if (!(await readIf(path.join(jobDir, mainFile)))) throw httpError(400, `Main file "${mainFile}" not found in project`);

    const args = [
      ENGINES[engine],
      '-norc',
      '-interaction=nonstopmode',
      '-file-line-error',
      '-synctex=1',
      '-f',
      '-bibtex-cond1',
    ];
    if (body.haltOnError) args.push('-halt-on-error');
    const mainDir = path.posix.dirname(mainFile);
    const cwd = path.join(jobDir, mainDir);
    const mainBase = path.posix.basename(mainFile);
    args.push(mainBase);

    const result = await run('latexmk', args, cwd, COMPILE_TIMEOUT_MS);
    const stem = mainBase.replace(/\.[^.]+$/, '');
    const [pdf, log, blg, synctexGz] = await Promise.all([
      readIf(path.join(cwd, `${stem}.pdf`)),
      readIf(path.join(cwd, `${stem}.log`), 'utf8'),
      readIf(path.join(cwd, `${stem}.blg`), 'utf8'),
      readIf(path.join(cwd, `${stem}.synctex.gz`)),
    ]);

    // Rewrite absolute job paths in SyncTeX to project-relative ones.
    let synctex = null;
    if (synctexGz) {
      try {
        const text = zlib.gunzipSync(synctexGz).toString('utf8');
        const prefix = cwd.endsWith('/') ? cwd : cwd + '/';
        const rewritten = text.split(prefix).join('').split(jobDir + '/').join('');
        synctex = zlib.gzipSync(rewritten).toString('base64');
      } catch { synctex = null; }
    }

    const parsed = parseTexLog(log || result.out, mainFile);
    const bib = parseBlg(blg);
    const prefixDir = (f) => (mainDir && mainDir !== '.' && f && !f.includes('/') ? `${mainDir}/${f}` : f);
    const errors = [...parsed.errors, ...bib.errors].map((e) => ({ ...e, file: prefixDir(e.file) }));
    const warnings = [...parsed.warnings, ...bib.warnings].map((w) => ({ ...w, file: prefixDir(w.file) }));
    if (result.timedOut) {
      errors.unshift({ kind: 'error', file: mainFile, line: null, message: `Compilation stopped after ${Math.round(COMPILE_TIMEOUT_MS / 1000)} s` });
    }

    res.json({
      ok: Boolean(pdf) && !result.timedOut,
      jobId,
      engine,
      mainFile,
      durationMs: Date.now() - started,
      pdf: pdf ? pdf.toString('base64') : null,
      synctex,
      errors,
      warnings,
      log: log || '',
      blg: blg || '',
      latexmkOutput: result.out.slice(-200_000),
    });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(`[${jobId}]`, e);
    res.status(status).json({ ok: false, error: e.message || 'Compile failed', jobId });
  } finally {
    fs.rm(jobDir, { recursive: true, force: true }).catch(() => {});
  }
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, () => {
  console.log(`texforge-compiler listening on :${PORT}`);
  getTexVersion().then((v) => console.log(v.texlive));
});
