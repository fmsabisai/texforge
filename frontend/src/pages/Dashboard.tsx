import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signOut } from '../lib/firebase';
import { useSession } from '../lib/session';
import {
  acceptInvite,
  createProject,
  declineInvite,
  deleteProject,
  duplicateProject,
  readAllFiles,
  renameProject,
  watchProjects,
} from '../lib/projects';
import { TEMPLATES, type Template } from '../lib/templates';
import { filesFromZip, zipFromFiles, downloadBlob, safeFileName } from '../lib/zip';
import type { Project } from '../lib/types';
import { AppTitle, Avatar, Button, cx, Field, Icon, IconButton, inputCls, Modal, Spinner, toast, UnamLogo } from '../components/ui';
import ThemeToggle from '../components/ThemeToggle';

const ENGINE_LABEL: Record<string, string> = { pdflatex: 'pdfLaTeX', xelatex: 'XeLaTeX', lualatex: 'LuaLaTeX' };

function ago(d?: Date) {
  if (!d) return '—';
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Dashboard() {
  const { user } = useSession();
  const nav = useNavigate();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [search, setSearch] = useState('');
  const [gallery, setGallery] = useState(false);
  const [busy, setBusy] = useState('');
  const [renaming, setRenaming] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [loadError, setLoadError] = useState('');
  const zipInput = useRef<HTMLInputElement>(null);

  useEffect(() => (user ? watchProjects(user, setProjects, (e) => setLoadError(e.message)) : undefined), [user]);

  const email = (user?.email || '').toLowerCase();
  const invites = (projects || []).filter((p) => p.inviteEmails?.includes(email) && p.ownerId !== user?.uid && !p.collaboratorIds.includes(user!.uid));
  const mine = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (projects || [])
      .filter((p) => p.ownerId === user?.uid || p.collaboratorIds.includes(user!.uid))
      .filter((p) => !q || p.title.toLowerCase().includes(q) || (p.ownerName || '').toLowerCase().includes(q));
  }, [projects, search, user]);

  if (!user) return null;

  const fromTemplate = async (t: Template, title: string) => {
    setBusy('Setting the first page…');
    try {
      const assets = await Promise.all(
        (t.assets || []).map(async (a) => {
          const r = await fetch(a.url);
          if (!r.ok) throw new Error(`Could not load template file ${a.path}`);
          return { path: a.path, data: new Uint8Array(await r.arrayBuffer()) };
        }),
      );
      const id = await createProject(user, title || t.name, [...t.files, ...assets], { mainFile: t.mainFile, engine: t.engine });
      nav(`/project/${id}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy('');
    }
  };

  const uploadZip = async (f: File) => {
    setBusy('Importing ZIP…');
    try {
      const files = await filesFromZip(f);
      if (!files.length) throw new Error('The ZIP file is empty.');
      const id = await createProject(user, f.name.replace(/\.zip$/i, ''), files);
      nav(`/project/${id}`);
    } catch (e) {
      toast(`Import failed: ${(e as Error).message}`, 'error');
    } finally {
      setBusy('');
    }
  };

  const exportZip = async (p: Project) => {
    setBusy('Preparing ZIP…');
    try {
      downloadBlob(await zipFromFiles(await readAllFiles(p.id)), `${safeFileName(p.title)}.zip`);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy('');
    }
  };

  const duplicate = async (p: Project) => {
    setBusy('Duplicating…');
    try {
      await duplicateProject(user, p);
      toast('Project duplicated');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy('');
    }
  };

  const total = (projects || []).filter((p) => p.ownerId === user.uid || p.collaboratorIds.includes(user.uid)).length;

  return (
    <div className="min-h-full bg-white dark:bg-slate-950">
      <header className="tf-masthead sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-2.5">
          <Link to="/" className="flex items-center gap-3" aria-label="UNAM TeXForge home">
            <UnamLogo className="h-14" />
            <span className="hidden sm:inline"><AppTitle /></span>
          </Link>
          <label className="relative ml-auto hidden w-full max-w-xs md:block">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className={inputCls + ' pl-9'} placeholder="Search the catalogue" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search projects" />
          </label>
          <div className="ml-auto flex items-center gap-1 md:ml-0">
            <Link to="/download" className="tf-link mr-3 hidden text-[13px] font-semibold lg:inline">Desktop app</Link>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-16 pt-10">
        {/* Page heading */}
        <div className="flex flex-wrap items-end gap-4">
          <div className="mr-auto">
            <p className="tf-eyebrow">§ Catalogue &nbsp;·&nbsp; {user.displayName || 'Your library'}</p>
            <h1 className="mt-2 text-4xl font-bold">
              Your projects <span className="font-sans text-2xl font-normal text-slate-400 tabular-nums">({total})</span>
            </h1>
          </div>
          <input ref={zipInput} type="file" accept=".zip" hidden onChange={(e) => e.target.files?.[0] && uploadZip(e.target.files[0])} />
          <Button onClick={() => zipInput.current?.click()}><Icon name="upload" /> Import ZIP</Button>
          <Button variant="primary" onClick={() => setGallery(true)}><Icon name="plus" /> New project</Button>
        </div>
        <label className="relative mt-5 block md:hidden">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + ' pl-9'} placeholder="Search the catalogue" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search projects" />
        </label>

        {invites.length > 0 && (
          <section className="mt-8 space-y-3">
            {invites.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-4 border-l-4 border-unam-yellow bg-slate-50 px-5 py-4 dark:bg-slate-900">
                <Icon name="mail" className="h-5 w-5 text-slate-500" />
                <div className="mr-auto text-sm">
                  <p className="tf-eyebrow">Invitation</p>
                  <p className="mt-0.5">
                    <strong>{p.ownerName || p.ownerEmail}</strong> invited you to <span className="tf-marker font-semibold">{p.title}</span> as {p.invites[email]}.
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => declineInvite(p, user).catch((e) => toast(e.message, 'error'))}>Decline</Button>
                <Button size="sm" variant="primary" onClick={() => acceptInvite(p, user).then(() => nav(`/project/${p.id}`)).catch((e) => toast(e.message, 'error'))}>
                  Accept <Icon name="arrowRight" className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </section>
        )}

        {loadError && <p className="mt-8 border-l-4 border-unam-red bg-slate-50 px-4 py-3 text-sm dark:bg-slate-900">{loadError}</p>}

        {projects === null ? (
          <div className="mt-20 flex justify-center"><Spinner className="h-8 w-8" /></div>
        ) : mine.length === 0 ? (
          <EmptyState onNew={() => setGallery(true)} searching={!!search} />
        ) : (
          <table className="tf-booktabs mt-8 text-sm">
            <thead>
              <tr className="text-left">
                <th className="tf-eyebrow w-14 py-2.5 pl-1 !text-ink dark:!text-slate-200">No.</th>
                <th className="tf-eyebrow py-2.5 !text-ink dark:!text-slate-200">Title</th>
                <th className="tf-eyebrow hidden py-2.5 !text-ink md:table-cell dark:!text-slate-200">Engine</th>
                <th className="tf-eyebrow hidden py-2.5 !text-ink md:table-cell dark:!text-slate-200">Owner</th>
                <th className="tf-eyebrow hidden py-2.5 !text-ink sm:table-cell dark:!text-slate-200">Modified</th>
                <th className="w-40 py-2.5"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {mine.map((p, i) => {
                const owner = p.ownerId === user.uid;
                const role = owner ? 'Owner' : p.collaboratorsMap[user.uid]?.role === 'editor' ? 'Editor' : 'Viewer';
                const when = p.updatedAt?.toDate ? p.updatedAt.toDate() : undefined;
                return (
                  <tr key={p.id} className="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-900">
                    <td className="py-4 pl-1 align-top font-display text-lg font-bold tabular-nums text-unam-red">{String(i + 1).padStart(2, '0')}</td>
                    <td className="py-4 pr-4 align-top">
                      <Link to={`/project/${p.id}`} className="font-display text-[17px] font-bold text-ink group-hover:underline group-hover:decoration-unam-yellow group-hover:decoration-[3px] group-hover:underline-offset-4 dark:text-white">
                        {p.title}
                      </Link>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono">{p.mainFile}</span>
                        {!owner && <span className="border border-slate-300 px-1.5 text-[10px] font-semibold uppercase tracking-wider dark:border-slate-700">{role}</span>}
                      </div>
                    </td>
                    <td className="hidden py-4 align-top md:table-cell"><span className="text-[13px]">{ENGINE_LABEL[p.compilerEngine] || p.compilerEngine}</span></td>
                    <td className="hidden py-4 align-top text-[13px] text-slate-600 md:table-cell dark:text-slate-400">{owner ? 'You' : p.ownerName || p.ownerEmail}</td>
                    <td className="hidden py-4 align-top text-[13px] tabular-nums text-slate-600 sm:table-cell dark:text-slate-400" title={when?.toLocaleString()}>{ago(when)}</td>
                    <td className="py-3 text-right align-top">
                      <div className="inline-flex opacity-60 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        {owner && <IconButton title="Rename" onClick={() => setRenaming(p)}><Icon name="pencil" /></IconButton>}
                        <IconButton title="Duplicate" onClick={() => duplicate(p)}><Icon name="copy" /></IconButton>
                        <IconButton title="Download as ZIP" onClick={() => exportZip(p)}><Icon name="download" /></IconButton>
                        {owner && <IconButton title="Delete" className="hover:!text-unam-red" onClick={() => setDeleting(p)}><Icon name="trash" /></IconButton>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </main>

      <TemplateGallery open={gallery} onClose={() => setGallery(false)} onPick={fromTemplate} />
      <RenameModal project={renaming} onClose={() => setRenaming(null)} />
      <Modal
        open={!!deleting}
        eyebrow="Erratum"
        title="Delete this project?"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>Keep it</Button>
            <Button
              variant="danger"
              onClick={async () => {
                const p = deleting!;
                setDeleting(null);
                setBusy('Deleting…');
                try { await deleteProject(p.id); toast('Project deleted'); } catch (e) { toast((e as Error).message, 'error'); }
                setBusy('');
              }}
            >
              <Icon name="trash" /> Delete forever
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed">
          This permanently deletes <span className="tf-marker font-semibold">{deleting?.title}</span> and all its files, for you and for every
          collaborator. It can't be undone.
        </p>
      </Modal>
      {busy && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-white/70 dark:bg-slate-950/70">
          <div className="tf-print flex items-center gap-3 border-l-4 border-unam-red bg-white px-6 py-4 text-sm font-semibold dark:bg-slate-900"><Spinner /> {busy}</div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ onNew, searching }: { onNew: () => void; searching: boolean }) {
  if (searching) {
    return (
      <div className="mt-12 border-y-2 border-ink py-10 text-center dark:border-slate-200">
        <p className="font-display text-xl font-bold">Nothing in the catalogue matches.</p>
        <p className="mt-1 text-sm text-slate-500">Try a shorter search, or a collaborator's name.</p>
      </div>
    );
  }
  return (
    <div className="mt-12 grid items-center gap-10 md:grid-cols-[220px_1fr]">
      <div className="tf-sheet tf-print relative mx-auto aspect-[1/1.414] w-44 md:w-full">
        <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-[11px] italic text-slate-400">This page intentionally left blank.</p>
        <p className="absolute bottom-3 left-0 right-0 text-center text-[9px] text-slate-400">i</p>
      </div>
      <div>
        <p className="tf-eyebrow">Your first document</p>
        <h2 className="mt-2 text-3xl font-bold">Start with a <span className="tf-marker">ready-made page</span>.</h2>
        <p className="mt-3 max-w-lg text-slate-600 dark:text-slate-400">
          Pick a template: an UNAM report, Beamer slides, a lab handout, an IEEE paper or a CV. Every one compiles on the first try.
        </p>
        <Button variant="primary" size="lg" className="mt-6" onClick={onNew}><Icon name="plus" /> Create your first project</Button>
      </div>
    </div>
  );
}

/* ── Template gallery: each template drawn as a miniature page ────────────── */
function Bars({ rows, className }: { rows: string[]; className?: string }) {
  return <div className={cx('space-y-[3px]', className)}>{rows.map((w, i) => <div key={i} className="h-[3px] bg-slate-200" style={{ width: w }} />)}</div>;
}

function TemplatePreview({ id }: { id: string }) {
  const sheet = (children: ReactNode, landscape = false) => (
    <div className={cx('tf-sheet relative w-full overflow-hidden', landscape ? 'aspect-[16/9]' : 'aspect-[1/1.414]')}>{children}</div>
  );
  const logo = (h: string) => <img src="/brand/unam-logo-vertical.png" alt="" className={h} />;
  switch (id) {
    case 'ieee':
      return sheet(
        <div className="px-[9%] py-[9%]">
          <div className="mx-auto h-[5px] w-3/4 bg-ink" />
          <div className="mx-auto mt-1.5 h-[3px] w-1/2 bg-slate-300" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Bars rows={['100%', '100%', '90%', '100%', '100%', '60%', '100%', '100%', '100%', '80%', '100%', '100%']} />
            <div>
              <div className="mb-1 h-6 border border-slate-300" />
              <Bars rows={['100%', '100%', '100%', '70%', '100%', '100%', '100%', '95%', '100%']} />
            </div>
          </div>
        </div>,
      );
    case 'report':
      return sheet(
        <div className="flex h-full flex-col items-center px-[12%] py-[12%] text-center">
          {logo('h-9')}
          <div className="mt-2 h-[2px] w-1/3 bg-slate-300" />
          <div className="mt-[22%] h-[6px] w-4/5 bg-unam-red" />
          <div className="mt-1.5 h-[6px] w-1/2 bg-unam-red" />
          <div className="mt-4 h-[3px] w-1/3 bg-slate-400" />
          <div className="mt-auto h-[3px] w-1/4 bg-slate-300" />
        </div>,
      );
    case 'beamer':
      return (
        <div className="flex h-full w-full flex-col justify-center gap-2.5">
          {sheet(
            <div className="flex h-full flex-col">
              <div className="flex h-[26%] items-center bg-unam-red px-[6%]"><div className="h-[4px] w-1/2 bg-white" /></div>
              <div className="flex flex-1 items-center gap-2 px-[6%]">
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-1"><span className="h-1 w-1 bg-unam-yellow" /><div className="h-[3px] w-4/5 bg-slate-200" /></div>
                  <div className="flex items-center gap-1"><span className="h-1 w-1 bg-unam-yellow" /><div className="h-[3px] w-3/5 bg-slate-200" /></div>
                  <div className="flex items-center gap-1"><span className="h-1 w-1 bg-unam-yellow" /><div className="h-[3px] w-2/3 bg-slate-200" /></div>
                </div>
                {logo('h-7')}
              </div>
            </div>,
            true,
          )}
          {sheet(
            <div className="flex h-full flex-col">
              <div className="flex h-[22%] items-center px-[6%]"><div className="h-[4px] w-2/5 bg-unam-red" /></div>
              <div className="mx-[6%] flex-1 border border-slate-200" />
              <div className="h-[10%] bg-unam-red" />
            </div>,
            true,
          )}
        </div>
      );
    case 'cv':
      return sheet(
        <div className="px-[10%] py-[10%]">
          <div className="h-[7px] w-3/5 bg-ink" />
          <div className="mt-1.5 h-[3px] w-2/5 bg-slate-300" />
          {['Education', 'Experience', 'Skills'].map((s) => (
            <div key={s} className="mt-3">
              <div className="h-[3px] w-1/3 bg-unam-red" />
              <div className="mt-1 h-px w-full bg-slate-300" />
              <div className="mt-1.5 grid grid-cols-[22%_1fr] gap-2">
                <Bars rows={['80%', '60%']} />
                <Bars rows={['100%', '85%', '60%']} />
              </div>
            </div>
          ))}
        </div>,
      );
    case 'lab':
      return sheet(
        <div className="px-[9%] py-[8%]">
          <div className="flex items-center justify-between border-b-2 border-unam-yellow pb-1">
            <div className="h-[3px] w-1/2 bg-slate-300" />
            <div className="h-[3px] w-1/5 bg-slate-300" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {logo('h-7')}
            <div className="flex-1"><div className="ml-auto h-[5px] w-3/4 bg-unam-red" /><div className="ml-auto mt-1 h-[3px] w-1/3 bg-slate-300" /></div>
          </div>
          <div className="mt-3 border border-unam-red p-1.5"><Bars rows={['70%', '55%']} /></div>
          <Bars className="mt-2.5" rows={['100%', '90%']} />
          <div className="mt-2 bg-slate-100 p-1.5"><Bars rows={['50%', '70%', '40%']} /></div>
          <div className="mt-2 border border-unam-yellow bg-unam-yellow/10 p-1.5"><Bars rows={['60%']} /></div>
        </div>,
      );
    default:
      return sheet(
        <div className="px-[12%] py-[12%]">
          <div className="mx-auto h-[5px] w-1/2 bg-ink" />
          <div className="mx-auto mt-1.5 h-[3px] w-1/4 bg-slate-300" />
          <div className="mt-5 h-[4px] w-1/3 bg-ink" />
          <Bars className="mt-2" rows={['100%', '96%', '100%', '45%']} />
        </div>,
      );
  }
}

function TemplateGallery({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (t: Template, title: string) => void }) {
  const [title, setTitle] = useState('');
  return (
    <Modal open={open} eyebrow="New project" title="Choose a document class" onClose={onClose} wide>
      <div className="max-w-md">
        <Field label="Project name">
          <input className={inputCls} value={title} placeholder="e.g. Thesis, Lab report 3" onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
        {TEMPLATES.map((t, i) => (
          <button
            key={t.id}
            onClick={() => { onClose(); onPick(t, title.trim()); setTitle(''); }}
            className="group flex flex-col text-left"
          >
            <div className="h-56 bg-slate-100 p-5 transition-colors group-hover:bg-unam-yellow/25 dark:bg-slate-950">
              <div className="mx-auto flex h-full max-w-[9.5rem] items-center transition-transform duration-200 group-hover:-translate-y-1 group-hover:drop-shadow-[5px_5px_0_rgba(29,29,31,0.12)]">
                <TemplatePreview id={t.id} />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-display text-sm font-bold tabular-nums text-unam-red">{String(i + 1).padStart(2, '0')}</span>
              <span className="font-display font-bold group-hover:underline group-hover:decoration-unam-yellow group-hover:decoration-[3px] group-hover:underline-offset-4">{t.name}</span>
            </div>
            <p className="ml-7 mt-0.5 text-[13px] leading-snug text-slate-500">{t.description}</p>
          </button>
        ))}
      </div>
    </Modal>
  );
}

function RenameModal({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const [title, setTitle] = useState('');
  useEffect(() => setTitle(project?.title || ''), [project]);
  const save = async () => {
    if (project && title.trim()) await renameProject(project.id, title.trim()).catch((e) => toast(e.message, 'error'));
    onClose();
  };
  return (
    <Modal open={!!project} eyebrow="Project" title="Rename" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save title</Button></>}>
      <Field label="Title">
        <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus />
      </Field>
    </Modal>
  );
}

export function UserMenu() {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  return (
    <div className="relative ml-1">
      <button className="block" onClick={() => setOpen((o) => !o)} aria-label="Account menu" aria-expanded={open}>
        <Avatar src={user.photoURL} name={user.displayName} />
      </button>
      {open && (
        <div className="tf-print absolute right-0 z-50 mt-2 w-72 border-t-4 border-unam-red bg-white dark:bg-slate-900" onMouseLeave={() => setOpen(false)}>
          <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <Avatar src={user.photoURL} name={user.displayName} className="h-10 w-10" />
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold">{user.displayName}</div>
              <div className="truncate text-xs text-slate-500">{user.email}</div>
            </div>
          </div>
          <Link to="/download" className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800"><Icon name="windows" className="h-4 w-4 text-slate-500" /> Desktop app</Link>
          <button className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => signOut()}>
            <Icon name="logOut" className="h-4 w-4 text-slate-500" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
