import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTexLog, parseBlg } from '../src/parseLog.js';

const LOG = `This is pdfTeX, Version 3.141592653-2.6-1.40.27 (TeX Live 2025) (preloaded format=pdflatex)
(./main.tex
LaTeX2e <2024-11-01>
(./chapters/intro.tex
./chapters/intro.tex:7: Undefined control sequence.
l.7 \\foo
         bar
)
LaTeX Warning: Reference \`fig:x' on page 1 undefined on input line 22.

Package natbib Warning: Citation \`knuth' on page 1 undefined on input line 30.

Overfull \\hbox (12.3pt too wide) in paragraph at lines 40--42
! Missing $ inserted.
<inserted text>
l.55 a_b
)`;

test('parses file:line errors', () => {
  const { errors } = parseTexLog(LOG, 'main.tex');
  assert.equal(errors[0].file, 'chapters/intro.tex');
  assert.equal(errors[0].line, 7);
  assert.match(errors[0].message, /Undefined control sequence/);
});

test('parses bang errors with l. line', () => {
  const { errors } = parseTexLog(LOG, 'main.tex');
  const e = errors.find((x) => /Missing \$/.test(x.message));
  assert.equal(e.line, 55);
  assert.equal(e.file, 'main.tex');
});

test('parses warnings and bad boxes', () => {
  const { warnings } = parseTexLog(LOG, 'main.tex');
  assert.equal(warnings.find((w) => /Reference/.test(w.message)).line, 22);
  assert.equal(warnings.find((w) => /Citation/.test(w.message)).line, 30);
  assert.equal(warnings.find((w) => w.kind === 'badbox').line, 40);
});

test('parses biber errors', () => {
  const { errors, warnings } = parseBlg('[12] Utils.pm:410> ERROR - BibTeX subsystem: syntax error on line 4\n[13] Biber.pm:1> WARN - Duplicate entry key');
  assert.equal(errors[0].line, 4);
  assert.equal(warnings.length, 1);
});
