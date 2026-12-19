import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isDesktopApp } from '../lib/firebase';
import { Button, Icon } from './ui';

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
    <div className="tf-print fixed bottom-5 right-5 z-40 w-[23rem] border-t-4 border-unam-red bg-white p-5 dark:bg-slate-900">
      <div className="flex gap-4">
        <img src="/icons/unam-192.png" alt="" className="h-11 w-11" />
        <div className="text-sm">
          <p className="tf-eyebrow !text-[9.5px]">Install</p>
          <p className="mt-0.5 font-display font-bold">UNAM TeXForge on this PC</p>
          <p className="mt-1 text-[13px] leading-snug text-slate-600 dark:text-slate-400">
            Opens in its own window from the Start menu. Works on Windows x64 and ARM64. Prefer a native installer?{' '}
            <Link to="/download" className="tf-link font-semibold text-ink underline decoration-unam-yellow dark:text-white">Download it</Link>.
          </p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-end gap-3">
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
          <Icon name="download" /> Install app
        </Button>
      </div>
    </div>
  );
}
