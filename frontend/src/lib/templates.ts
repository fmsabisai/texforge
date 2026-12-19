import type { Engine } from './types';

export interface Template {
  id: string;
  name: string;
  description: string;
  icon: string;
  engine: Engine;
  mainFile: string;
  files: { path: string; content: string }[];
  /** Binary files fetched from the app's own /public folder when the project is created. */
  assets?: { path: string; url: string }[];
}

/** UNAM Brand Style Guide colours, for templates. */
const UNAM_COLOURS = `\\definecolor{unamred}{HTML}{E11B22}
\\definecolor{unamyellow}{HTML}{FEC017}
\\definecolor{unamgrey}{HTML}{6D6F71}`;

const BIB = `@book{knuth1984,
  author    = {Donald E. Knuth},
  title     = {The {\\TeX}book},
  publisher = {Addison-Wesley},
  year      = {1984}
}

@book{lamport1994,
  author    = {Leslie Lamport},
  title     = {{\\LaTeX}: A Document Preparation System},
  edition   = {2},
  publisher = {Addison-Wesley},
  year      = {1994}
}

@article{shannon1948,
  author  = {Claude E. Shannon},
  title   = {A Mathematical Theory of Communication},
  journal = {Bell System Technical Journal},
  volume  = {27},
  number  = {3},
  pages   = {379--423},
  year    = {1948}
}
`;

export const TEMPLATES: Template[] = [
  {
    id: 'blank',
    name: 'Blank Document',
    description: 'A clean article with the essentials loaded.',
    icon: '📄',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    files: [
      {
        path: 'main.tex',
        content: `\\documentclass[11pt]{article}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage{amsmath, amssymb}
\\usepackage{graphicx}
\\usepackage[margin=2.5cm]{geometry}
\\usepackage{hyperref}

\\title{My Document}
\\author{Your Name}
\\date{\\today}

\\begin{document}
\\maketitle

\\section{Introduction}
Start writing here. Press \\textbf{Ctrl+Enter} to compile.

\\end{document}
`,
      },
    ],
  },
  {
    id: 'ieee',
    name: 'Academic Article (IEEE)',
    description: 'Two-column IEEEtran conference paper with BibTeX.',
    icon: '🎓',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    files: [
      {
        path: 'main.tex',
        content: `\\documentclass[conference]{IEEEtran}
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{xcolor}
\\usepackage{hyperref}

\\begin{document}

\\title{A Study of Something Interesting}

\\author{\\IEEEauthorblockN{First Author}
\\IEEEauthorblockA{\\textit{Department of Computing} \\\\
\\textit{University Name}\\\\
City, Country \\\\
first.author@example.edu}
\\and
\\IEEEauthorblockN{Second Author}
\\IEEEauthorblockA{\\textit{Department of Engineering} \\\\
\\textit{University Name}\\\\
City, Country \\\\
second.author@example.edu}}

\\maketitle

\\begin{abstract}
This template shows the structure of an IEEE conference paper. Replace this
text with a short summary of your problem, method, and results.
\\end{abstract}

\\begin{IEEEkeywords}
LaTeX, typesetting, template
\\end{IEEEkeywords}

\\section{Introduction}
Information theory began with Shannon~\\cite{shannon1948}. Typesetting
scientific text well is described by Knuth~\\cite{knuth1984} and
Lamport~\\cite{lamport1994}.

\\section{Method}\\label{sec:method}
The energy is given by
\\begin{equation}
  E = mc^2. \\label{eq:energy}
\\end{equation}
Equation~\\eqref{eq:energy} is famous.

\\section{Results}
\\begin{table}[htbp]
\\caption{Example results}
\\centering
\\begin{tabular}{lcc}
\\hline
Method & Accuracy & Time (s) \\\\
\\hline
Baseline & 0.81 & 12 \\\\
Ours & \\textbf{0.93} & 9 \\\\
\\hline
\\end{tabular}
\\label{tab:results}
\\end{table}

\\section{Conclusion}
Summarise your findings here.

\\bibliographystyle{IEEEtran}
\\bibliography{references}

\\end{document}
`,
      },
      { path: 'references.bib', content: BIB },
    ],
  },
  {
    id: 'report',
    name: 'UNAM Report',
    description: 'UNAM title page with logo, contents, chapters, biblatex.',
    icon: '🏛️',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    files: [
      {
        path: 'main.tex',
        content: `\\documentclass[12pt,a4paper]{report}
\\usepackage[T1]{fontenc}
\\usepackage{lmodern}
\\usepackage[margin=2.5cm]{geometry}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}
\\usepackage{booktabs}
\\usepackage{setspace}
\\usepackage[backend=biber,style=authoryear]{biblatex}
\\addbibresource{references.bib}
\\usepackage{xcolor}
${UNAM_COLOURS}
\\usepackage[colorlinks=true,linkcolor=unamred,citecolor=unamred,urlcolor=unamred]{hyperref}
\\onehalfspacing

\\begin{document}

\\begin{titlepage}
  \\centering
  % Official UNAM logo: keep it unaltered, on white, with clear space around it.
  \\includegraphics[width=4cm]{figures/unam-logo.png}\\par
  \\vspace{0.8cm}
  {\\large Faculty of Science\\par}
  {\\color{unamgrey}\\rule{0.6\\textwidth}{0.4pt}\\par}
  \\vspace{2.5cm}
  {\\huge\\bfseries\\color{unamred} Project Report Title\\par}
  \\vspace{1.5cm}
  {\\Large Student Name\\par}
  {\\large Student Number: 000000000\\par}
  \\vfill
  {\\large Supervisor: Dr.\\ Name\\par}
  \\vspace{1cm}
  {\\large \\today\\par}
\\end{titlepage}

\\begin{abstract}
Write a one-paragraph summary of the report.
\\end{abstract}

\\tableofcontents
\\listoffigures
\\listoftables

\\input{chapters/introduction}
\\input{chapters/method}

\\printbibliography[heading=bibintoc]

\\end{document}
`,
      },
      {
        path: 'chapters/introduction.tex',
        content: `\\chapter{Introduction}\\label{ch:intro}
This chapter introduces the problem. Earlier work includes \\textcite{shannon1948}
and the typesetting classics \\parencite{knuth1984, lamport1994}.

\\section{Objectives}
\\begin{enumerate}
  \\item First objective.
  \\item Second objective.
\\end{enumerate}
`,
      },
      {
        path: 'chapters/method.tex',
        content: `\\chapter{Method}\\label{ch:method}
\\begin{table}[ht]
  \\centering
  \\caption{Parameters used}
  \\begin{tabular}{lr}
    \\toprule
    Parameter & Value \\\\
    \\midrule
    Learning rate & 0.01 \\\\
    Epochs & 50 \\\\
    \\bottomrule
  \\end{tabular}
\\end{table}
`,
      },
      { path: 'references.bib', content: BIB },
    ],
    assets: [{ path: 'figures/unam-logo.png', url: '/brand/unam-logo-vertical.png' }],
  },
  {
    id: 'beamer',
    name: 'UNAM Beamer Slides',
    description: 'Slides with overlays, blocks, columns and TikZ.',
    icon: '📊',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    files: [
      {
        path: 'main.tex',
        content: `\\documentclass[aspectratio=169]{beamer}
\\usetheme{Madrid}
${UNAM_COLOURS}
\\setbeamercolor{structure}{fg=unamred}
\\setbeamercolor{palette primary}{bg=unamred,fg=white}
\\setbeamercolor{palette secondary}{bg=unamred!85!black,fg=white}
\\setbeamercolor{palette tertiary}{bg=unamred!70!black,fg=white}
\\setbeamercolor{title}{bg=unamred,fg=white}
\\setbeamercolor{frametitle}{bg=white,fg=unamred}
\\setbeamercolor{block title}{bg=unamred,fg=white}
\\setbeamercolor{block body}{bg=unamgrey!10}
\\setbeamercolor{item projected}{bg=unamred}
\\setbeamertemplate{itemize item}{\\color{unamyellow}\\textbullet}
% Official UNAM logo, on the white title slide only.
\\titlegraphic{\\includegraphics[height=2.2cm]{figures/unam-logo.png}}
\\usepackage{tikz}
\\usepackage{booktabs}

\\title{My Presentation}
\\subtitle{Made with TeXForge}
\\author{Your Name}
\\institute{University of Namibia}
\\date{\\today}

\\begin{document}

\\frame{\\titlepage}

\\begin{frame}{Outline}
  \\tableofcontents
\\end{frame}

\\section{Introduction}
\\begin{frame}{Why this matters}
  \\begin{itemize}
    \\item<1-> First point
    \\item<2-> Second point appears on click
    \\item<3-> Third point
  \\end{itemize}
\\end{frame}

\\section{Results}
\\begin{frame}{Two columns}
  \\begin{columns}
    \\column{0.5\\textwidth}
      \\begin{block}{Equation}
        \\[ \\int_0^1 x^2\\,dx = \\frac{1}{3} \\]
      \\end{block}
    \\column{0.5\\textwidth}
      \\begin{tikzpicture}
        \\draw[thick,->] (0,0) -- (3,0) node[right] {$x$};
        \\draw[thick,->] (0,0) -- (0,2) node[above] {$y$};
        \\draw[blue,thick,domain=0:2.8] plot (\\x,{0.2*\\x*\\x});
      \\end{tikzpicture}
  \\end{columns}
\\end{frame}

\\begin{frame}{Thank you}
  \\centering\\Large Questions?
\\end{frame}

\\end{document}
`,
      },
    ],
    assets: [{ path: 'figures/unam-logo.png', url: '/brand/unam-logo-vertical.png' }],
  },
  {
    id: 'cv',
    name: 'CV / Resume',
    description: 'A clean one-page CV with a coloured accent.',
    icon: '🧑‍💼',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    files: [
      {
        path: 'main.tex',
        content: `\\documentclass[11pt,a4paper]{article}
\\usepackage[T1]{fontenc}
\\usepackage[margin=1.8cm]{geometry}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage{enumitem}
\\usepackage{tabularx}
\\usepackage[hidelinks]{hyperref}
\\definecolor{accent}{HTML}{0F766E}
\\pagestyle{empty}
\\setlength{\\parindent}{0pt}
\\titleformat{\\section}{\\large\\bfseries\\color{accent}}{}{0em}{}[\\titlerule]
\\titlespacing{\\section}{0pt}{12pt}{6pt}
\\setlist[itemize]{leftmargin=*, nosep, topsep=2pt}

\\newcommand{\\entry}[4]{%
  \\textbf{#1} \\hfill #2\\\\
  \\textit{#3}\\\\[-2pt]
  #4\\vspace{6pt}}

\\begin{document}

{\\Huge\\bfseries Your Name}\\\\[4pt]
\\href{mailto:you@example.com}{you@example.com} \\,|\\, +000 000 0000 \\,|\\,
\\href{https://github.com/you}{github.com/you} \\,|\\, City, Country

\\section{Profile}
Concise summary of who you are and what you are looking for.

\\section{Experience}
\\entry{Software Engineer}{2023 -- present}{Company Name, City}{%
\\begin{itemize}
  \\item Built a feature used by 10\\,000 people.
  \\item Reduced build time by 40\\%.
\\end{itemize}}

\\entry{Intern}{2022}{Another Company, City}{%
\\begin{itemize}
  \\item Wrote tests and documentation.
\\end{itemize}}

\\section{Education}
\\entry{BSc Computer Science}{2019 -- 2022}{University Name}{First class honours.}

\\section{Skills}
\\begin{tabularx}{\\textwidth}{@{}lX@{}}
  \\textbf{Languages} & Python, C, TypeScript, \\LaTeX \\\\
  \\textbf{Tools} & Git, Docker, Linux \\\\
\\end{tabularx}

\\end{document}
`,
      },
    ],
  },
  {
    id: 'lab',
    name: 'UNAM Lab Handout',
    description: 'Course handout with exercises, code listings and boxes.',
    icon: '🧪',
    engine: 'pdflatex',
    mainFile: 'main.tex',
    files: [
      {
        path: 'main.tex',
        content: `\\documentclass[11pt,a4paper]{article}
\\usepackage[T1]{fontenc}
\\usepackage[margin=2.2cm]{geometry}
\\usepackage{amsmath}
\\usepackage{xcolor}
\\usepackage{listings}
\\usepackage[most]{tcolorbox}
\\usepackage{enumitem}
\\usepackage{fancyhdr}
\\usepackage{hyperref}

${UNAM_COLOURS}
\\usepackage{graphicx}
\\pagestyle{fancy}
\\fancyhf{}
\\renewcommand{\\headrule}{{\\color{unamyellow}\\hrule height 1.5pt}}
\\lhead{\\color{unamgrey}University of Namibia \\textperiodcentered\\ Course Code -- Lab 1}
\\rhead{\\today}
\\cfoot{\\thepage}

\\lstset{basicstyle=\\ttfamily\\small, frame=single, backgroundcolor=\\color{gray!8},
  keywordstyle=\\color{unamred}\\bfseries, commentstyle=\\color{gray}, numbers=left,
  numberstyle=\\tiny, breaklines=true}

\\newtcolorbox{goal}{colback=white, colframe=unamred, title=Learning goals}
\\newtcolorbox{tip}{colback=unamyellow!12, colframe=unamyellow!80!black, coltitle=black, title=Tip}
\\newcounter{exercise}
\\newenvironment{exercise}{\\refstepcounter{exercise}\\par\\medskip\\noindent\\textbf{Exercise \\theexercise.}\\ }{\\par\\medskip}

\\begin{document}

\\noindent
\\begin{minipage}[c]{2.2cm}\\includegraphics[width=\\linewidth]{figures/unam-logo.png}\\end{minipage}\\hfill
\\begin{minipage}[c]{0.75\\textwidth}\\raggedleft
  {\\LARGE\\bfseries\\color{unamred} Lab 1: Getting Started}\\\\[4pt]
  {\\large\\color{unamgrey} Course Name}
\\end{minipage}
\\par\\medskip

\\begin{goal}
\\begin{itemize}[nosep]
  \\item Compile and run a first program.
  \\item Read input and print output.
\\end{itemize}
\\end{goal}

\\section*{Background}
A minimal C program:
\\begin{lstlisting}[language=C]
#include <stdio.h>

int main(void) {
    printf("Hello, world!\\n");   /* print a greeting */
    return 0;
}
\\end{lstlisting}

\\begin{tip}
Compile with \\texttt{gcc -Wall hello.c -o hello}.
\\end{tip}

\\section*{Exercises}
\\begin{exercise}
Modify the program to print your name.
\\end{exercise}

\\begin{exercise}
Read two integers $a$ and $b$ and print $a+b$ and $a \\times b$.
\\end{exercise}

\\end{document}
`,
      },
    ],
    assets: [{ path: 'figures/unam-logo.png', url: '/brand/unam-logo-vertical.png' }],
  },
];

export const NEW_FILE_SNIPPETS: Record<string, string> = {
  tex: '% New file\n',
  bib: '% BibTeX database\n',
  sty: '\\NeedsTeXFormat{LaTeX2e}\n\\ProvidesPackage{mypackage}[2026/01/01 v1.0]\n\n\\endinput\n',
  cls: '\\NeedsTeXFormat{LaTeX2e}\n\\ProvidesClass{myclass}[2026/01/01 v1.0]\n\\LoadClass{article}\n\n\\endinput\n',
};
