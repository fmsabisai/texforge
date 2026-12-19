// Dev-only self-test (not linked from the app): compiles test-e2e/ in the browser.
import { compileProject } from './lib/compile';
import { texEngine } from './lib/texEngine';
import { parseSyncTex } from './lib/synctex';
import main from '../test-e2e/main.tex?raw';
import bib from '../test-e2e/references.bib?raw';

const out = document.getElementById('out')!;
const log = (s: string) => (out.textContent += '\n' + s);
texEngine.subscribe((s) => (document.title = `${s.phase} ${s.percent ?? ''}`));
(async () => {
  const engine = (new URLSearchParams(location.search).get('engine') || 'pdflatex') as 'pdflatex';
  const t0 = performance.now();
  try {
    const r = await compileProject({ files: [{ path: 'main.tex', content: main }, { path: 'references.bib', content: bib }], mainFile: 'main.tex', engine });
    const st = r.synctex ? await parseSyncTex(r.synctex) : null;
    const pdfText = r.pdf ? new TextDecoder('latin1').decode(r.pdf) : '';
    const summary = {
      engine, ok: r.ok, ms: Math.round(performance.now() - t0), pdfBytes: r.pdf?.byteLength ?? 0,
      pages: (pdfText.match(/\/Type\s*\/Page[^s]/g) || []).length,
      errors: r.errors.map((e) => `${e.file}:${e.line} ${e.message}`), warnings: r.warnings.length,
      synctexInputs: st ? [...st.inputs.values()].filter((p) => !p.includes('texlive')).slice(0, 5) : null, synctexRecords: st?.records.length ?? 0,
      biberRan: /biber/.test(r.latexmkOutput || ''), logTail: r.log.slice(-600),
    };
    (window as unknown as { __result: unknown }).__result = summary;
    log(JSON.stringify(summary, null, 2));
  } catch (e) {
    (window as unknown as { __result: unknown }).__result = { error: String(e) };
    log('ERROR ' + e);
  }
})();
