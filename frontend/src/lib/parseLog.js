// Turn a TeX log (run with -file-line-error and a wide max_print_line) into
// structured errors and warnings: { file, line, message, kind, context }.

const FILE_LINE_ERROR = /^(\.?\/?[^:\n]*?\.(?:tex|sty|cls|bib|bbl|ltx|dtx|def|cfg|clo|aux|toc|lof|lot|ind|tikz|pgf)):(\d+): (.*)$/;
const BANG_ERROR = /^! (.*)$/;
const LINE_REF = /^l\.(\d+)\s?(.*)$/;
const LATEX_WARNING = /^((?:La|Pdf|Xe|Lua)?TeX|LaTeX Font|Package [\w.@-]+|Class [\w.@-]+|LaTeX3?) Warning: (.*)$/;
const INPUT_LINE = /on input line (\d+)/;
const BADBOX = /^((?:Over|Under)full \\[hv]box \([^)]*\)[^\n]*?)(?: at lines? (\d+)(?:--\d+)?)?$/;
const PKG_CONT = /^\([\w.@-]+\)\s+(.*)$/;

function normalise(file) {
  if (!file) return file;
  return file.replace(/^\.\//, '').replace(/^\/tmp\/[^/]+\//, '');
}

// Very small file-stack tracker: TeX prints "(./chapter.tex" when it opens a
// file and ")" when it closes it.
function trackFiles(line, stack) {
  const re = /\(([^()\s]*\.[A-Za-z0-9]+)|\)/g;
  let m;
  while ((m = re.exec(line))) {
    if (m[0] === ')') {
      if (stack.length > 1) stack.pop();
    } else {
      stack.push(m[1]);
    }
  }
}

function currentUserFile(stack, mainFile) {
  for (let i = stack.length - 1; i >= 0; i--) {
    const f = stack[i];
    if (f.startsWith('./') || (!f.startsWith('/') && !f.includes('texlive'))) return normalise(f);
  }
  return mainFile;
}

export function parseTexLog(log, mainFile = 'main.tex') {
  const lines = String(log || '').split(/\r?\n/);
  const errors = [];
  const warnings = [];
  const stack = [mainFile];
  const seen = new Set();

  const push = (arr, item) => {
    const key = `${item.kind}|${item.file}|${item.line}|${item.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    arr.push(item);
  };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const fe = raw.match(FILE_LINE_ERROR);
    if (fe) {
      const context = lines.slice(i + 1, i + 6).join('\n');
      push(errors, {
        kind: 'error',
        file: normalise(fe[1]),
        line: Number(fe[2]),
        message: fe[3].trim(),
        context,
      });
      continue;
    }
    const be = raw.match(BANG_ERROR);
    if (be) {
      let line = null;
      for (let j = i + 1; j < Math.min(lines.length, i + 30); j++) {
        const lr = lines[j].match(LINE_REF);
        if (lr) { line = Number(lr[1]); break; }
      }
      push(errors, {
        kind: 'error',
        file: currentUserFile(stack, mainFile),
        line,
        message: be[1].trim(),
        context: lines.slice(i + 1, i + 6).join('\n'),
      });
      continue;
    }
    const w = raw.match(LATEX_WARNING);
    if (w) {
      let message = w[2];
      // Package warnings continue on lines starting with "(pkgname)".
      let j = i + 1;
      while (j < lines.length && PKG_CONT.test(lines[j])) {
        message += ' ' + lines[j].match(PKG_CONT)[1];
        j++;
      }
      const il = message.match(INPUT_LINE);
      push(warnings, {
        kind: 'warning',
        source: w[1],
        file: currentUserFile(stack, mainFile),
        line: il ? Number(il[1]) : null,
        message: message.trim(),
      });
      trackFiles(raw, stack);
      continue;
    }
    const bb = raw.match(BADBOX);
    if (bb) {
      push(warnings, {
        kind: 'badbox',
        file: currentUserFile(stack, mainFile),
        line: bb[2] ? Number(bb[2]) : null,
        message: bb[1].trim(),
      });
      continue;
    }
    trackFiles(raw, stack);
  }
  return { errors, warnings };
}

// biber / bibtex logs (.blg)
export function parseBlg(blg, file = 'references.bib') {
  const errors = [];
  const warnings = [];
  for (const raw of String(blg || '').split(/\r?\n/)) {
    let m;
    if ((m = raw.match(/^\[\d+\]\s+[\w:.]+>\s+ERROR - (.*)$/)) || (m = raw.match(/^ERROR - (.*)$/))) {
      errors.push({ kind: 'error', source: 'biber', file, line: lineOf(m[1]), message: m[1] });
    } else if ((m = raw.match(/^\[\d+\]\s+[\w:.]+>\s+WARN - (.*)$/)) || (m = raw.match(/^WARN - (.*)$/))) {
      warnings.push({ kind: 'warning', source: 'biber', file, line: lineOf(m[1]), message: m[1] });
    } else if ((m = raw.match(/^Warning--(.*)$/))) {
      warnings.push({ kind: 'warning', source: 'bibtex', file, line: null, message: m[1] });
    } else if ((m = raw.match(/^(.*)---line (\d+) of file (.*)$/))) {
      errors.push({ kind: 'error', source: 'bibtex', file: normalise(m[3]), line: Number(m[2]), message: m[1] });
    }
  }
  return { errors, warnings };
}

function lineOf(msg) {
  const m = msg.match(/line (\d+)/);
  return m ? Number(m[1]) : null;
}
