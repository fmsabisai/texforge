import { useMemo, useRef, useState } from 'react';
import type { ProjectFile } from '../lib/types';
import { cx, Icon, IconButton, type IconName } from './ui';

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

const ICONS: Record<string, IconName> = { tex: 'fileTex', bib: 'book', sty: 'puzzle', cls: 'puzzle', png: 'image', jpg: 'image', jpeg: 'image', pdf: 'file', svg: 'image', eps: 'image', ttf: 'type', otf: 'type' };
const iconFor = (name: string): IconName => ICONS[name.split('.').pop()?.toLowerCase() || ''] || 'file';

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
            className="flex w-full items-center gap-1.5 py-1.5 pr-2 text-left text-[13px] font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900"
            style={{ paddingLeft: 10 + depth * 14 }}
            onClick={() => toggle(n.path)}
          >
            <Icon name={open ? 'chevronDown' : 'chevronRight'} className="h-3 w-3 text-slate-400" />
            <Icon name="folder" className="h-4 w-4 text-slate-500" /> {n.name}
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
            'group relative flex w-full items-center gap-2 py-1.5 pr-2 text-left text-[13px]',
            active
              ? 'bg-white font-semibold text-ink before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-unam-red dark:bg-slate-900 dark:text-white'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-900',
          )}
          style={{ paddingLeft: 10 + depth * 14 + 15 }}
          onClick={() => props.onOpen(f)}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenu({ x: e.clientX, y: e.clientY, file: f });
          }}
          title={f.path}
        >
          <Icon name={iconFor(f.name)} className={cx('h-4 w-4', active ? 'text-unam-red' : 'text-slate-400')} />
          <span className="truncate">{n.name}</span>
          {f.path === props.mainFile && <span className="shrink-0 bg-ink px-1 text-[8.5px] font-bold uppercase tracking-[.15em] text-unam-yellow dark:bg-unam-yellow dark:text-ink" title="Main file: this is what gets compiled">Main</span>}
          {props.dirty.has(f.id) && <span className="ml-auto h-2 w-2 shrink-0 bg-unam-yellow" title="Unsaved changes" />}
          {props.canEdit && (
            <span
              role="button"
              tabIndex={-1}
              className="ml-auto hidden px-1 text-slate-500 hover:bg-slate-200 hover:text-ink group-hover:inline dark:hover:bg-slate-700"
              onClick={(e) => {
                e.stopPropagation();
                const r = (e.target as HTMLElement).getBoundingClientRect();
                setMenu({ x: r.left, y: r.bottom, file: f });
              }}
            >
              <Icon name="more" className="h-4 w-4" strokeWidth={2.6} />
            </span>
          )}
        </button>,
      ];
    });
  };

  return (
    <div
      className={cx('flex h-full flex-col bg-slate-50 dark:bg-slate-950', dragOver && 'outline-2 -outline-offset-4 outline-dashed outline-unam-red')}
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
      <div className="tf-runhead !bg-slate-50 !pr-1 dark:!bg-slate-950">
        <span className="tf-eyebrow mr-auto">Files <span className="ml-1 tabular-nums text-slate-400">{props.files.filter((f) => !f.path.endsWith('.keep')).length}</span></span>
        {props.canEdit && (
          <>
            <IconButton title="New file" onClick={() => props.onNewFile('')}><Icon name="plus" /></IconButton>
            <IconButton title="Upload files (or drag and drop here)" onClick={() => upload.current?.click()}><Icon name="upload" /></IconButton>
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
      <nav className="flex-1 overflow-y-auto py-1.5" aria-label="Project files">
        {render(tree, 0)}
        {props.canEdit && (
          <div className="mx-3 mt-5 border border-dashed border-slate-300 px-3 py-3 text-center text-[11.5px] leading-snug text-slate-400 dark:border-slate-700">
            <Icon name="upload" className="mx-auto mb-1 h-4 w-4" />
            Drop images, .bib, .sty or .cls files here
          </div>
        )}
      </nav>
      {menu && (
        <div
          className="tf-print fixed z-50 w-52 border border-ink bg-white py-1 text-[13px] dark:border-slate-600 dark:bg-slate-900"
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
              className={cx('block w-full px-3.5 py-1.5 text-left hover:bg-unam-yellow hover:text-ink', label === 'Delete' && 'mt-1 border-t border-slate-200 text-unam-red dark:border-slate-700')}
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
