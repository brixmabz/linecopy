# LineCopy

A Windows 11 Notepad look-alike with a copy button on every line.
Tauri 2, React, TypeScript (strict), Vite, CodeMirror 6.

## Install

Download the latest `LineCopy_x.y.z_x64-setup.exe` from the Releases page and run
it. It needs 64-bit Windows 10 or 11 and no admin rights. The installer isn't
code-signed, so SmartScreen may warn: choose **More info**, then **Run anyway**.

To update, close LineCopy and run the newer installer over the old version.

## Build prerequisites (once, in PowerShell)

```powershell
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
# WebView2 ships with Windows 11. Only if it is missing:
winget install --id Microsoft.EdgeWebView2Runtime -e
```

Node 22.12+ is also required. Open a new terminal afterwards so `cargo` is on
PATH, then check with `rustc -V` and `npm run tauri info`.

## Run and build

```powershell
npm install
npm run tauri dev      # development, hot reload
npm run tauri build    # release
```

The build writes `src-tauri\target\release\linecopy.exe` and an installer in
`src-tauri\target\release\bundle\nsis\`. The installer adds LineCopy to
"Open with" for .txt files without changing the default app.

The project was scaffolded with:

```powershell
npm create tauri-app@latest linecopy -- --template react-ts --manager npm --identifier com.linecopy.notepad --yes
npm install zustand @codemirror/state @codemirror/view @codemirror/commands @codemirror/search @tauri-apps/plugin-dialog @tauri-apps/plugin-fs @tauri-apps/plugin-clipboard-manager
```

## Layout

- `src/editor/`: CodeMirror (copyGutter, theme, searchPanel, setup) and documents.ts, which holds one editor state per tab
- `src/components/`: TitleBar, Tabs, MenuBar, Editor, StatusBar, Dialog
- `src/state/`: Zustand stores (tabs, settings, ui)
- `src/lib/`: commands and shortcuts, file actions, session restore, encodings
- `src-tauri/`: window config, permissions, Rust entry point, installer hooks

Open tabs, including unsaved text, are stored in `%APPDATA%\com.linecopy.notepad\sessions`.
