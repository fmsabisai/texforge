import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ── Icons: one consistent 1.6px line set (replaces emoji) ─────────────────── */
const PATHS = {
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4',
  download: 'M12 4v12m0 0-5-5m5 5 5-5M4 20h16',
  share: 'M16 8a3 3 0 1 0-3-3M8 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM10.6 13.5l2.8 1.8m0-6.6-2.8 1.8',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.3 7.3 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.3 7.3 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.3 7.3 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.3 7.3 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  monitor: 'M3 4h18v12H3zM8 20h8m-4-4v4',
  close: 'M6 6l12 12M18 6 6 18',
  pencil: 'M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  play: 'M7 4.5v15L19.5 12 7 4.5Z',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  fileTex: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6m-3 0v5',
  folder: 'M3 6h6l2 2h10v11H3z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4Zm0 13a3 3 0 0 1 3-3h11',
  puzzle: 'M10 4h4v3a1.5 1.5 0 1 0 3 0V4h3v6h-3a1.5 1.5 0 1 0 0 3h3v7h-6v-3a1.5 1.5 0 1 0-3 0v3H4v-6h3a1.5 1.5 0 1 0 0-3H4V4h6',
  type: 'M5 6V4h14v2M12 4v16m-3 0h6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  chevronRight: 'm9 6 6 6-6 6',
  chevronDown: 'm6 9 6 6 6-6',
  zoomIn: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5M11 8v6M8 11h6',
  zoomOut: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5M8 11h6',
  fitWidth: 'M3 5v14M21 5v14M7 12h10m-10 0 3-3m-3 3 3 3m7-3-3-3m3 3-3 3',
  target: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-4a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v3m0 14v3M2 12h3m14 0h3',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  listOrdered: 'M10 6h10M10 12h10M10 18h10M4 5l1-1v4M3.5 14h2l-2 2h2M3.5 20h2v-2h-1',
  sigma: 'M18 5H6l6 7-6 7h12',
  table: 'M3 5h18v14H3zM3 10h18M3 15h18M10 5v14',
  quote: 'M7 17c-2 0-3-1.5-3-3.5C4 10 6 7.5 9 7M17 17c-2 0-3-1.5-3-3.5C14 10 16 7.5 19 7',
  hash: 'M5 9h15M4 15h15M10 3 8 21m8-18-2 18',
  footnote: 'M4 18V8l5 7 5-7v10M17 4h3l-2 3a1.5 1.5 0 1 1-1.5 2',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  comment: 'M7 18 17 6M7.5 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm9 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  log: 'M4 5h16v14H4zM8 10l2 2-2 2m4 0h4',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  alert: 'M12 4 2.5 20h19L12 4Zm0 6v4.5m0 3h.01',
  arrowRight: 'M5 12h14m-5-5 5 5-5 5',
  external: 'M14 4h6v6m0-6-9 9M18 14v6H4V6h6',
  logOut: 'M15 4h5v16h-5M10 8l-4 4 4 4M6 12h11',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  zip: 'M6 3h8l4 4v14H6zM11 3v2m0 2v2m0 2v2m-1 2h2v3h-2z',
  windows: 'M3 5.5 10.5 4.5v7H3zM12.5 4.2 21 3v8.5h-8.5zM3 12.5h7.5v7L3 18.5zM12.5 12.5H21V21l-8.5-1.2z',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = 'h-4 w-4', strokeWidth = 1.6 }: { name: IconName; className?: string; strokeWidth?: number }) {
  const solid = name === 'play' || name === 'windows';
  return (
    <svg viewBox="0 0 24 24" className={cx('shrink-0', className)} fill={solid ? 'currentColor' : 'none'} stroke={solid ? 'none' : 'currentColor'} strokeWidth={strokeWidth} strokeLinecap="square" strokeLinejoin="miter" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={cx('animate-spin text-unam-red', className)} viewBox="0 0 24 24" fill="none" aria-label="Loading">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".2" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

/* ── Buttons ───────────────────────────────────────────────────────────────── */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-unam-red text-white hover:bg-unam-red-dark disabled:hover:bg-unam-red',
  secondary:
    'border border-ink bg-white text-ink hover:bg-ink hover:text-white dark:border-slate-300 dark:bg-transparent dark:text-slate-100 dark:hover:bg-white dark:hover:text-ink',
  ghost: 'tf-link text-slate-700 hover:text-ink dark:text-slate-300 dark:hover:text-white',
  danger: 'border border-unam-red bg-white text-unam-red hover:bg-unam-red hover:text-white dark:bg-transparent',
};

export function Button({
  variant = 'secondary',
  className,
  size = 'md',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <button
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-8 px-3 text-[12.5px]' : size === 'lg' ? 'h-12 px-6 text-[15px]' : 'h-9 px-4 text-[13px]',
        variant === 'ghost' && 'px-1.5',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    />
  );
}

/** Square tool button: an icon, optionally with a short label. */
export function IconButton({ title, className, active, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { title: string; active?: boolean }) {
  return (
    <button
      title={title}
      aria-label={title}
      className={cx(
        'relative inline-flex h-8 min-w-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-1.5 text-[12.5px] text-slate-700 transition-colors',
        'hover:bg-slate-100 hover:text-ink disabled:pointer-events-none disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
        'after:absolute after:inset-x-1.5 after:bottom-0.5 after:h-0.5 after:bg-unam-yellow after:opacity-0 hover:after:opacity-100',
        active && 'bg-slate-100 text-ink after:opacity-100 dark:bg-slate-800 dark:text-white',
        className,
      )}
      {...rest}
    />
  );
}

/* ── Modal: a sheet with a red spine and an offset print shadow ────────────── */
export function Modal({
  open,
  title,
  eyebrow,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cx(
          'tf-print flex max-h-[90vh] w-full flex-col overflow-hidden border-t-4 border-unam-red bg-white dark:bg-slate-900',
          wide ? 'max-w-5xl' : 'max-w-lg',
        )}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-3 pt-5">
          <div>
            <p className="tf-eyebrow">{eyebrow || 'UNAM TeXForge'}</p>
            <h2 className="mt-1 text-xl font-bold">{title}</h2>
          </div>
          <IconButton title="Close" onClick={onClose}><Icon name="close" /></IconButton>
        </div>
        <div className="mx-6 border-t border-ink dark:border-slate-300" />
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-950">{footer}</div>}
      </div>
    </div>
  );
}

/* ── Form fields: paper-form style, labelled in small caps ─────────────────── */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="mb-4 block">
      <span className="tf-eyebrow mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full border-0 border-b-2 border-slate-300 bg-slate-50 px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-slate-400 focus:border-unam-red focus:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-unam-yellow';

/* ── Brand ─────────────────────────────────────────────────────────────────── */
/** Official UNAM primary lock-up: unaltered, on a white field with clear space (UNAM Brand Style Guide). */
export function UnamLogo({ className = 'h-14' }: { className?: string }) {
  return (
    <span className={cx('unam-logo', className)}>
      <img src="/brand/unam-logo-vertical.png" alt="University of Namibia" width={354} height={388} />
    </span>
  );
}

/** "TeXForge" set like the TeX logo (lowered E), TeX in UNAM red. */
export function Wordmark({ className = 'text-xl' }: { className?: string }) {
  return (
    <span className={cx('font-display font-bold leading-none tracking-tight text-ink dark:text-white', className)} aria-label="TeXForge">
      <span className="text-unam-red" aria-hidden>
        T<span className="relative inline-block" style={{ top: '0.22em', marginLeft: '-0.12em', marginRight: '-0.08em' }}>E</span>X
      </span>
      <span aria-hidden>Forge</span>
    </span>
  );
}

/** Product name beside the UNAM logo, separated by a hairline. */
export function AppTitle({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="h-9 w-px bg-slate-300 dark:bg-slate-700" aria-hidden />
      <span className="flex flex-col gap-1">
        <Wordmark className={compact ? 'text-lg' : 'text-xl'} />
        {!compact && <span className="tf-eyebrow !text-[9.5px]">UNAM LaTeX Studio</span>}
      </span>
    </span>
  );
}

export function Avatar({ src, name, className = 'h-8 w-8' }: { src?: string | null; name?: string | null; className?: string }) {
  if (src) return <img src={src} alt={name || ''} referrerPolicy="no-referrer" className={cx('object-cover ring-1 ring-ink/20', className)} />;
  return (
    <span className={cx('inline-flex items-center justify-center bg-ink font-display text-sm font-bold text-unam-yellow', className)}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Keyboard key cap. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="border border-current/30 px-1 font-sans text-[10px] font-semibold opacity-80">{children}</kbd>;
}

let toastTimer: number | undefined;
export function toast(message: string, kind: 'info' | 'error' = 'info') {
  let el = document.getElementById('tf-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tf-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.className = cx(
    'tf-print fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 border-l-4 bg-ink px-5 py-3 text-sm font-semibold text-white',
    kind === 'error' ? 'border-unam-red' : 'border-unam-yellow',
  );
  el.textContent = message;
  el.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el && (el.style.display = 'none'), 3500);
}
