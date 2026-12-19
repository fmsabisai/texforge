import { auth, COMPILER_URL } from './firebase';
import type { CompileResult, Engine } from './types';

export interface CompileRequest {
  projectId: string;
  mainFile: string;
  engine: Engine;
  haltOnError?: boolean;
  /** Unsaved editor buffers, by path. */
  overrides?: Record<string, string>;
}

const endpoint = () => `${COMPILER_URL}/api/compile`;

export async function compileProject(req: CompileRequest, signal?: AbortSignal): Promise<CompileResult> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to compile.');
  const token = await user.getIdToken();
  let lastErr = '';
  // Cloud Run answers 429/503 while a fresh instance starts; retry a few times.
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(req),
      signal,
    });
    if (res.status === 429 || res.status === 503) {
      lastErr = `Compiler busy (HTTP ${res.status})`;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    const data = (await res.json().catch(() => null)) as CompileResult | null;
    if (!data) throw new Error(`Compiler returned HTTP ${res.status}`);
    if (!res.ok && !data.pdf) {
      return { ok: false, error: data.error || `HTTP ${res.status}`, pdf: null, synctex: null, errors: [], warnings: [], log: '' };
    }
    return { ...data, errors: data.errors || [], warnings: data.warnings || [], log: data.log || '' };
  }
  throw new Error(lastErr || 'Compiler unavailable');
}

export async function compilerHealth(): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch(`${COMPILER_URL}/api/health`);
    return r.ok ? r.json() : null;
  } catch {
    return null;
  }
}

export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
