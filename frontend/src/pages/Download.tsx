import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GITHUB_REPO } from '../lib/firebase';
import { AppTitle, Button, Spinner, UnamLogo } from '../components/ui';

interface Asset {
  name: string;
  browser_download_url: string;
  size: number;
}

const ARCHES = [
  { id: 'x64', title: 'Windows x64', subtitle: 'Intel and AMD PCs', match: /x64/i },
  { id: 'arm64', title: 'Windows ARM64', subtitle: 'Snapdragon X and other ARM PCs', match: /arm64|aarch64/i },
];

export default function Download() {
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [tag, setTag] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rel) => {
        setAssets(rel.assets || []);
        setTag(rel.tag_name || '');
      })
      .catch(() => setFailed(true));
  }, []);

  const isArm = /arm|aarch64/i.test((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgent);
  const releases = `https://github.com/${GITHUB_REPO}/releases/latest`;

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950">
      <header className="brand-rule bg-white dark:bg-slate-900"><div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-2">
        <Link to="/" className="flex items-center gap-3" aria-label="UNAM TeXForge home">
          <UnamLogo className="h-14" /> <AppTitle />
        </Link>
        <Link to="/" className="text-sm font-medium text-brand-700 dark:text-brand-500">Open the web app →</Link>
      </div></header>
      <main className="mx-auto max-w-5xl px-6 pb-16 pt-8">
        <h1 className="text-3xl font-bold">Get UNAM TeXForge for Windows</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">
          Pick one of two ways: install the web app straight from your browser, or download a native installer.
          {tag && <> Latest release: <strong>{tag}</strong>.</>}
        </p>

        <section className="mt-8 rounded-2xl border border-brand-500 bg-brand-50 p-6 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">Option 1: Install from the browser (all PCs)</h2>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
            Open UNAM TeXForge in Microsoft Edge or Google Chrome, then click the <strong>Install</strong> icon in the address bar
            (or <em>Menu → Apps → Install UNAM TeXForge</em>). It runs natively on both x64 and ARM64 and updates itself.
          </p>
        </section>

        <h2 className="mt-10 text-lg font-semibold">Option 2: Native desktop installers</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {ARCHES.map((a) => {
            const list = (assets || []).filter((x) => a.match.test(x.name) && /\.(msi|exe)$/i.test(x.name));
            const recommended = (a.id === 'arm64') === isArm;
            return (
              <div key={a.id} className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">{a.title}</h3>
                    <p className="text-sm text-slate-500">{a.subtitle}</p>
                  </div>
                  {recommended && <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-800">Your PC</span>}
                </div>
                <div className="mt-4 flex flex-col gap-2">
                  {assets === null && !failed && <Spinner />}
                  {list.map((x) => (
                    <a key={x.name} href={x.browser_download_url}>
                      <Button variant={/\.exe$/i.test(x.name) ? 'primary' : 'secondary'} className="w-full justify-between">
                        <span>{/\.msi$/i.test(x.name) ? 'MSI installer' : 'Setup (.exe)'}</span>
                        <span className="text-xs opacity-80">{(x.size / 1048576).toFixed(1)} MB</span>
                      </Button>
                    </a>
                  ))}
                  {(failed || (assets && !list.length)) && (
                    <a href={releases} target="_blank" rel="noreferrer">
                      <Button className="w-full">See all releases on GitHub</Button>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-6 text-sm text-slate-500">
          The installers aren't code-signed yet. If Windows SmartScreen warns you, choose <em>More info → Run anyway</em>.
          The desktop app needs WebView2, which ships with Windows 11. Like the web app, it compiles on your own PC.
        </p>
      </main>
    </div>
  );
}
