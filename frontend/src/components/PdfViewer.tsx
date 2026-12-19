import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Icon, IconButton } from './ui';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfApi {
  scrollToPosition: (page: number, y: number) => void;
}

interface Props {
  data: Uint8Array | null;
  fileName: string;
  onDoubleClick?: (page: number, x: number, y: number) => void;
  onSyncFromEditor?: () => void;
  emptyMessage?: React.ReactNode;
}

const PdfViewer = forwardRef<PdfApi, Props>(function PdfViewer({ data, fileName, onDoubleClick, onSyncFromEditor, emptyMessage }, ref) {
  const scroller = useRef<HTMLDivElement>(null);
  const pagesEl = useRef<HTMLDivElement>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const docVersion = useRef(0);
  const sizes = useRef<{ w: number; h: number }[]>([]);
  const rendered = useRef(new Map<number, string>());
  const observer = useRef<IntersectionObserver | null>(null);
  const [scale, setScale] = useState(() => Number(localStorage.getItem('texforge-pdf-scale')) || 1);
  const [fit, setFit] = useState(() => localStorage.getItem('texforge-pdf-fit') !== '0');
  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const scaleRef = useRef(scale);
  scaleRef.current = scale;

  const renderPage = useCallback(async (i: number) => {
    const doc = docRef.current;
    const holder = pagesEl.current?.children[i - 1] as HTMLDivElement | undefined;
    if (!doc || !holder) return;
    const key = `${docVersion.current}@${scaleRef.current}`;
    if (rendered.current.get(i) === key) return;
    rendered.current.set(i, key);
    const pg = await doc.getPage(i);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vp = pg.getViewport({ scale: scaleRef.current * dpr });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    try {
      await pg.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
    } catch {
      rendered.current.delete(i);
      return;
    }
    if (rendered.current.get(i) !== key) return; // superseded
    holder.querySelector('canvas')?.remove();
    holder.prepend(canvas);
  }, []);

  const layout = useCallback(() => {
    const el = pagesEl.current;
    if (!el) return;
    const s = scaleRef.current;
    const n = sizes.current.length;
    while (el.children.length > n) el.lastChild!.remove();
    for (let i = 0; i < n; i++) {
      let div = el.children[i] as HTMLDivElement | undefined;
      if (!div) {
        div = document.createElement('div');
        div.className = 'pdf-page';
        div.dataset.page = String(i + 1);
        el.appendChild(div);
        observer.current?.observe(div);
      }
      div.style.width = `${sizes.current[i].w * s}px`;
      div.style.height = `${sizes.current[i].h * s}px`;
    }
  }, []);

  // Intersection observer drives lazy rendering.
  useEffect(() => {
    observer.current = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) renderPage(Number((e.target as HTMLElement).dataset.page));
      },
      { root: scroller.current, rootMargin: '800px 0px' },
    );
    for (const c of Array.from(pagesEl.current?.children || [])) observer.current.observe(c);
    return () => observer.current?.disconnect();
  }, [renderPage]);

  const fitScale = useCallback(() => {
    const w = scroller.current?.clientWidth || 800;
    const maxW = Math.max(...sizes.current.map((s) => s.w), 1);
    return Math.max(0.25, Math.min(4, (w - 54) / maxW)); // padding, border and print shadow
  }, []);

  const rerenderVisible = useCallback(() => {
    const sc = scroller.current;
    if (!sc || !pagesEl.current) return;
    const top = sc.scrollTop - 800;
    const bottom = sc.scrollTop + sc.clientHeight + 800;
    Array.from(pagesEl.current.children).forEach((c, idx) => {
      const d = c as HTMLDivElement;
      if (d.offsetTop + d.offsetHeight >= top && d.offsetTop <= bottom) renderPage(idx + 1);
    });
  }, [renderPage]);

  // Load a new PDF, keeping the scroll position (recompiles feel seamless).
  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    (async () => {
      const task = pdfjs.getDocument({ data: data.slice(), isEvalSupported: false });
      const doc = await task.promise;
      if (cancelled) { doc.destroy(); return; }
      const newSizes: { w: number; h: number }[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const vp = (await doc.getPage(i)).getViewport({ scale: 1 });
        newSizes.push({ w: vp.width, h: vp.height });
      }
      if (cancelled) { doc.destroy(); return; }
      const old = docRef.current;
      docRef.current = doc;
      docVersion.current++;
      sizes.current = newSizes;
      setNumPages(doc.numPages);
      if (fit) {
        const s = fitScale();
        scaleRef.current = s;
        setScale(s);
      }
      layout();
      rerenderVisible();
      setTimeout(() => old?.destroy(), 2000);
    })().catch((e) => console.error('PDF load failed', e));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Re-layout on zoom, keeping the same relative position.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || !sizes.current.length) return;
    const ratio = sc.scrollTop / Math.max(1, sc.scrollHeight);
    layout();
    sc.scrollTop = ratio * sc.scrollHeight;
    rerenderVisible();
    localStorage.setItem('texforge-pdf-scale', String(scale));
  }, [scale, layout, rerenderVisible]);

  // Fit-to-width follows the pane size.
  useEffect(() => {
    localStorage.setItem('texforge-pdf-fit', fit ? '1' : '0');
    if (!fit || !scroller.current) return;
    const ro = new ResizeObserver(() => {
      if (!sizes.current.length) return;
      const s = fitScale();
      if (Math.abs(s - scaleRef.current) > 0.01) setScale(s);
    });
    ro.observe(scroller.current);
    return () => ro.disconnect();
  }, [fit, fitScale]);

  const onScroll = () => {
    const sc = scroller.current;
    if (!sc || !pagesEl.current) return;
    const mid = sc.scrollTop + sc.clientHeight / 3;
    const children = Array.from(pagesEl.current.children) as HTMLDivElement[];
    const idx = children.findIndex((c) => c.offsetTop + c.offsetHeight > mid);
    const p = idx >= 0 ? idx + 1 : children.length;
    if (p !== page) { setPage(p); setPageInput(String(p)); }
  };

  const goToPage = (p: number) => {
    const div = pagesEl.current?.children[p - 1] as HTMLDivElement | undefined;
    if (div && scroller.current) scroller.current.scrollTo({ top: div.offsetTop - 8, behavior: 'smooth' });
  };

  useImperativeHandle(ref, () => ({
    scrollToPosition(p, y) {
      const div = pagesEl.current?.children[p - 1] as HTMLDivElement | undefined;
      const sc = scroller.current;
      if (!div || !sc) return;
      const top = div.offsetTop + y * scaleRef.current;
      sc.scrollTo({ top: top - sc.clientHeight / 3, behavior: 'smooth' });
      const marker = document.createElement('div');
      marker.className = 'pdf-marker';
      marker.style.top = `${y * scaleRef.current}px`;
      div.appendChild(marker);
      setTimeout(() => marker.remove(), 2100);
    },
  }));

  const onDbl = (e: React.MouseEvent) => {
    const div = (e.target as HTMLElement).closest('.pdf-page') as HTMLDivElement | null;
    if (!div || !onDoubleClick) return;
    const r = div.getBoundingClientRect();
    onDoubleClick(Number(div.dataset.page), (e.clientX - r.left) / scaleRef.current, (e.clientY - r.top) / scaleRef.current);
  };

  const zoom = (f: number) => { setFit(false); setScale((s) => Math.max(0.25, Math.min(5, +(s * f).toFixed(3)))); };

  const download = () => {
    if (!data) return;
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="flex h-full flex-col bg-desk dark:bg-[#0c0c0d]">
      <div className="tf-runhead !gap-0.5 !pl-3 !pr-1 text-sm">
        <span className="tf-eyebrow mr-2">Output</span>
        {onSyncFromEditor && <IconButton title="Show the editor cursor in the PDF (Ctrl+Alt+J)" onClick={onSyncFromEditor}><Icon name="target" /></IconButton>}
        <span className="mx-1 h-4 w-px bg-slate-300 dark:bg-slate-700" />
        <IconButton title="Zoom out" onClick={() => zoom(1 / 1.15)} disabled={!numPages}><Icon name="zoomOut" /></IconButton>
        <span className="w-11 text-center text-[12px] font-semibold tabular-nums text-slate-600 dark:text-slate-400">{Math.round(scale * 100)}%</span>
        <IconButton title="Zoom in" onClick={() => zoom(1.15)} disabled={!numPages}><Icon name="zoomIn" /></IconButton>
        <IconButton title="Fit to width" onClick={() => { setFit(true); setScale(fitScale()); }} active={fit} disabled={!numPages}><Icon name="fitWidth" /></IconButton>
        <div className="mx-auto flex items-center gap-1.5 text-[12px] text-slate-600 dark:text-slate-400">
          <span className="tf-eyebrow !text-[9px]">Page</span>
          <input
            aria-label="Page number"
            className="h-7 w-10 border-0 border-b-2 border-slate-300 bg-slate-50 text-center font-semibold tabular-nums outline-none focus:border-unam-red dark:border-slate-700 dark:bg-slate-950"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => { if (e.key === 'Enter') goToPage(Math.min(numPages, Math.max(1, Number(pageInput) || 1))); }}
            disabled={!numPages}
          />
          <span>/ {numPages || '–'}</span>
        </div>
        <IconButton title="Download PDF" onClick={download} disabled={!data}><Icon name="download" /><span className="font-semibold">PDF</span></IconButton>
      </div>
      <div ref={scroller} className="relative flex-1 overflow-auto px-5 py-6" onScroll={onScroll} onDoubleClick={onDbl}>
        {!data && (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-slate-600 dark:text-slate-400">
            {emptyMessage || 'Compile to see your PDF.'}
          </div>
        )}
        <div ref={pagesEl} title={onDoubleClick ? 'Double-click to jump to the source' : undefined} />
      </div>
    </div>
  );
});

export default PdfViewer;
