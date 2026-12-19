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
  Bytes,
  orderBy,
  documentId,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from './firebase';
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
    const f = { id: d.id, ...d.data() } as ProjectFile;
    if (f.type === 'binary') out.push({ path: f.path, data: await loadBinary(pid, f) });
    else out.push({ path: f.path, content: await loadTextContent(pid, f) });
  }
  return out;
}

export async function duplicateProject(user: User, p: Project) {
  const files = await readAllFiles(p.id);
  return createProject(user, `${p.title} (copy)`, files, { mainFile: p.mainFile, engine: p.compilerEngine });
}

export async function deleteProject(pid: string) {
  const snap = await getDocs(filesCol(pid));
  for (const d of snap.docs) await deleteChunks(pid, d.id, 0);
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
  await idbDelete(pid).catch(() => {});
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

// Binary files and very large text files are stored as ~900 KB Bytes chunks in
// projects/{pid}/files/{fid}/chunks/{i} (Cloud Storage needs a paid plan).
const CHUNK = 900_000;
const chunksCol = (pid: string, fid: string) => collection(db, 'projects', pid, 'files', fid, 'chunks');

async function writeChunks(pid: string, fid: string, data: Uint8Array, oldCount = 0): Promise<number> {
  const n = Math.max(1, Math.ceil(data.byteLength / CHUNK));
  let batch = writeBatch(db);
  let bytesInBatch = 0;
  for (let i = 0; i < n; i++) {
    const part = data.subarray(i * CHUNK, (i + 1) * CHUNK);
    // Batches are capped at ~10 MiB of payload; commit early for big files.
    if (bytesInBatch + part.byteLength > 8_000_000) {
      await batch.commit();
      batch = writeBatch(db);
      bytesInBatch = 0;
    }
    batch.set(doc(chunksCol(pid, fid), String(i).padStart(5, '0')), { data: Bytes.fromUint8Array(part) });
    bytesInBatch += part.byteLength;
  }
  await batch.commit();
  if (oldCount > n) await deleteChunks(pid, fid, n);
  return n;
}

async function readChunks(pid: string, fid: string): Promise<Uint8Array> {
  const snap = await getDocs(query(chunksCol(pid, fid), orderBy(documentId())));
  const parts = snap.docs.map((d) => (d.data().data as Bytes).toUint8Array());
  const out = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

async function deleteChunks(pid: string, fid: string, from: number) {
  const snap = await getDocs(chunksCol(pid, fid));
  const victims = snap.docs.filter((d) => Number(d.id) >= from);
  for (let i = 0; i < victims.length; i += 400) {
    const batch = writeBatch(db);
    victims.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export async function createFile(pid: string, f: NewFile): Promise<string> {
  const path = f.path.replace(/\\/g, '/').replace(/^\/+/, '');
  const fref = doc(filesCol(pid));
  const text = f.data === undefined && (f.content !== undefined || isTextPath(path));
  if (text) {
    const content = f.content ?? '';
    if (content.length > MAX_INLINE_TEXT) {
      const chunks = await writeChunks(pid, fref.id, new TextEncoder().encode(content));
      await setDoc(fref, { path, name: baseName(path), type: 'text', content: null, chunks, size: content.length, updatedAt: serverTimestamp() });
    } else {
      await setDoc(fref, { path, name: baseName(path), type: 'text', content, chunks: 0, size: content.length, updatedAt: serverTimestamp() });
    }
  } else {
    const data = f.data || new Uint8Array();
    const chunks = await writeChunks(pid, fref.id, data);
    await setDoc(fref, { path, name: baseName(path), type: 'binary', chunks, size: data.byteLength, updatedAt: serverTimestamp() });
  }
  return fref.id;
}

export async function saveTextFile(pid: string, file: ProjectFile, content: string) {
  const fref = doc(db, 'projects', pid, 'files', file.id);
  if (content.length > MAX_INLINE_TEXT) {
    const chunks = await writeChunks(pid, file.id, new TextEncoder().encode(content), file.chunks || 0);
    await updateDoc(fref, { chunks, content: null, size: content.length, updatedAt: serverTimestamp() });
  } else {
    await updateDoc(fref, { content, chunks: 0, size: content.length, updatedAt: serverTimestamp() });
    if (file.chunks) await deleteChunks(pid, file.id, 0);
  }
  await updateDoc(doc(db, 'projects', pid), { updatedAt: serverTimestamp() });
}

export async function loadTextContent(pid: string, file: ProjectFile): Promise<string> {
  if (!file.chunks) return file.content || '';
  return new TextDecoder().decode(await readChunks(pid, file.id));
}

const binaryCache = new Map<string, { at: unknown; data: Uint8Array }>();

export async function loadBinary(pid: string, file: ProjectFile): Promise<Uint8Array> {
  if (!file.chunks) return new TextEncoder().encode(file.content || '');
  const stamp = file.updatedAt?.toMillis?.() ?? file.size;
  const hit = binaryCache.get(file.id);
  if (hit && hit.at === stamp) return hit.data;
  const data = await readChunks(pid, file.id);
  binaryCache.set(file.id, { at: stamp, data });
  return data;
}

export async function renameFile(pid: string, file: ProjectFile, newPath: string) {
  const path = newPath.replace(/\\/g, '/').replace(/^\/+/, '');
  await updateDoc(doc(db, 'projects', pid, 'files', file.id), { path, name: baseName(path), updatedAt: serverTimestamp() });
}

export async function deleteFile(pid: string, file: ProjectFile) {
  if (file.chunks) await deleteChunks(pid, file.id, 0);
  await deleteDoc(doc(db, 'projects', pid, 'files', file.id));
}

// ---------- output cache (this browser only, IndexedDB) ----------

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('texforge-output', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pdf');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function idbDelete(key: string) {
  const d = await idb();
  d.transaction('pdf', 'readwrite').objectStore('pdf').delete(key);
}

export async function cacheOutputPdf(pid: string, pdf: Uint8Array) {
  const d = await idb();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction('pdf', 'readwrite');
    tx.objectStore('pdf').put(pdf, pid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadCachedPdf(pid: string): Promise<Uint8Array | null> {
  try {
    const d = await idb();
    return await new Promise((resolve) => {
      const r = d.transaction('pdf').objectStore('pdf').get(pid);
      r.onsuccess = () => resolve((r.result as Uint8Array) || null);
      r.onerror = () => resolve(null);
    });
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
