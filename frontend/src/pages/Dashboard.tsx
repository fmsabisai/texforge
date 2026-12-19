import { useEffect, useMemo, useRef, useState } from 'react';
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
import { AppTitle, Avatar, Button, Field, IconButton, inputCls, Modal, Spinner, toast, UnamLogo } from '../components/ui';
import ThemeToggle from '../components/ThemeToggle';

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
    setBusy('Creating project…');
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

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950">
      <header className="brand-rule sticky top-0 z-30 bg-white/95 backdrop-blur dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-6 py-2">
          <Link to="/" className="flex items-center gap-3" aria-label="UNAM TeXForge home">
            <UnamLogo className="h-14" />
            <span className="hidden sm:inline"><AppTitle /></span>
          </Link>
          <input
            className={inputCls + ' max-w-md'}
            placeholder="Search projects…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search projects"
          />
          <div className="ml-auto flex items-center gap-1">
            <Link to="/download" className="hidden text-sm font-medium text-slate-600 hover:text-brand-700 md:inline dark:text-slate-300">
              Desktop app
            </Link>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl font-bold">Your projects</h1>
          <input ref={zipInput} type="file" accept=".zip" hidden onChange={(e) => e.target.files?.[0] && uploadZip(e.target.files[0])} />
          <Button onClick={() => zipInput.current?.click()}>⬆ Upload ZIP</Button>
          <Button variant="primary" onClick={() => setGallery(true)}>＋ New project</Button>
        </div>

        {invites.length > 0 && (
          <section className="mt-6 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Invitations</h2>
            {invites.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-xl border border-brand-500 bg-brand-50 p-3 dark:bg-slate-900">
                <span className="text-sm">
                  <strong>{p.ownerName || p.ownerEmail}</strong> invited you to <strong>{p.title}</strong> as {p.invites[email]}.
                </span>
                <Button size="sm" className="ml-auto" onClick={() => declineInvite(p, user).catch((e) => toast(e.message, 'error'))}>Decline</Button>
                <Button size="sm" variant="primary" onClick={() => acceptInvite(p, user).then(() => nav(`/project/${p.id}`)).catch((e) => toast(e.message, 'error'))}>
                  Accept
                </Button>
              </div>
            ))}
          </section>
        )}

        {loadError && <p className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{loadError}</p>}

        {projects === null ? (
          <div className="mt-16 flex justify-center"><Spinner className="h-8 w-8" /></div>
        ) : mine.length === 0 ? (
          <EmptyState onNew={() => setGallery(true)} searching={!!search} />
        ) : (
          <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Title</th>
                  <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Owner</th>
                  <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Last modified</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((p) => {
                  const owner = p.ownerId === user.uid;
                  const role = owner ? 'Owner' : p.collaboratorsMap[user.uid]?.role === 'editor' ? 'Editor' : 'Viewer';
                  return (
                    <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3">
                        <Link to={`/project/${p.id}`} className="font-medium text-slate-900 hover:text-brand-700 dark:text-slate-100">
                          {p.title}
                        </Link>
                        <div className="text-xs text-slate-500">{p.compilerEngine} · {p.mainFile}{!owner && ` · ${role}`}</div>
                      </td>
                      <td className="hidden px-4 py-3 text-slate-600 md:table-cell dark:text-slate-400">{owner ? 'You' : p.ownerName || p.ownerEmail}</td>
                      <td className="hidden px-4 py-3 text-slate-600 sm:table-cell dark:text-slate-400">
                        {p.updatedAt?.toDate ? p.updatedAt.toDate().toLocaleString() : '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {owner && <IconButton title="Rename" onClick={() => setRenaming(p)}>✎</IconButton>}
                        <IconButton title="Duplicate" onClick={() => duplicate(p)}>⧉</IconButton>
                        <IconButton title="Download as ZIP" onClick={() => exportZip(p)}>⬇</IconButton>
                        {owner && <IconButton title="Delete" className="hover:text-red-600" onClick={() => setDeleting(p)}>🗑</IconButton>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <TemplateGallery open={gallery} onClose={() => setGallery(false)} onPick={fromTemplate} />
      <RenameModal project={renaming} onClose={() => setRenaming(null)} />
      <Modal
        open={!!deleting}
        title="Delete project?"
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Cancel</Button>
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
              Delete forever
            </Button>
          </>
        }
      >
        <p className="text-sm">
          This permanently deletes <strong>{deleting?.title}</strong> and all its files for you and your collaborators.
          This can't be undone.
        </p>
      </Modal>
      {busy && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/30">
          <div className="flex items-center gap-3 rounded-xl bg-white px-5 py-4 shadow-xl dark:bg-slate-900"><Spinner /> {busy}</div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ onNew, searching }: { onNew: () => void; searching: boolean }) {
  return (
    <div className="mt-12 rounded-2xl border-2 border-dashed border-slate-300 p-12 text-center dark:border-slate-700">
      <p className="text-lg font-semibold">{searching ? 'No projects match your search.' : 'No projects yet'}</p>
      {!searching && (
        <>
          <p className="mt-1 text-slate-500">Start from a template. Every template compiles on the first try.</p>
          <Button variant="primary" className="mt-5" onClick={onNew}>Create your first project</Button>
        </>
      )}
    </div>
  );
}

function TemplateGallery({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (t: Template, title: string) => void }) {
  const [title, setTitle] = useState('');
  return (
    <Modal open={open} title="New project" onClose={onClose} wide>
      <Field label="Project name">
        <input className={inputCls} value={title} placeholder="e.g. Thesis, Lab report 3" onChange={(e) => setTitle(e.target.value)} autoFocus />
      </Field>
      <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Choose a starting point</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            onClick={() => { onClose(); onPick(t, title.trim()); setTitle(''); }}
            className="rounded-xl border border-slate-200 p-4 text-left transition hover:border-brand-500 hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-slate-700"
          >
            <div className="text-3xl">{t.icon}</div>
            <div className="mt-2 font-semibold">{t.name}</div>
            <div className="mt-0.5 text-sm text-slate-500">{t.description}</div>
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
    <Modal open={!!project} title="Rename project" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save</Button></>}>
      <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus />
    </Modal>
  );
}

export function UserMenu() {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  return (
    <div className="relative">
      <button className="rounded-full focus-visible:outline-2 focus-visible:outline-brand-500" onClick={() => setOpen((o) => !o)} aria-label="Account menu">
        <Avatar src={user.photoURL} name={user.displayName} />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900" onMouseLeave={() => setOpen(false)}>
          <div className="px-2 py-1.5">
            <div className="truncate text-sm font-semibold">{user.displayName}</div>
            <div className="truncate text-xs text-slate-500">{user.email}</div>
          </div>
          <Link to="/download" className="block rounded-md px-2 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">Download desktop app</Link>
          <button className="block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => signOut()}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
