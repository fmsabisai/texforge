import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isDesktopApp } from '../lib/firebase';
import { Button } from './ui';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** "Install TeXForge" banner for Chromium browsers (Edge/Chrome on Windows). */
export default function InstallBanner() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(() => localStorage.getItem('texforge-install-dismissed') === '1');

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', h);
    const done = () => setEvt(null);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', h);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  if (!evt || hidden || isDesktopApp || matchMedia('(display-mode: standalone)').matches) return null;

  const dismiss = () => {
    localStorage.setItem('texforge-install-dismissed', '1');
    setHidden(true);
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[22rem] rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
      <div className="flex gap-3">
        <img src="/icons/icon-192.png" alt="" className="h-10 w-10 rounded-lg" />
        <div className="text-sm">
          <p className="font-semibold">Install UNAM TeXForge on this PC</p>
          <p className="mt-0.5 text-slate-600 dark:text-slate-400">
            Opens in its own window from the Start menu. Works on Windows x64 and ARM64. Prefer a native installer?{' '}
            <Link to="/download" className="text-brand-700 underline dark:text-brand-500">Download it</Link>.
          </p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={dismiss}>Not now</Button>
        <Button
          size="sm"
          variant="primary"
          onClick={async () => {
            await evt.prompt();
            await evt.userChoice;
            setEvt(null);
          }}
        >
          Install app
        </Button>
      </div>
    </div>
  );
}
