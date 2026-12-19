import type { Timestamp } from 'firebase/firestore';

export type Engine = 'pdflatex' | 'xelatex' | 'lualatex';
export type Role = 'editor' | 'viewer';

export interface Collaborator {
  role: Role;
  email?: string;
  displayName?: string;
  photoURL?: string;
}

export interface Project {
  id: string;
  ownerId: string;
  ownerName?: string;
  ownerEmail?: string;
  collaboratorIds: string[];
  collaboratorsMap: Record<string, Collaborator>;
  invites: Record<string, Role>;
  inviteEmails: string[];
  shareToken?: string;
  linkRole?: Role | null;
  title: string;
  mainFile: string;
  compilerEngine: Engine;
  haltOnError?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ProjectFile {
  id: string;
  path: string;
  name: string;
  type: 'text' | 'binary';
  content?: string;
  /** Number of Bytes chunks in the chunks subcollection (binary or very large text). */
  chunks?: number;
  size?: number;
  updatedAt?: Timestamp;
}

export interface Diagnostic {
  kind: 'error' | 'warning' | 'badbox';
  file: string | null;
  line: number | null;
  message: string;
  context?: string;
  source?: string;
}

export interface CompileResult {
  ok: boolean;
  error?: string;
  engine?: Engine;
  mainFile?: string;
  durationMs?: number;
  pdf: Uint8Array | null;
  synctex: Uint8Array | null;
  errors: Diagnostic[];
  warnings: Diagnostic[];
  log: string;
  blg?: string;
  latexmkOutput?: string;
}

export interface UserPrefs {
  theme: 'light' | 'dark' | 'system';
  editorFontSize: number;
  autoCompile: boolean;
}

export const DEFAULT_PREFS: UserPrefs = { theme: 'system', editorFontSize: 14, autoCompile: false };

export const TEXT_EXTENSIONS = [
  'tex', 'ltx', 'sty', 'cls', 'bib', 'bst', 'bbx', 'cbx', 'lbx', 'dtx', 'ins', 'def', 'cfg', 'clo',
  'txt', 'md', 'csv', 'dat', 'tsv', 'json', 'xml', 'yaml', 'yml', 'py', 'r', 'm', 'c', 'h', 'cpp',
  'js', 'ts', 'java', 'sh', 'lua', 'tikz', 'pgf', 'svg', 'ist', 'gst', 'mf', 'latexmkrc',
];

export function isTextPath(path: string) {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  return TEXT_EXTENSIONS.includes(ext) || !path.includes('.');
}

/** Text files above this size are stored as chunks instead of inline. */
export const MAX_INLINE_TEXT = 700_000;
