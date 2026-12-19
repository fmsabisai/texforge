// In-browser TeX Live 2026 (BusyTeX WebAssembly) running in a Web Worker.
// Big assets (engine .wasm + TeX Live .data bundles) come from TEX_ASSETS_URL
// (GitHub Pages by default) and are cached in IndexedDB by the Emscripten loader,
// so they download once per browser.
import type { Engine } from './types';

export const TEX_ASSETS_URL: string = (
  import.meta.env.VITE_TEX_ASSETS_URL || 'https://fmsabisai.github.io/texforge/busytex'
).replace(/\/$/, '');

const BUNDLES = ['texlive-basic', 'texlive-recommended', 'texlive-extra'].map((b) => `${TEX_ASSETS_URL}/${b}.js`);

const DRIVERS: Record<Engine, string> = {
  pdflatex: 'pdftex_bibtex8',
  xelatex: 'xetex_bibtex8_dvipdfmx',
  lualatex: 'luahbtex_bibtex8',
};

export interface EngineFile {
  path: string;
  contents: string | Uint8Array;
}

export interface EngineResult {
  exit_code: number;
  pdf?: Uint8Array;
  synctex?: Uint8Array;
  log: string;
  logs?: { cmd: string; log: string; stdout: string; stderr: string; exit_code: number }[];
}

export type Status = { phase: 'idle' | 'loading' | 'ready' | 'compiling' | 'error'; message: string; percent?: number };
type Listener = (s: Status) => void;

const PROGRESS = /^(?:Preparing|Downloading data)\.\.\. \((\d+)\/(\d+)\)$/;

class TexEngine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<Listener>();
  status: Status = { phase: 'idle', message: 'TeX engine not loaded yet' };

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private set(s: Status) {
    this.status = s;
    this.listeners.forEach((l) => l(s));
  }

  private onPrint(msg: string) {
    if (import.meta.env.DEV && !/^(Preparing|Downloading)/.test(msg)) console.debug('[busytex]', msg);
    const m = PROGRESS.exec(msg);
    if (m) {
      const loaded = +m[1];
      const total = +m[2];
      const pct = total ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
      this.set({ phase: this.status.phase === 'compiling' ? 'compiling' : 'loading', message: total ? `Downloading TeX Live… ${(loaded / 1048576).toFixed(0)} / ${(total / 1048576).toFixed(0)} MB` : 'Loading TeX Live…', percent: total ? pct : undefined });
    }
  }

  /** Start the worker and load the engine + basic TeX Live bundle. */
  init(): Promise<void> {
    if (this.ready) return this.ready;
    this.set({ phase: 'loading', message: 'Starting the TeX engine…' });
    this.ready = new Promise<void>((resolve, reject) => {
      const w = new Worker(`/tex/busytex-worker.js?base=${encodeURIComponent(TEX_ASSETS_URL)}`);
      this.worker = w;
      const fail = (msg: string) => {
        this.set({ phase: 'error', message: msg });
        this.ready = null;
        this.worker?.terminate();
        this.worker = null;
        reject(new Error(msg));
      };
      w.onerror = (e) => {
        e.preventDefault();
        fail('The TeX engine could not start. Check your connection and try again.');
      };
      w.onmessage = ({ data }) => {
        if (data.print) this.onPrint(data.print);
        else if (data.initialized) {
          this.set({ phase: 'ready', message: 'TeX Live 2026 ready' });
          resolve();
        } else if (data.exception) fail(String(data.exception).split('\n')[0]);
      };
      w.postMessage({
        busytex_js: `${TEX_ASSETS_URL}/busytex.js`,
        busytex_wasm: `${TEX_ASSETS_URL}/busytex.wasm`,
        biber_js: `${TEX_ASSETS_URL}/biber.js`,
        biber_wasm: `${TEX_ASSETS_URL}/biber.wasm`,
        biber_data: `${TEX_ASSETS_URL}/biber.data`,
        preload_data_packages_js: [BUNDLES[0]],
        data_packages_js: BUNDLES,
        texmf_local: [],
        preload: true,
      });
    });
    return this.ready;
  }

  /** Compile; calls are queued because the worker runs one job at a time. */
  compile(opts: { files: EngineFile[]; mainFile: string; engine: Engine; bibtex: boolean; biber: boolean; makeindex: boolean }): Promise<EngineResult> {
    const job = this.queue.then(() => this.run(opts));
    this.queue = job.catch(() => {});
    return job;
  }

  private async run(opts: { files: EngineFile[]; mainFile: string; engine: Engine; bibtex: boolean; biber: boolean; makeindex: boolean }): Promise<EngineResult> {
    await this.init();
    const w = this.worker!;
    this.set({ phase: 'compiling', message: 'Compiling…' });
    return new Promise<EngineResult>((resolve, reject) => {
      w.onmessage = ({ data }) => {
        if (data.print) this.onPrint(data.print);
        else if (data.pdf !== undefined || data.exit_code !== undefined) {
          this.set({ phase: 'ready', message: 'TeX Live 2026 ready' });
          resolve(data as EngineResult);
        } else if (data.exception) {
          this.set({ phase: 'ready', message: 'TeX Live 2026 ready' });
          // A crashed WASM instance is not reusable: restart on the next compile.
          this.reset();
          reject(new Error(String(data.exception).split('\n')[0]));
        }
      };
      w.postMessage({
        files: opts.files,
        main_tex_path: opts.mainFile,
        bibtex: opts.bibtex,
        biber: opts.biber,
        makeindex: opts.makeindex,
        rerun: true,
        verbose: 'silent',
        driver: DRIVERS[opts.engine],
        data_packages_js: null, // resolve the needed bundles from \usepackage lines
        shell_escape: false,
      });
    });
  }

  reset() {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
  }
}

export const texEngine = new TexEngine();
