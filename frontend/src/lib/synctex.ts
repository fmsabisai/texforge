// Minimal SyncTeX reader: enough for "PDF -> source" (double-click) and
// "source -> PDF" (jump button). Coordinates are returned in PDF points with
// the origin at the top-left of the page.

interface Rec {
  page: number;
  tag: number;
  line: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SyncTex {
  inputs: Map<number, string>;
  records: Rec[];
}

const SP_PER_BP = 65781.76; // scaled points per big point

export async function parseSyncTex(gz: Uint8Array): Promise<SyncTex | null> {
  try {
    const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(stream).text();
    return parseText(text);
  } catch {
    return null;
  }
}

function parseText(text: string): SyncTex {
  const inputs = new Map<number, string>();
  const records: Rec[] = [];
  let unit = 1;
  let xoff = 0;
  let yoff = 0;
  let mag = 1000;
  let page = 0;
  const conv = (v: number) => (v * unit * (mag / 1000)) / SP_PER_BP;
  for (const line of text.split('\n')) {
    if (!line) continue;
    const c = line[0];
    if (line.startsWith('Input:')) {
      const m = line.match(/^Input:(\d+):(.*)$/);
      if (m) inputs.set(Number(m[1]), normalisePath(m[2]));
      continue;
    }
    if (line.startsWith('Unit:')) { unit = Number(line.slice(5)) || 1; continue; }
    if (line.startsWith('X Offset:')) { xoff = Number(line.slice(9)) || 0; continue; }
    if (line.startsWith('Y Offset:')) { yoff = Number(line.slice(9)) || 0; continue; }
    if (line.startsWith('Magnification:')) { mag = Number(line.slice(14)) || 1000; continue; }
    if (c === '{') { page = Number(line.slice(1)); continue; }
    if ('[(hvxkg$'.includes(c)) {
      // e.g. "h3,12:1234,5678:100,200,30"  or "x3,12:1234,5678"
      const m = line.slice(1).match(/^(\d+),(\d+)(?:,\d+)?:(-?\d+),(-?\d+)(?::(-?\d+),(-?\d+)(?:,(-?\d+))?)?/);
      if (!m) continue;
      const w = m[5] ? Number(m[5]) : 0;
      const h = m[6] ? Number(m[6]) : 0;
      records.push({
        page,
        tag: Number(m[1]),
        line: Number(m[2]),
        x: conv(Number(m[3]) + xoff),
        y: conv(Number(m[4]) + yoff),
        w: conv(w),
        h: conv(h),
      });
    }
  }
  return { inputs, records };
}

/** PDF position (points, top-left origin) -> source file + line. */
export function pdfToSource(st: SyncTex, page: number, x: number, y: number): { file: string; line: number } | null {
  let best: Rec | null = null;
  let bestD = Infinity;
  for (const r of st.records) {
    if (r.page !== page || r.line <= 0) continue;
    // Boxes: baseline at r.y, extending up by h and right by w.
    const top = r.y - (r.h || 10);
    const dy = y < top ? top - y : y > r.y ? y - r.y : 0;
    const dx = x < r.x ? r.x - x : r.w && x > r.x + r.w ? x - (r.x + r.w) : 0;
    const d = dy * 4 + dx;
    if (d < bestD) { bestD = d; best = r; }
  }
  if (!best) return null;
  const file = st.inputs.get(best.tag);
  return file ? { file, line: best.line } : null;
}

/** Source file + line -> PDF page and y (points, top-left origin). */
export function sourceToPdf(st: SyncTex, file: string, line: number): { page: number; x: number; y: number } | null {
  const tags = [...st.inputs.entries()].filter(([, f]) => f === file || f.endsWith('/' + file)).map(([t]) => t);
  if (!tags.length) return null;
  let best: Rec | null = null;
  let bestD = Infinity;
  for (const r of st.records) {
    if (!tags.includes(r.tag)) continue;
    const d = r.line >= line ? r.line - line : (line - r.line) * 1.5 + 0.5;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best ? { page: best.page, x: best.x, y: best.y - (best.h || 0) } : null;
}

/** "/home/web_user/project/./chapters/a.tex" -> "chapters/a.tex" */
function normalisePath(p: string) {
  const i = p.lastIndexOf('/./');
  if (i >= 0) return p.slice(i + 3);
  return p.replace(/^\.\//, '');
}
