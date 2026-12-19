import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { signInWithGoogle } from '../lib/firebase';
import { useSession } from '../lib/session';
import { AppTitle, Icon, Spinner, UnamLogo, Wordmark } from '../components/ui';

/** The feature list, set as a table of contents. */
const CONTENTS: [string, string, string][] = [
  ['TeX Live 2026, in your browser', 'TikZ · PGFPlots · biblatex', 'Thousands of packages, plus your own .cls and .sty files.'],
  ['Three engines, every tool', 'pdf · Xe · Lua', 'BibTeX, Biber and makeindex run by themselves, rerunning until references settle.'],
  ['No queue, no timeout, no limit', 'Runs locally', 'Your own computer does the compiling, so documents of any length are fine.'],
  ['A proper writing desk', 'Editor · PDF · SyncTeX', 'File tree, autocomplete, live PDF and an error log written in plain English.'],
  ['Written together', 'Editor · Viewer', 'Invite colleagues by email or share a link.'],
  ['On every Windows PC', 'x64 · ARM64', 'Install it as an app, or use the native installers.'],
];

export default function Login() {
  const { user, loading } = useSession();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const next = params.get('next') || '/';

  if (!loading && user) return <Navigate to={next} replace />;

  const go = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError((e as Error).message || 'Sign-in failed');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full bg-white dark:bg-slate-950">
      <header className="tf-masthead">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <UnamLogo className="h-16" />
            <AppTitle />
          </div>
          <nav className="flex items-center gap-6 text-[13px] font-semibold">
            <Link to="/download" className="tf-link">Desktop app</Link>
            <a href="https://github.com/fmsabisai/texforge" target="_blank" rel="noreferrer" className="tf-link hidden sm:inline">Source</a>
          </nav>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-14 px-6 pb-12 pt-12 lg:grid-cols-[1.25fr_1fr] lg:pt-16">
        {/* Title page */}
        <section>
          <p className="tf-eyebrow">University of Namibia &nbsp;·&nbsp; Volume 1 &nbsp;·&nbsp; 2026</p>
          <h1 className="mt-5 text-5xl font-bold leading-[1.02] sm:text-6xl lg:text-7xl">
            Write LaTeX
            <br />
            <span className="tf-marker">without limits.</span>
          </h1>
          <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-slate-700 dark:text-slate-300">
            <Wordmark className="text-[17px]" /> is the free, open LaTeX studio for UNAM students, staff and researchers.
            Projects live in the cloud; TeX Live typesets them right here in your browser.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-5">
            <button
              onClick={go}
              disabled={busy || loading}
              className="group inline-flex h-14 items-stretch bg-unam-red text-white transition-colors hover:bg-unam-red-dark disabled:opacity-60"
            >
              <span className="flex w-14 items-center justify-center bg-white/95 ring-1 ring-inset ring-unam-red">
                {busy ? <Spinner className="h-5 w-5" /> : <GoogleIcon />}
              </span>
              <span className="flex items-center gap-3 px-6 text-[15px] font-semibold">
                Sign in with Google
                <Icon name="arrowRight" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
            <p className="max-w-[14rem] text-[13px] leading-snug text-slate-500">Any Google account works. Free, with no limits on projects.</p>
          </div>
          {error && <p className="mt-5 border-l-4 border-unam-red bg-slate-50 px-4 py-3 text-sm text-unam-red-dark dark:bg-slate-900 dark:text-white">{error}</p>}

          {/* Contents */}
          <div className="mt-14">
            <div className="flex items-baseline justify-between border-b-2 border-ink pb-2 dark:border-slate-200">
              <h2 className="text-lg font-bold">Contents</h2>
              <span className="tf-eyebrow">§</span>
            </div>
            <ol>
              {CONTENTS.map(([title, tag, desc], i) => (
                <li key={title} className="group border-b border-slate-200 py-3 dark:border-slate-800">
                  <div className="flex items-baseline gap-3">
                    <span className="w-6 font-display text-sm font-bold tabular-nums text-unam-red">{i + 1}</span>
                    <span className="font-semibold">{title}</span>
                    <span className="tf-leader" aria-hidden />
                    <span className="tf-eyebrow whitespace-nowrap !tracking-[.12em]">{tag}</span>
                  </div>
                  <p className="ml-9 mt-0.5 text-[13px] text-slate-500">{desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Proof sheet */}
        <aside className="relative hidden lg:block" aria-hidden>
          <div className="sticky top-10">
            <ProofSheet />
          </div>
        </aside>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-baseline gap-x-6 gap-y-1 px-6 py-5 text-xs text-slate-500">
          <span className="tf-eyebrow">Colophon</span>
          <span>Set in Century Gothic. Typeset by TeX Live 2026, running in your browser.</span>
          <span>The UNAM name and logo belong to the University of Namibia.</span>
          <span>MIT licensed.</span>
        </div>
      </footer>
    </div>
  );
}

/** A typeset A4 page, drawn in HTML, with a "compiled" stamp. */
function ProofSheet() {
  const line = (w: string) => <div className="h-[5px] bg-slate-200 dark:bg-slate-300" style={{ width: w }} />;
  return (
    <div className="relative">
      <div className="absolute -right-3 -top-3 h-full w-full border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-900" />
      <div className="tf-sheet tf-print relative aspect-[1/1.414] w-full px-[11%] py-[10%] text-ink">
        <div className="flex items-center justify-between">
          <img src="/brand/unam-logo-vertical.png" alt="" className="h-12" />
          <span className="tf-eyebrow !text-[8px]">Faculty of Science</span>
        </div>
        <div className="mt-6 text-center">
          <p className="font-display text-[19px] font-bold leading-tight">On the Typesetting of Ideas</p>
          <p className="mt-1.5 text-[10px] text-slate-500">A. Student &nbsp;·&nbsp; Supervisor: Dr. N. Namib</p>
        </div>
        <div className="mx-auto mt-5 w-[82%] space-y-1.5">
          <p className="text-center text-[8.5px] font-bold uppercase tracking-[.2em]">Abstract</p>
          {line('100%')}{line('96%')}{line('70%')}
        </div>
        <p className="mt-6 text-[11px] font-bold"><span className="text-unam-red">1</span>&nbsp;&nbsp;Introduction</p>
        <div className="mt-2 space-y-1.5">{line('100%')}{line('98%')}{line('100%')}{line('62%')}</div>
        <p className="my-4 text-center text-[13px] italic">
          e<sup>iπ</sup> + 1 = 0 <span className="float-right not-italic text-[10px] text-slate-500">(1)</span>
        </p>
        <div className="space-y-1.5">{line('100%')}{line('94%')}{line('100%')}{line('40%')}</div>
        <p className="mt-5 text-[11px] font-bold"><span className="text-unam-red">2</span>&nbsp;&nbsp;Method</p>
        <div className="mt-2 grid grid-cols-[1fr_38%] gap-3">
          <div className="space-y-1.5">{line('100%')}{line('100%')}{line('86%')}{line('100%')}</div>
          <div className="border border-slate-300 p-1.5">
            <svg viewBox="0 0 60 34" className="h-full w-full">
              <path d="M2 32 L14 22 L26 25 L38 12 L50 8 L58 3" fill="none" stroke="#e11b22" strokeWidth="1.5" />
              <path d="M2 32 L58 32 M2 32 L2 2" stroke="#6d6f71" strokeWidth=".6" />
            </svg>
          </div>
        </div>
        <p className="absolute bottom-[5%] left-0 right-0 text-center text-[9px] text-slate-400">1</p>
        <div className="tf-stamp absolute bottom-[14%] right-[8%] bg-white/85 px-3 py-1.5 text-center text-[11px] leading-tight">
          Compiled
          <span className="block text-[9px] tracking-[.12em]">3.2 s · 0 errors</span>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-6 w-6" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
