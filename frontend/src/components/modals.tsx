import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Button, Field, Icon, inputCls, Modal, toast, Avatar, cx } from './ui';
import type { Engine, Project, ProjectFile, Role, UserPrefs } from '../lib/types';
import {
  inviteByEmail,
  regenerateLink,
  removeCollaborator,
  revokeInvite,
  setCollaboratorRole,
  setLinkSharing,
  updateProject,
} from '../lib/projects';

// ---------------- Math ----------------

const MATH_SNIPPETS: [string, string][] = [
  ['Fraction', '\\frac{a}{b}'], ['Square root', '\\sqrt{x}'], ['Power', 'x^{2}'], ['Subscript', 'x_{i}'],
  ['Sum', '\\sum_{i=1}^{n} x_i'], ['Integral', '\\int_{a}^{b} f(x)\\,dx'], ['Limit', '\\lim_{x \\to \\infty} f(x)'],
  ['Derivative', '\\frac{d}{dx} f(x)'], ['Partial', '\\frac{\\partial f}{\\partial x}'], ['Matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],
  ['Cases', 'f(x) = \\begin{cases} 1 & x > 0 \\\\ 0 & \\text{otherwise} \\end{cases}'], ['Vector', '\\vec{v}'],
  ['Binomial', '\\binom{n}{k}'], ['Set', '\\{ x \\in \\mathbb{R} \\mid x > 0 \\}'],
];
const SYMBOLS = ['\\alpha', '\\beta', '\\gamma', '\\delta', '\\epsilon', '\\theta', '\\lambda', '\\mu', '\\pi', '\\sigma', '\\phi', '\\omega', '\\Delta', '\\Sigma', '\\Omega', '\\infty', '\\pm', '\\times', '\\cdot', '\\leq', '\\geq', '\\neq', '\\approx', '\\equiv', '\\in', '\\subseteq', '\\cup', '\\cap', '\\forall', '\\exists', '\\to', '\\Rightarrow', '\\nabla', '\\partial', '\\mathbb{R}', '\\mathbb{N}'];
const GLYPH: Record<string, string> = { '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\epsilon': 'ε', '\\theta': 'θ', '\\lambda': 'λ', '\\mu': 'μ', '\\pi': 'π', '\\sigma': 'σ', '\\phi': 'φ', '\\omega': 'ω', '\\Delta': 'Δ', '\\Sigma': 'Σ', '\\Omega': 'Ω', '\\infty': '∞', '\\pm': '±', '\\times': '×', '\\cdot': '·', '\\leq': '≤', '\\geq': '≥', '\\neq': '≠', '\\approx': '≈', '\\equiv': '≡', '\\in': '∈', '\\subseteq': '⊆', '\\cup': '∪', '\\cap': '∩', '\\forall': '∀', '\\exists': '∃', '\\to': '→', '\\Rightarrow': '⇒', '\\nabla': '∇', '\\partial': '∂', '\\mathbb{R}': 'ℝ', '\\mathbb{N}': 'ℕ' };

export function MathModal({ open, onClose, onInsert }: { open: boolean; onClose: () => void; onInsert: (text: string) => void }) {
  const [mode, setMode] = useState<'inline' | 'equation' | 'equation*' | 'align'>('equation');
  const [body, setBody] = useState('E = mc^2');
  const [label, setLabel] = useState('');
  const insert = () => {
    let out: string;
    if (mode === 'inline') out = `$${body}$`;
    else if (mode === 'align') out = `\\begin{align}\n  ${body.replace(/=/, '&=')}${label ? ` \\label{eq:${label}}` : ''}\n\\end{align}\n`;
    else out = `\\begin{${mode}}\n  ${body}${label && mode === 'equation' ? ` \\label{eq:${label}}` : ''}\n\\end{${mode}}\n`;
    onInsert(out);
    onClose();
  };
  return (
    <Modal open={open} eyebrow="Insert · Mathematics" title="Equation" onClose={onClose} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={insert}>Insert</Button></>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {([['inline', 'Inline $…$'], ['equation', 'Numbered equation'], ['equation*', 'Unnumbered'], ['align', 'Aligned (align)']] as const).map(([m, l]) => (
          <Button key={m} size="sm" variant={mode === m ? 'primary' : 'secondary'} onClick={() => setMode(m)}>{l}</Button>
        ))}
      </div>
      <Field label="Equation (LaTeX)">
        <textarea className={inputCls + ' h-24 font-mono'} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      {mode !== 'inline' && mode !== 'equation*' && (
        <Field label="Label (optional)" hint="Refer to it later with \eqref{eq:label}">
          <input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value.replace(/\s+/g, '-'))} placeholder="energy" />
        </Field>
      )}
      <p className="tf-eyebrow mb-2">Templates</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {MATH_SNIPPETS.map(([n, s]) => (
          <button key={n} className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:border-brand-500 dark:border-slate-700" onClick={() => setBody((b) => (b ? b + ' ' : '') + s)}>{n}</button>
        ))}
      </div>
      <p className="tf-eyebrow mb-2">Symbols</p>
      <div className="grid grid-cols-12 gap-1">
        {SYMBOLS.map((s) => (
          <button key={s} title={s} className="rounded-md border border-slate-200 py-1 text-base hover:border-ink hover:bg-unam-yellow hover:text-ink dark:border-slate-700 dark:hover:bg-slate-800" onClick={() => setBody((b) => b + s + ' ')}>{GLYPH[s]}</button>
        ))}
      </div>
    </Modal>
  );
}

// ---------------- Table ----------------

export function TableModal({ open, onClose, onInsert }: { open: boolean; onClose: () => void; onInsert: (text: string) => void }) {
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [cells, setCells] = useState<string[][]>([]);
  const [header, setHeader] = useState(true);
  const [booktabs, setBooktabs] = useState(true);
  const [align, setAlign] = useState<'l' | 'c' | 'r'>('l');
  const [caption, setCaption] = useState('');
  const [label, setLabel] = useState('');

  useEffect(() => {
    setCells((old) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => old[r]?.[c] ?? (r === 0 && header ? `Header ${c + 1}` : ''))));
  }, [rows, cols, header]);

  const insert = () => {
    const esc = (s: string) => s.replace(/&/g, '\\&').replace(/%/g, '\\%');
    const line = (r: string[]) => '    ' + r.map((c) => esc(c) || ' ').join(' & ') + ' \\\\';
    const top = booktabs ? '\\toprule' : '\\hline';
    const mid = booktabs ? '\\midrule' : '\\hline';
    const bot = booktabs ? '\\bottomrule' : '\\hline';
    const body: string[] = [`    ${top}`];
    cells.forEach((r, i) => {
      body.push(line(r));
      if (i === 0 && header) body.push(`    ${mid}`);
    });
    body.push(`    ${bot}`);
    const out = `\\begin{table}[htbp]
  \\centering
${caption ? `  \\caption{${caption}}\n` : ''}${label ? `  \\label{tab:${label}}\n` : ''}  \\begin{tabular}{${align.repeat(cols)}}
${body.join('\n')}
  \\end{tabular}
\\end{table}
${booktabs ? '% Needs \\usepackage{booktabs} in the preamble\n' : ''}`;
    onInsert(out);
    onClose();
  };

  return (
    <Modal open={open} eyebrow="Insert · Tabular" title="Table" onClose={onClose} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={insert}>Insert table</Button></>}>
      <div className="mb-3 flex flex-wrap items-end gap-4">
        <Field label="Rows"><input type="number" min={1} max={60} className={inputCls + ' w-20'} value={rows} onChange={(e) => setRows(Math.max(1, Math.min(60, +e.target.value || 1)))} /></Field>
        <Field label="Columns"><input type="number" min={1} max={20} className={inputCls + ' w-20'} value={cols} onChange={(e) => setCols(Math.max(1, Math.min(20, +e.target.value || 1)))} /></Field>
        <Field label="Alignment">
          <select className={inputCls} value={align} onChange={(e) => setAlign(e.target.value as 'l')}>
            <option value="l">Left</option><option value="c">Centre</option><option value="r">Right</option>
          </select>
        </Field>
        <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> Header row</label>
        <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={booktabs} onChange={(e) => setBooktabs(e.target.checked)} /> Professional rules (booktabs)</label>
      </div>
      <div className="mb-3 overflow-x-auto">
        <table className="border-collapse">
          <tbody>
            {cells.map((r, ri) => (
              <tr key={ri}>
                {r.map((c, ci) => (
                  <td key={ci} className="p-0.5">
                    <input
                      className={cx(inputCls, 'w-32 py-1', ri === 0 && header && 'font-semibold')}
                      value={c}
                      onChange={(e) => setCells((old) => old.map((row, i) => (i === ri ? row.map((x, j) => (j === ci ? e.target.value : x)) : row)))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Caption"><input className={inputCls} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Results of the experiment" /></Field>
        <Field label="Label" hint="Refer to it with \ref{tab:label}"><input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value.replace(/\s+/g, '-'))} placeholder="results" /></Field>
      </div>
    </Modal>
  );
}

// ---------------- Figure ----------------

export function FigureModal({
  open,
  onClose,
  images,
  onUpload,
  onInsert,
}: {
  open: boolean;
  onClose: () => void;
  images: ProjectFile[];
  onUpload: (f: File) => Promise<string>;
  onInsert: (text: string) => void;
}) {
  const [path, setPath] = useState('');
  const [width, setWidth] = useState(0.8);
  const [caption, setCaption] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open && !path && images[0]) setPath(images[0].path); }, [open, images, path]);

  const insert = () => {
    if (!path) return toast('Choose or upload an image first', 'error');
    onInsert(`\\begin{figure}[htbp]
  \\centering
  \\includegraphics[width=${width}\\linewidth]{${path}}
${caption ? `  \\caption{${caption}}\n` : ''}${label ? `  \\label{fig:${label}}\n` : ''}\\end{figure}
`);
    onClose();
  };

  return (
    <Modal open={open} eyebrow="Insert · Graphics" title="Figure" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={insert} disabled={busy}>Insert figure</Button></>}>
      <Field label="Upload a new image" hint="PNG, JPG, PDF or EPS. It is added to the images/ folder.">
        <input
          type="file"
          accept="image/*,.pdf,.eps"
          className="text-sm"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            try { setPath(await onUpload(f)); } catch (err) { toast((err as Error).message, 'error'); }
            setBusy(false);
          }}
        />
      </Field>
      {images.length > 0 && (
        <Field label="…or use an image already in the project">
          <select className={inputCls} value={path} onChange={(e) => setPath(e.target.value)}>
            {!images.some((i) => i.path === path) && path && <option value={path}>{path}</option>}
            {images.map((i) => <option key={i.id} value={i.path}>{i.path}</option>)}
          </select>
        </Field>
      )}
      <Field label={`Width: ${Math.round(width * 100)}% of the text width`}>
        <input type="range" min={0.1} max={1} step={0.05} value={width} onChange={(e) => setWidth(+e.target.value)} className="w-full accent-brand-600" />
      </Field>
      <Field label="Caption"><input className={inputCls} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="A descriptive caption" /></Field>
      <Field label="Label" hint="Refer to it with \ref{fig:label}"><input className={inputCls} value={label} onChange={(e) => setLabel(e.target.value.replace(/\s+/g, '-'))} placeholder="diagram" /></Field>
      <p className="text-xs text-slate-500">You need <code>\usepackage{'{graphicx}'}</code> in the preamble. Every template already loads it.</p>
    </Modal>
  );
}

// ---------------- Citation ----------------

interface BibEntry { key: string; type: string; title: string; author: string; year: string }

function parseBib(text: string): BibEntry[] {
  const out: BibEntry[] = [];
  const re = /@(\w+)\s*\{\s*([^,\s]+)\s*,([\s\S]*?)(?=\n\s*@|\s*$)/g;
  let m;
  while ((m = re.exec(text))) {
    if (/^(comment|string|preamble)$/i.test(m[1])) continue;
    const field = (n: string) => (m![3].match(new RegExp(`\\b${n}\\s*=\\s*[{"]([\\s\\S]*?)[}"]\\s*,?\\s*\\n`, 'i'))?.[1] || '').replace(/[{}]/g, '').replace(/\s+/g, ' ');
    out.push({ key: m[2], type: m[1].toLowerCase(), title: field('title'), author: field('author'), year: field('year') || field('date').slice(0, 4) });
  }
  return out;
}

export function CitationModal({ open, onClose, bibTexts, onInsert, onNewBib }: { open: boolean; onClose: () => void; bibTexts: string[]; onInsert: (t: string) => void; onNewBib: () => void }) {
  const entries = useMemo(() => bibTexts.flatMap(parseBib), [bibTexts]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [cmd, setCmd] = useState('cite');
  const shown = entries.filter((e) => !q || `${e.key} ${e.title} ${e.author} ${e.year}`.toLowerCase().includes(q.toLowerCase()));
  const insert = () => {
    if (!sel.length) return;
    onInsert(`\\${cmd}{${sel.join(',')}}`);
    setSel([]);
    onClose();
  };
  return (
    <Modal open={open} eyebrow="Reference · Bibliography" title="Citation" onClose={onClose} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={insert} disabled={!sel.length}>Cite {sel.length || ''}</Button></>}>
      {entries.length === 0 ? (
        <div className="text-sm">
          <p>No references found. Add a <code>.bib</code> file to the project first.</p>
          <Button className="mt-3" onClick={() => { onClose(); onNewBib(); }}>Create references.bib</Button>
        </div>
      ) : (
        <>
          <div className="mb-3 flex gap-2">
            <input className={inputCls} placeholder="Search by author, title, year or key…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            <select className={inputCls + ' w-44'} value={cmd} onChange={(e) => setCmd(e.target.value)} aria-label="Citation command">
              <option value="cite">\cite</option><option value="citep">\citep (natbib)</option><option value="citet">\citet (natbib)</option>
              <option value="parencite">\parencite (biblatex)</option><option value="textcite">\textcite (biblatex)</option><option value="autocite">\autocite (biblatex)</option>
            </select>
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {shown.map((e) => (
              <li key={e.key}>
                <label className="flex cursor-pointer gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input type="checkbox" checked={sel.includes(e.key)} onChange={(ev) => setSel((s) => (ev.target.checked ? [...s, e.key] : s.filter((k) => k !== e.key)))} />
                  <span className="text-sm">
                    <span className="font-medium">{e.title || e.key}</span>
                    <span className="block text-xs text-slate-500">{e.author}{e.year && ` · ${e.year}`} · <code>{e.key}</code></span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}

// ---------------- Project settings ----------------

export function SettingsModal({
  open,
  onClose,
  project,
  files,
  canEdit,
  prefs,
  setPrefs,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  files: ProjectFile[];
  canEdit: boolean;
  prefs: UserPrefs;
  setPrefs: (p: Partial<UserPrefs>) => void;
}) {
  const texFiles = files.filter((f) => /\.tex$/i.test(f.path));
  const set = (data: Partial<Project>) => updateProject(project.id, data).catch((e) => toast(e.message, 'error'));
  return (
    <Modal open={open} eyebrow="Project" title="Settings" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <h3 className="tf-eyebrow mb-3 border-b border-ink pb-1.5 dark:border-slate-300">Project</h3>
      <Field label="Compiler" hint="Use XeLaTeX or LuaLaTeX for system fonts (fontspec) and full Unicode.">
        <select className={inputCls} disabled={!canEdit} value={project.compilerEngine} onChange={(e) => set({ compilerEngine: e.target.value as Engine })}>
          <option value="pdflatex">pdfLaTeX</option>
          <option value="xelatex">XeLaTeX</option>
          <option value="lualatex">LuaLaTeX</option>
        </select>
      </Field>
      <Field label="Main document">
        <select className={inputCls} disabled={!canEdit} value={project.mainFile} onChange={(e) => set({ mainFile: e.target.value })}>
          {texFiles.map((f) => <option key={f.id} value={f.path}>{f.path}</option>)}
          {!texFiles.some((f) => f.path === project.mainFile) && <option value={project.mainFile}>{project.mainFile}</option>}
        </select>
      </Field>
      <label className="mb-4 flex items-center gap-2 text-sm">
        <input type="checkbox" disabled={!canEdit} checked={!!project.haltOnError} onChange={(e) => set({ haltOnError: e.target.checked })} />
        Stop at the first error (otherwise TeXForge keeps going and still gives you a PDF)
      </label>
      <p className="mb-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
        TeX Live 2026 runs in your browser (WebAssembly). TeXForge runs BibTeX or Biber and makeindex automatically
        and reruns LaTeX until references settle. Shell-escape packages such as minted don't work in the browser.
        Use <code>listings</code> instead.
      </p>
      <h3 className="tf-eyebrow mb-3 border-b border-ink pb-1.5 dark:border-slate-300">Editor · just for you</h3>
      <Field label={`Font size: ${prefs.editorFontSize}px`}>
        <input type="range" min={10} max={24} value={prefs.editorFontSize} onChange={(e) => setPrefs({ editorFontSize: +e.target.value })} className="w-full accent-brand-600" />
      </Field>
      <Field label="Theme">
        <select className={inputCls} value={prefs.theme} onChange={(e) => setPrefs({ theme: e.target.value as UserPrefs['theme'] })}>
          <option value="system">Match system</option><option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={prefs.autoCompile} onChange={(e) => setPrefs({ autoCompile: e.target.checked })} />
        Auto-compile when I stop typing
      </label>
    </Modal>
  );
}

// ---------------- Share ----------------

export function ShareModal({ open, onClose, project, user }: { open: boolean; onClose: () => void; project: Project; user: User }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('editor');
  const isOwner = project.ownerId === user.uid;
  const link = project.shareToken ? `${location.origin}/join/${project.id}/${project.shareToken}?role=${project.linkRole || 'viewer'}` : '';
  const err = (e: Error) => toast(e.message, 'error');

  const invite = async () => {
    const e = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return toast('Enter a valid email address', 'error');
    await inviteByEmail(project, e, role).catch(err);
    setEmail('');
    toast(`Invited ${e}. They will see the project on their dashboard when they sign in with that Google account.`);
  };

  return (
    <Modal open={open} eyebrow={`Share · ${project.title}`} title="People and links" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      {!isOwner && <p className="mb-4 border-l-4 border-unam-yellow bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">Only the owner can change sharing.</p>}
      {isOwner && (
        <>
          <Field label="Invite by email">
            <div className="flex gap-2">
              <input className={inputCls} type="email" placeholder="colleague@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && invite()} />
              <select className={inputCls + ' w-28'} value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Role">
                <option value="editor">Editor</option><option value="viewer">Viewer</option>
              </select>
              <Button variant="primary" onClick={invite}>Invite</Button>
            </div>
          </Field>
          <div className="mb-4 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">Anyone with the link</span>
              <select
                className={inputCls + ' w-40'}
                value={project.linkRole || 'off'}
                onChange={(e) => setLinkSharing(project, e.target.value === 'off' ? null : (e.target.value as Role)).catch(err)}
                aria-label="Link sharing"
              >
                <option value="off">Off</option><option value="viewer">Can view</option><option value="editor">Can edit</option>
              </select>
            </div>
            {project.linkRole && link && (
              <div className="mt-2 flex gap-2">
                <input className={inputCls + ' font-mono text-xs'} readOnly value={link} onFocus={(e) => e.target.select()} />
                <Button size="sm" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copied'))}>Copy</Button>
                <Button size="sm" title="Make a new link. The old one stops working." onClick={() => regenerateLink(project).catch(err)}>Reset</Button>
              </div>
            )}
            <p className="mt-2 text-xs text-slate-500">People who open the link must sign in with Google.</p>
          </div>
        </>
      )}
      <h3 className="tf-eyebrow mb-2 border-b border-ink pb-1.5 dark:border-slate-300">People with access</h3>
      <ul className="space-y-2">
        <li className="flex items-center gap-2 text-sm">
          <Avatar name={project.ownerName} className="h-7 w-7" /> <span className="flex-1">{project.ownerName || project.ownerEmail} {project.ownerId === user.uid && '(you)'}</span>
          <span className="text-slate-500">Owner</span>
        </li>
        {Object.entries(project.collaboratorsMap || {}).map(([uid, c]) => (
          <li key={uid} className="flex items-center gap-2 text-sm">
            <Avatar src={c.photoURL} name={c.displayName || c.email} className="h-7 w-7" />
            <span className="flex-1 truncate">{c.displayName || c.email} {uid === user.uid && '(you)'}</span>
            {isOwner ? (
              <>
                <select className="rounded border border-slate-300 bg-transparent px-1 py-0.5 text-sm dark:border-slate-700" value={c.role} onChange={(e) => setCollaboratorRole(project, uid, e.target.value as Role).catch(err)}>
                  <option value="editor">Editor</option><option value="viewer">Viewer</option>
                </select>
                <button className="text-unam-red tf-link" onClick={() => removeCollaborator(project, uid).catch(err)}>Remove</button>
              </>
            ) : uid === user.uid ? (
              <button className="text-unam-red tf-link" onClick={() => removeCollaborator(project, uid).then(onClose).catch(err)}>Leave</button>
            ) : (
              <span className="text-slate-500">{c.role}</span>
            )}
          </li>
        ))}
        {Object.entries(project.invites || {}).map(([em, r]) => (
          <li key={em} className="flex items-center gap-2 text-sm text-slate-500">
            <span className="inline-flex h-7 w-7 items-center justify-center border border-dashed border-slate-400 text-slate-500"><Icon name="mail" className="h-3.5 w-3.5" /></span>
            <span className="flex-1 truncate">{em} · invited</span>
            <span>{r}</span>
            {isOwner && <button className="text-unam-red tf-link" onClick={() => revokeInvite(project, em).catch(err)}>Revoke</button>}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

// ---------------- Prompt (new file / rename) ----------------

export function PromptModal({ open, title, label, initial, hint, confirm, onClose, onSubmit }: { open: boolean; title: string; label: string; initial: string; hint?: string; confirm: string; onClose: () => void; onSubmit: (v: string) => void }) {
  const [v, setV] = useState(initial);
  useEffect(() => { if (open) setV(initial); }, [open, initial]);
  const submit = () => { if (v.trim()) { onSubmit(v.trim()); onClose(); } };
  return (
    <Modal open={open} title={title} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit}>{confirm}</Button></>}>
      <Field label={label} hint={hint}>
        <input className={inputCls + ' font-mono'} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} autoFocus />
      </Field>
    </Modal>
  );
}
