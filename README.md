<p align="center"><img src="frontend/public/brand/unam-logo-vertical.png" alt="University of Namibia" width="120"></p>

# UNAM TeXForge

**The University of Namibia's unlimited, open, Overleaf-style LaTeX studio. TeX Live 2026 runs in your browser.**

**Web app:** https://texforge-studio.web.app &nbsp;·&nbsp; **Windows installers:** [latest release](https://github.com/fmsabisai/texforge/releases/latest) &nbsp;·&nbsp; **License:** MIT

Sign in with any Google account and start writing. Your projects sync to Firebase. Compiling happens on your own computer with a WebAssembly build of TeX Live 2026, so there is no server, no queue, no timeout and no cost.

## Features

- **Overleaf-style workspace:** a file tree, editor and live PDF in three resizable panes, with light and dark themes.
- **CodeMirror 6 editor:** LaTeX highlighting, bracket matching, folding for environments and sections, and autocomplete. Autocomplete covers commands, `\begin{…}` environments, Greek letters and math symbols, `\cite{}` keys read from your `.bib` files, `\ref{}` labels, and project files.
- **Compile-log markers:** errors and warnings from the log appear in the editor gutter.
- **Formatting toolbar:**
  - Bold, italic, headings and lists
  - Math inserter with symbol palette
  - Table generator
  - Figure upload and insert
  - Citation picker
  - Cross-references, footnotes, links and comment toggle
- **PDF.js viewer:** continuous scroll, zoom, fit-to-width, page jump and download. It keeps your scroll position across recompiles.
- **SyncTeX:** double-click the PDF to jump to the source line, or press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>J</kbd> (⇥) to jump from the editor to the PDF.
- **Readable compile log:** separate Errors, Warnings and Raw log tabs. Each entry links to its line, and common beginner errors get a plain-English hint.
- **Three engines:** pdfLaTeX, XeLaTeX and LuaLaTeX. BibTeX, Biber and makeindex run automatically, and LaTeX reruns until references settle.
- **Templates:**
  - Blank
  - IEEE conference paper
  - University report (chapters + biblatex)
  - Beamer
  - CV
  - Lab handout
- **Dashboard:** create, rename, duplicate, search and delete projects, import a ZIP, or export one as a ZIP.
- **Auto-save** to Firestore after you pause typing, with an optional **auto-compile**.
- **Sharing:** invite people by email, or turn on a share link, as an **Editor** or **Viewer**.
- **Keyboard shortcuts:** <kbd>Ctrl</kbd>+<kbd>S</kbd> saves and compiles, <kbd>Ctrl</kbd>+<kbd>Enter</kbd> compiles, <kbd>Ctrl</kbd>+<kbd>B</kbd> and <kbd>Ctrl</kbd>+<kbd>I</kbd> apply bold and italic.
- **Install on Windows x64 and ARM64 (Snapdragon X):**
  - The **PWA** installs from Edge or Chrome.
  - Native **Tauri v2** installers (`.exe` and `.msi`) are built by GitHub Actions.

## Architecture

```
 Browser / PWA / Tauri (WebView2)
 ┌───────────────────────────────────────────────────────────┐
 │ React + CodeMirror 6 + PDF.js                              │
 │      │ files, sharing, prefs          │ compile            │
 │      ▼                                ▼                    │
 │  Firebase JS SDK              Web Worker: BusyTeX WASM     │
 └──────┼────────────────────────────────┼───────────────────┘
        ▼                                ▼ (downloaded once, cached in IndexedDB)
  Firebase (Spark, free)          GitHub Pages (free, CORS)
  · Auth: Google sign-in          · busytex.wasm (31 MB)
  · Firestore: projects, files,   · TeX Live 2026 bundles: basic 88 MB,
    binary chunks, sharing          recommended 192 MB, extra 326 MB
  · Hosting: the web app          · biber.wasm
```

| Path | What it is |
|---|---|
| `frontend/` | React 18 + TypeScript + Vite + Tailwind CSS 4 + vite-plugin-pwa |
| `frontend/public/tex/busytex-worker.js` | Same-origin worker shim that loads the BusyTeX pipeline from the asset CDN |
| `frontend/public/texmf/` | Classes that the WASM bundles lack, added automatically when used (IEEEtran, LPPL) |
| `src-tauri/` | Tauri v2 desktop shell. It opens the live web app in WebView2. |
| `compiler-service/` | **Optional** Docker image with full TeX Live and latexmk, for self-hosting. Set `VITE_COMPILER_URL` to use it. |
| `firestore.rules` | Security rules: owner, editor, viewer, email invites and share links |
| `.github/workflows/` | CI, web deploy, TeX asset publishing to Pages, and Windows x64/ARM64 releases |

### Data model (Firestore)

- `users/{uid}`: `displayName`, `email`, `photoURL`, `preferences {theme, editorFontSize, autoCompile}`
- `projects/{id}`: `ownerId`, `collaboratorIds`, `collaboratorsMap {uid: {role}}`, `invites {email: role}`, `inviteEmails`, `shareToken`, `linkRole`, `title`, `mainFile`, `compilerEngine`, `createdAt`, `updatedAt`
- `projects/{id}/files/{fileId}`: `path`, `name`, `type (text|binary)`, `content` (text), `chunks`, `size`, `updatedAt`
- `projects/{id}/files/{fileId}/chunks/{n}`: `data` (Bytes, up to 900 KB). Images, fonts and very large files are stored this way. Cloud Storage would require a paid plan.

The last compiled PDF is cached per project in the browser's IndexedDB.

## What works, and the trade-offs

Compiling in the browser keeps TeXForge free, but it differs from a server-side TeX Live:

- **Packages:** the TeX Live 2026 bundles hold about 4,600 classes and packages, among them TikZ, PGFPlots, biblatex/Biber, beamer, tcolorbox, listings, fontspec, booktabs and natbib. The worker downloads only the bundles your `\usepackage` lines need. biblatex includes only the standard styles (`numeric`, `authoryear`, `alphabetic`, `authortitle`, `verbose`…), not contributed ones such as `ieee` or `apa`.
- **No shell-escape:** `minted`, `\write18` and `--shell-escape` tools don't work. Use `listings` for code.
- **First compile downloads 120–450 MB** of TeX Live, depending on the packages used. After that it's cached and compiles take 3–30 s on a typical laptop.
- **Halt on error:** a fatal LaTeX error stops the run without a PDF. The log shows the line to fix.
- **Free-tier quotas:** Firestore Spark allows 1 GiB of storage, 20k writes and 50k reads a day. Hosting allows 10 GB of storage and 360 MB of transfer a day. GitHub Pages allows about 100 GB a month.

Need full TeX Live with shell-escape? Deploy `compiler-service/` (for example to Cloud Run with `--memory 4Gi --cpu 2 --timeout 300`). Then build the frontend with `VITE_COMPILER_URL=<service url>`.

## Develop locally

```bash
cd frontend
npm install
cp .env.example .env.development.local   # then fill in your Firebase web config
npm run dev                               # http://localhost:5173
```

`VITE_TEX_ASSETS_URL` sets where the engine loads from. To work offline, run `npx texlyre-busytex download-assets ./assets`. Then serve `./assets` with CORS and point the variable at `…/busytex`. `http://localhost:5173/tex-test.html?engine=pdflatex|xelatex|lualatex` is a self-test page. It compiles `frontend/test-e2e/`, a TikZ + PGFPlots + biblatex/Biber document.

## Deploy your own

1. `firebase projects:create <id>` → `firebase apps:create web` → copy the config into `frontend/.env.production`.
2. Firebase console → Authentication → enable **Google**. If your auth domain is `<id>.web.app`, add `https://<id>.web.app/__/auth/handler` as an authorized redirect URI on the OAuth web client.
3. `cd frontend && npm run build && cd .. && firebase deploy --only hosting,firestore`
4. GitHub → Settings → Pages → Source: **GitHub Actions**. Then run **Publish TeX Live WASM assets**.
5. Optional: add a `FIREBASE_SERVICE_ACCOUNT` secret so `deploy-web.yml` deploys on every push to `main`.

### Desktop installers

`release-desktop.yml` runs when you push a `v*` tag or start it manually. It builds the Tauri shell with:

- `windows-latest` for **x86_64-pc-windows-msvc**
- `windows-11-arm` for **aarch64-pc-windows-msvc**

It uploads the `.exe` (NSIS) and `.msi` (WiX) installers to the GitHub Release. The Download page in the app lists them for the visitor's architecture.

## UNAM branding

The look follows the UNAM Brand Style Guide, the same way as the other UNAM apps:

- **Logo:** the official primary lock-up, unaltered, always on a white field with clear space around it (`frontend/public/brand/`). The favicon and app icons use the UNAM symbol (book and sun) cut from the same file, unrecoloured, on white.
- **Colour:** red `#E11B22`, yellow `#FEC017` and Cool Gray 9 `#6D6F71`. Red is never tinted; neutral greys are used for light backgrounds instead. Light theme is the default, and dark mode stays available.
- **Type:** Century Gothic, then Arial, the guide's fonts for electronic media. Avalon (headings) and Gotham Book (taglines) are used where a licensed copy is installed; the font files are not part of this repository.
- **Presentation ("Academic Press"):** the interface borrows from print rather than from a UI kit: square corners, hairline and three-rule (booktabs) tables, small-caps running heads, numbered entries, a yellow highlighter for emphasis, red bookmark bars for the active item, flat offset "print" shadows, line icons instead of emoji, and the product name set like the TeX logo.
- **Templates:** the UNAM Report, UNAM Beamer Slides and UNAM Lab Handout templates use the UNAM colours and include the logo.

The UNAM name and logo belong to the University of Namibia.

## Licenses

TeXForge's own code is **MIT**. The in-browser engine is [TeXlyre BusyTeX](https://github.com/TeXlyre/texlyre-busytex), licensed **AGPL-3.0-or-later**, which builds on [BusyTeX](https://github.com/busytex/busytex) (MIT) and TeX Live (various free licenses). TeXForge loads it at runtime from the public asset bundle, and its worker shim keeps the AGPL notice. If you run a modified copy as a service, publish your changes, which this public repo already does. `IEEEtran.cls` and `IEEEtran.bst` are distributed unmodified under the LPPL.
