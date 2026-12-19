import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject, listAll } from 'firebase/storage';
import type { User } from 'firebase/auth';
import { db, storage } from './firebase';
import { MAX_INLINE_TEXT, isTextPath, type Engine, type Project, type ProjectFile, type Role } from './types';

export interface NewFile {
  path: string;
  content?: string;
  data?: Uint8Array;
}

const projectsCol = collection(db, 'projects');
const filesCol = (pid: string) => collection(db, 'projects', pid, 'files');
const baseName = (p: string) => p.split('/').pop() || p;
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------- projects ----------

export function watchProjects(user: User, cb: (projects: Project[]) => void, onErr?: (e: Error) => void) {
  const buckets: Record<string, Project[]> = { owned: [], shared: [], invited: [] };
  const emit = () => {
    const map = new Map<string, Project>();
    for (const list of Object.values(buckets)) for (const p of list) map.set(p.id, p);
    cb([...map.values()].sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0)));
  };
  const sub = (key: string, q: ReturnType<typeof query>) =>
    onSnapshot(
      q,
      (snap) => {
        buckets[key] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as Project);
        emit();
      },
      (e) => onErr?.(e),
    );
  const unsubs = [
    sub('owned', query(projectsCol, where('ownerId', '==', user.uid))),
    sub('shared', query(projectsCol, where('collaboratorIds', 'array-contains', user.uid))),
  ];
  if (user.email) unsubs.push(sub('invited', query(projectsCol, where('inviteEmails', 'array-contains', user.email.toLowerCase()))));
  return () => unsubs.forEach((u) => u());
}

export function watchProject(pid: string, cb: (p: Project | null) => void, onErr?: (e: Error) => void) {
  return onSnapshot(
    doc(db, 'projects', pid),
    (d) => cb(d.exists() ? ({ id: d.id, ...d.data() } as Project) : null),
    (e) => onErr?.(e),
  );
}

export async function createProject(
  user: User,
  title: string,
  files: NewFile[],
  opts: { mainFile?: string; engine?: Engine } = {},
): Promise<string> {
  const mainFile = opts.mainFile || files.find((f) => /\.tex$/i.test(f.path) && /\\documentclass/.test(f.content || ''))?.path || 'main.tex';
  const pref = await addDoc(projectsCol, {
    ownerId: user.uid,
    ownerName: user.displayName || '',
    ownerEmail: (user.email || '').toLowerCase(),
    collaboratorIds: [],
    collaboratorsMap: {},
    invites: {},
    inviteEmails: [],
    linkRole: null,
    title: title || 'Untitled project',
    mainFile,
    compilerEngine: opts.engine || 'pdflatex',
    haltOnError: false,
    outputPath: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  for (const f of files) await createFile(pref.id, f);
  return pref.id;
}

export const updateProject = (pid: string, data: Partial<Project>) =>
  updateDoc(doc(db, 'projects', pid), { ...data, updatedAt: serverTimestamp() });

export const renameProject = (pid: string, title: string) => updateProject(pid, { title });

export async function readAllFiles(pid: string): Promise<NewFile[]> {
  const snap = await getDocs(filesCol(pid));
  const out: NewFile[] = [];
  for (const d of snap.docs) {
    const f = d.data() as ProjectFile;
    if (f.storagePath) {
      const buf = new Uint8Array(await getBytes(ref(storage, f.storagePath)));
      out.push(f.type === 'text' ? { path: f.path, content: new TextDecoder().decode(buf) } : { path: f.path, data: buf });
    } else out.push({ path: f.path, content: f.content || '' });
  }
  return out;
}

export async function duplicateProject(user: User, p: Project) {
  const files = await readAllFiles(p.id);
  return createProject(user, `${p.title} (copy)`, files, { mainFile: p.mainFile, engine: p.compilerEngine });
}

export async function deleteProject(pid: string) {
  const snap = await getDocs(filesCol(pid));
  let batch = writeBatch(db);
  let n = 0;
  for (const d of snap.docs) {
    batch.delete(d.ref);
    if (++n % 400 === 0) {
      await batch.commit();
      batch = writeBatch(db);
    }
  }
  await batch.commit();
  try {
    const all = await listAll(ref(storage, `projects/${pid}`));
    const walk = async (lst: typeof all): Promise<void> => {
      await Promise.all(lst.items.map((i) => deleteObject(i).catch(() => {})));
      for (const pfx of lst.prefixes) await walk(await listAll(pfx));
    };
    await walk(all);
  } catch {
    /* nothing stored */
  }
  await deleteDoc(doc(db, 'projects', pid));
}

// ---------- files ----------

export function watchFiles(pid: string, cb: (files: ProjectFile[]) => void, onErr?: (e: Error) => void) {
  return onSnapshot(
    filesCol(pid),
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as object) }) as ProjectFile)
          .sort((a, b) => a.path.localeCompare(b.path)),
      ),
    (e) => onErr?.(e),
  );
}

export async function createFile(pid: string, f: NewFile): Promise<string> {
  const path = f.path.replace(/\\/g, '/').replace(/^\/+/, '');
  const fref = doc(filesCol(pid));
  const text = f.data === undefined && (f.content !== undefined || isTextPath(path));
  if (text) {
    const content = f.content ?? '';
    if (content.length > MAX_INLINE_TEXT) {
      const storagePath = `projects/${pid}/files/${fref.id}/${baseName(path)}`;
      await uploadBytes(ref(storage, storagePath), new TextEncoder().encode(content), { contentType: 'text/plain' });
      await setDoc(fref, { path, name: baseName(path), type: 'text', storagePath, size: content.length, updatedAt: serverTimestamp() });
    } else {
      await setDoc(fref, { path, name: baseName(path), type: 'text', content, storagePath: null, size: content.length, updatedAt: serverTimestamp() });
    }
  } else {
    const data = f.data || new Uint8Array();
    const storagePath = `projects/${pid}/files/${fref.id}/${baseName(path)}`;
    await uploadBytes(ref(storage, storagePath), data);
    await setDoc(fref, { path, name: baseName(path), type: 'binary', storagePath, size: data.byteLength, updatedAt: serverTimestamp() });
  }
  return fref.id;
}

export async function saveTextFile(pid: string, file: ProjectFile, content: string) {
  const fref = doc(db, 'projects', pid, 'files', file.id);
  if (content.length > MAX_INLINE_TEXT) {
    const storagePath = file.storagePath || `projects/${pid}/files/${file.id}/${file.name}`;
    await uploadBytes(ref(storage, storagePath), new TextEncoder().encode(content), { contentType: 'text/plain' });
    await updateDoc(fref, { storagePath, content: null, size: content.length, updatedAt: serverTimestamp() });
  } else {
    await updateDoc(fref, { content, size: content.length, updatedAt: serverTimestamp() });
    if (file.storagePath) {
      await deleteObject(ref(storage, file.storagePath)).catch(() => {});
      await updateDoc(fref, { storagePath: null });
    }
  }
  await updateDoc(doc(db, 'projects', pid), { updatedAt: serverTimestamp() });
}

export async function loadTextContent(file: ProjectFile): Promise<string> {
  if (!file.storagePath) return file.content || '';
  return new TextDecoder().decode(await getBytes(ref(storage, file.storagePath)));
}

export async function loadBinary(file: ProjectFile): Promise<Uint8Array> {
  if (!file.storagePath) return new TextEncoder().encode(file.content || '');
  return new Uint8Array(await getBytes(ref(storage, file.storagePath)));
}

export async function renameFile(pid: string, file: ProjectFile, newPath: string) {
  const path = newPath.replace(/\\/g, '/').replace(/^\/+/, '');
  await updateDoc(doc(db, 'projects', pid, 'files', file.id), { path, name: baseName(path), updatedAt: serverTimestamp() });
}

export async function deleteFile(pid: string, file: ProjectFile) {
  if (file.storagePath) await deleteObject(ref(storage, file.storagePath)).catch(() => {});
  await deleteDoc(doc(db, 'projects', pid, 'files', file.id));
}

// ---------- output cache ----------

export async function cacheOutputPdf(pid: string, pdf: Uint8Array) {
  const path = `projects/${pid}/output/output.pdf`;
  await uploadBytes(ref(storage, path), pdf, { contentType: 'application/pdf' });
  await updateDoc(doc(db, 'projects', pid), { outputPath: path });
}

export async function loadCachedPdf(p: Project): Promise<Uint8Array | null> {
  if (!p.outputPath) return null;
  try {
    return new Uint8Array(await getBytes(ref(storage, p.outputPath)));
  } catch {
    return null;
  }
}

// ---------- sharing ----------

export async function inviteByEmail(p: Project, email: string, role: Role) {
  const e = email.trim().toLowerCase();
  const invites = { ...(p.invites || {}), [e]: role };
  await updateDoc(doc(db, 'projects', p.id), { invites, inviteEmails: Object.keys(invites) });
}

export async function revokeInvite(p: Project, email: string) {
  const invites = { ...(p.invites || {}) };
  delete invites[email];
  await updateDoc(doc(db, 'projects', p.id), { invites, inviteEmails: Object.keys(invites) });
}

export async function acceptInvite(p: Project, user: User) {
  const email = (user.email || '').toLowerCase();
  const role = p.invites?.[email];
  if (!role) throw new Error('No pending invitation for this account');
  const invites = { ...p.invites };
  delete invites[email];
  await updateDoc(doc(db, 'projects', p.id), {
    collaboratorIds: [...p.collaboratorIds, user.uid],
    collaboratorsMap: {
      ...p.collaboratorsMap,
      [user.uid]: { role, email, displayName: user.displayName || '', photoURL: user.photoURL || '' },
    },
    invites,
    inviteEmails: Object.keys(invites),
  });
}

export async function declineInvite(p: Project, user: User) {
  const email = (user.email || '').toLowerCase();
  const invites = { ...p.invites };
  delete invites[email];
  await updateDoc(doc(db, 'projects', p.id), { invites, inviteEmails: Object.keys(invites) });
}

export async function setCollaboratorRole(p: Project, uid: string, role: Role) {
  await updateDoc(doc(db, 'projects', p.id), { collaboratorsMap: { ...p.collaboratorsMap, [uid]: { ...p.collaboratorsMap[uid], role } } });
}

export async function removeCollaborator(p: Project, uid: string) {
  const map = { ...p.collaboratorsMap };
  delete map[uid];
  await updateDoc(doc(db, 'projects', p.id), { collaboratorIds: p.collaboratorIds.filter((x) => x !== uid), collaboratorsMap: map });
}

export async function setLinkSharing(p: Project, role: Role | null) {
  await updateDoc(doc(db, 'projects', p.id), { linkRole: role, shareToken: role ? p.shareToken || randomToken() : p.shareToken || null });
}

export async function regenerateLink(p: Project) {
  await updateDoc(doc(db, 'projects', p.id), { shareToken: randomToken() });
}

/** Join through a share link: rules check the token against the stored one. */
export async function joinByLink(pid: string, token: string, role: Role, user: User, existing: Project | null) {
  if (existing && (existing.ownerId === user.uid || existing.collaboratorIds.includes(user.uid))) return;
  // Without read access we cannot see the current lists, so rules accept an
  // arrayUnion-style write built from the server copy via a transaction-free
  // update that only touches our own keys.
  const { arrayUnion } = await import('firebase/firestore');
  await updateDoc(doc(db, 'projects', pid), {
    collaboratorIds: arrayUnion(user.uid),
    [`collaboratorsMap.${user.uid}`]: { role, email: (user.email || '').toLowerCase(), displayName: user.displayName || '', photoURL: user.photoURL || '' },
    joinToken: token,
  });
}

export async function getProjectOnce(pid: string): Promise<Project | null> {
  try {
    const d = await getDoc(doc(db, 'projects', pid));
    return d.exists() ? ({ id: d.id, ...d.data() } as Project) : null;
  } catch {
    return null;
  }
}

// ---------- user preferences ----------

export async function saveUserProfile(user: User, prefs?: object) {
  await setDoc(
    doc(db, 'users', user.uid),
    {
      uid: user.uid,
      displayName: user.displayName || '',
      email: (user.email || '').toLowerCase(),
      photoURL: user.photoURL || '',
      ...(prefs ? { preferences: prefs } : {}),
      lastSeen: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function loadUserPrefs(uid: string) {
  try {
    const d = await getDoc(doc(db, 'users', uid));
    return (d.data()?.preferences as object | undefined) || null;
  } catch {
    return null;
  }
}
