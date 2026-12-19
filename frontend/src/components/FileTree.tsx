import { useMemo, useRef, useState } from 'react';
import type { ProjectFile } from '../lib/types';
import { cx, IconButton } from './ui';

interface Node {
  name: string;
  path: string;
  file?: ProjectFile;
  children: Map<string, Node>;
}

function buildTree(files: ProjectFile[]): Node {
  const root: Node = { name: '', path: '', children: new Map() };
  for (const f of files) {
    const parts = f.path.split('/');
    let node = root;
    parts.forEach((part, i) => {
      const p = parts.slice(0, i + 1).join('/');
      if (!node.children.has(part)) node.children.set(part, { name: part, path: p, children: new Map() });
      node = node.children.get(part)!;
      if (i === parts.length - 1 && part !== '.keep') node.file = f;
    });
  }
  return root;
}

const ICONS: Record<string, string> = { tex: '📝', bib: '📚', sty: '🧩', cls: '🧩', png: '🖼', jpg: '🖼', jpeg: '🖼', pdf: '📕', svg: '🖼', eps: '🖼', ttf: '🔤', otf: '🔤' };
const iconFor = (name: string) => ICONS[name.split('.').pop()?.toLowerCase() || ''] || '📄';

interface Props {
  files: ProjectFile[];
  activeId: string | null;
  mainFile: string;
  dirty: Set<string>;
  canEdit: boolean;
  onOpen: (f: ProjectFile) => void;
  onNewFile: (folder: string) => void;
  onUpload: (files: FileList | File[], folder: string) => void;
  onRename: (f: ProjectFile) => void;
  onDelete: (f: ProjectFile) => void;
  onSetMain: (f: ProjectFile) => void;
}

export default function FileTree(props: Props) {
  const tree = useMemo(() => buildTree(props.files), [props.files]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ x: number; y: number; file: ProjectFile } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const upload = useRef<HTMLInputElement>(null);

  const toggle = (p: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  const render = (node: Node, depth: number): JSX.Element[] => {
    const entries = [...node.children.values()].sort((a, b) => {
      const af = a.file ? 1 : 0;
      const bf = b.file ? 1 : 0;
      return af - bf || a.name.localeCompare(b.name);
    });
    return entries.flatMap((n) => {
      if (n.name === '.keep') return [];
      if (!n.file) {
        const open = !collapsed.has(n.path);
        return [
          <button
            key={'d:' + n.path}
            className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-slate-200 dark:hover:bg-slate-800"
            style={{ paddingLeft: 8 + depth * 14 }}
            onClick={() => toggle(n.path)}
          >
            <span className="w-3 text-xs text-slate-500">{open ? '▾' : '▸'}</span>📁 {n.name}
          </button>,
          ...(open ? render(n, depth + 1) : []),
        ];
      }
      const f = n.file;
      const active = f.id === props.activeId;
      return [
        <button
          key={f.id}
          className={cx(
            'group flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm',
            active ? 'bg-brand-100 font-medium text-brand-800 dark:bg-brand-800/30 dark:text-brand-100' : 'hover:bg-slate-200 dark:hover:bg-slate-800',
          )}
          style={{ paddingLeft: 8 + depth * 14 + 14 }}
          onClick={() => props.onOpen(f)}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, file: f });
          }}
          title={f.path}
        >
          <span aria-hidden>{iconFor(f.name)}</span>
          <span className="truncate">{n.name}</span>
          {f.path === props.mainFile && <span className="text-amber-500" title="Main file">★</span>}
          {props.dirty.has(f.id) && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Unsaved changes" />}
          {props.canEdit && (
            <span
              role="button"
              tabIndex={-1}
              className="ml-auto hidden rounded px-1 text-slate-500 hover:bg-slate-300 group-hover:inline dark:hover:bg-slate-700"
              onClick={(e) => {
                e.stopPropagation();
                const r = (e.target as HTMLElement).getBoundingClientRect();
                setMenu({ x: r.left, y: r.bottom, file: f });
              }}
            >
              ⋯
            </span>
          )}
        </button>,
      ];
    });
  };

  return (
    <div
      className={cx('flex h-full flex-col bg-slate-50 dark:bg-slate-950', dragOver && 'ring-2 ring-inset ring-brand-500')}
      onDragOver={(e) => {
        if (!props.canEdit) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (props.canEdit && e.dataTransfer.files.length) props.onUpload(e.dataTransfer.files, '');
      }}
      onClick={() => setMenu(null)}
    >
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-slate-200 px-2 dark:border-slate-800">
        <span className="mr-auto text-xs font-semibold uppercase tracking-wide text-slate-500">Files</span>
        {props.canEdit && (
          <>
            <IconButton title="New file" onClick={() => props.onNewFile('')}>＋</IconButton>
            <IconButton title="Upload files (or drag and drop here)" onClick={() => upload.current?.click()}>⬆</IconButton>
            <input
              ref={upload}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) props.onUpload(e.target.files, '');
                e.target.value = '';
              }}
            />
          </>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto p-1.5" aria-label="Project files">
        {render(tree, 0)}
        {props.canEdit && <p className="mt-4 px-2 text-xs text-slate-400">Drag images, .bib, .sty or .cls files here to upload them.</p>}
      </nav>
      {menu && (
        <div
          className="fixed z-50 w-48 rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-xl dark:border-slate-700 dark:bg-slate-900"
          style={{ left: menu.x, top: menu.y }}
          onMouseLeave={() => setMenu(null)}
        >
          {[
            ['Open', () => props.onOpen(menu.file)],
            ...(props.canEdit
              ? [
                  ...(/\.tex$/i.test(menu.file.path) ? [['Set as main file', () => props.onSetMain(menu.file)] as const] : []),
                  ['Rename / move', () => props.onRename(menu.file)] as const,
                  ['New file in this folder', () => props.onNewFile(menu.file.path.includes('/') ? menu.file.path.replace(/\/[^/]+$/, '/') : '')] as const,
                  ['Delete', () => props.onDelete(menu.file)] as const,
                ]
              : []),
          ].map(([label, fn]) => (
            <button
              key={label as string}
              className={cx('block w-full rounded-md px-2.5 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800', label === 'Delete' && 'text-red-600')}
              onClick={() => {
                setMenu(null);
                (fn as () => void)();
              }}
            >
              {label as string}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
