import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GITHUB_REPO } from '../lib/firebase';
import { AppTitle, cx, Icon, Spinner, UnamLogo, Wordmark } from '../components/ui';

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

  const rows = ARCHES.flatMap((a) =>
    (assets || [])
      .filter((x) => a.match.test(x.name) && /\.(msi|exe)$/i.test(x.name))
      .sort((x, y) => Number(/\.msi$/i.test(x.name)) - Number(/\.msi$/i.test(y.name)))
      .map((x) => ({ arch: a, asset: x, recommended: (a.id === 'arm64') === isArm })),
  );

  return (
    <div className="min-h-full bg-white dark:bg-slate-950">
      <header className="tf-masthead">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-2.5">
          <Link to="/" className="flex items-center gap-3" aria-label="UNAM TeXForge home">
            <UnamLogo className="h-14" /> <AppTitle />
          </Link>
          <Link to="/" className="tf-link inline-flex items-center gap-1.5 text-[13px] font-semibold">Open the web app <Icon name="arrowRight" className="h-3.5 w-3.5" /></Link>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 pb-20 pt-12">
        <p className="tf-eyebrow">Distribution {tag && <>· Release {tag}</>}</p>
        <h1 className="mt-3 text-5xl font-bold leading-tight">
          <Wordmark className="text-5xl" /> <span className="tf-marker">for Windows</span>
        </h1>
        <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-slate-700 dark:text-slate-300">
          Two editions, one studio. Install it from your browser in a click, or download a native installer for x64 and ARM64 PCs.
        </p>

        <section className="mt-14 grid gap-6 border-t-2 border-ink pt-6 md:grid-cols-[180px_1fr] dark:border-slate-200">
          <div>
            <p className="font-display text-5xl font-bold text-unam-red">§1</p>
            <p className="tf-eyebrow mt-2">Recommended</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Install from the browser</h2>
            <p className="mt-2 max-w-2xl text-slate-700 dark:text-slate-300">
              Open UNAM TeXForge in Microsoft Edge or Google Chrome and click <span className="tf-marker font-semibold">Install</span> in the address bar,
              or choose <em>Menu → Apps → Install UNAM TeXForge</em>. It runs natively on x64 and ARM64, and updates itself.
            </p>
          </div>
        </section>

        <section className="mt-14 grid gap-6 border-t-2 border-ink pt-6 md:grid-cols-[180px_1fr] dark:border-slate-200">
          <div>
            <p className="font-display text-5xl font-bold text-unam-red">§2</p>
            <p className="tf-eyebrow mt-2">Native installers</p>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Download the desktop app</h2>
            {assets === null && !failed && <div className="mt-6"><Spinner className="h-6 w-6" /></div>}
            {rows.length > 0 && (
              <table className="tf-booktabs mt-5 text-sm">
                <thead>
                  <tr className="text-left">
                    <th className="tf-eyebrow py-2 !text-ink dark:!text-slate-200">Architecture</th>
                    <th className="tf-eyebrow py-2 !text-ink dark:!text-slate-200">Package</th>
                    <th className="tf-eyebrow py-2 text-right !text-ink dark:!text-slate-200">Size</th>
                    <th className="py-2"><span className="sr-only">Download</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ arch, asset, recommended }) => (
                    <tr key={asset.name}>
                      <td className="py-3.5 pr-4">
                        <span className="font-display font-bold">{arch.title}</span>
                        {recommended && <span className="ml-2 bg-unam-yellow px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[.15em] text-ink">Your PC</span>}
                        <span className="block text-xs text-slate-500">{arch.subtitle}</span>
                      </td>
                      <td className="py-3.5 pr-4">{/\.msi$/i.test(asset.name) ? 'MSI installer' : 'Setup (.exe)'}<span className="block font-mono text-[11px] text-slate-400">{asset.name}</span></td>
                      <td className="py-3.5 pr-4 text-right tabular-nums text-slate-600 dark:text-slate-400">{(asset.size / 1048576).toFixed(1)} MB</td>
                      <td className="py-3.5 text-right">
                        <a href={asset.browser_download_url} className={cx('inline-flex h-9 items-center gap-2 px-4 text-[13px] font-semibold transition-colors', recommended && /\.exe$/i.test(asset.name) ? 'bg-unam-red text-white hover:bg-unam-red-dark' : 'border border-ink hover:bg-ink hover:text-white dark:border-slate-300 dark:hover:bg-white dark:hover:text-ink')}>
                          <Icon name="download" /> Download
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {(failed || (assets && !rows.length)) && (
              <a href={releases} target="_blank" rel="noreferrer" className="mt-5 inline-flex h-9 items-center gap-2 border border-ink px-4 text-[13px] font-semibold hover:bg-ink hover:text-white">
                See all releases on GitHub <Icon name="external" />
              </a>
            )}
            <p className="mt-5 border-l-2 border-unam-yellow pl-3 text-[13px] leading-relaxed text-slate-600 dark:text-slate-400">
              <span className="tf-eyebrow mr-1.5 !text-[9px] !text-ink dark:!text-white">Note</span>
              The installers aren't code-signed yet. If Windows SmartScreen warns you, choose <em>More info → Run anyway</em>. The desktop app
              needs WebView2, which ships with Windows 11. Like the web app, it compiles on your own PC.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
