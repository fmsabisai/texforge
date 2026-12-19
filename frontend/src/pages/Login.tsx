import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { signInWithGoogle } from '../lib/firebase';
import { useSession } from '../lib/session';
import { AppTitle, Button, Spinner, UnamLogo } from '../components/ui';

const FEATURES = [
  ['TeX Live 2026 in your browser', 'TikZ, PGFPlots, biblatex, beamer, tcolorbox and thousands more packages, plus your own .cls/.sty files.'],
  ['pdfLaTeX · XeLaTeX · LuaLaTeX', 'BibTeX, Biber and makeindex run automatically, rerunning as often as needed.'],
  ['No limits, no server', 'Compiles run on your own computer, so there is no queue, no timeout and no page limit.'],
  ['Overleaf-style editor', 'File tree, smart autocomplete, live PDF, SyncTeX, readable error log.'],
  ['Share & collaborate', 'Invite by email or link, as editor or viewer.'],
  ['Install on Windows', 'Install as an app, or get native x64 and ARM64 (Snapdragon X) installers.'],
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
      <header className="brand-rule bg-white dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-3">
            <UnamLogo className="h-20" />
            <AppTitle />
          </div>
          <Link to="/download" className="text-sm font-medium text-slate-600 hover:text-brand-700 dark:text-slate-300">
            Desktop app
          </Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-16 pt-8 lg:grid-cols-2">
        <section>
          <p className="font-tagline text-sm font-semibold uppercase tracking-[0.2em] text-slate-500">University of Namibia</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
            Write LaTeX <span className="text-brand-700">without limits</span>.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-600 dark:text-slate-400">
            UNAM TeXForge is a free, open-source LaTeX studio for UNAM students, staff and researchers. Your
            projects sync to the cloud, and TeX Live compiles your document right inside your browser.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button variant="primary" className="h-11 px-5 text-base" onClick={go} disabled={busy || loading}>
              {busy ? <Spinner className="h-4 w-4 text-white" /> : <GoogleIcon />}
              Sign in with Google
            </Button>
            <span className="text-sm text-slate-500">Any Google account works, and it's free.</span>
          </div>
          {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
        </section>
        <section className="grid gap-3 sm:grid-cols-2">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="rounded-xl border border-slate-200 border-t-4 border-t-brand-500 bg-white p-4 dark:border-slate-800 dark:border-t-brand-500 dark:bg-slate-900">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{d}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="pb-6 text-center text-xs text-slate-500">
        The UNAM name and logo belong to the University of Namibia · MIT licensed ·{' '}
        <a className="underline" href="https://github.com/fmsabisai/texforge" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </footer>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 rounded-full bg-white p-0.5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
