import JSZip from 'jszip';
import { isTextPath } from './types';
import type { NewFile } from './projects';

const IGNORE = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)|\.(aux|log|out|toc|synctex\.gz|fls|fdb_latexmk|bbl|blg|bcf|run\.xml|lof|lot|nav|snm|vrb)$/i;

export async function filesFromZip(file: Blob): Promise<NewFile[]> {
  const zip = await JSZip.loadAsync(file);
  const entries = Object.values(zip.files).filter((e) => !e.dir && !IGNORE.test(e.name));
  // Strip a single shared top-level folder ("project/main.tex" -> "main.tex").
  const tops = new Set(entries.map((e) => e.name.split('/')[0]));
  const strip = tops.size === 1 && entries.every((e) => e.name.includes('/')) ? [...tops][0].length + 1 : 0;
  const out: NewFile[] = [];
  for (const e of entries) {
    const path = e.name.slice(strip);
    if (!path) continue;
    if (isTextPath(path)) out.push({ path, content: await e.async('string') });
    else out.push({ path, data: await e.async('uint8array') });
  }
  return out;
}

export async function zipFromFiles(files: NewFile[]): Promise<Blob> {
  const zip = new JSZip();
  for (const f of files) zip.file(f.path, f.data ?? f.content ?? '');
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const safeFileName = (s: string) => s.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'project';
