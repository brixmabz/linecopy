import { deleteCharForward, redo, selectAll, undo } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { copyCurrentLine } from "../editor/copyGutter";
import { getView } from "../editor/documents";
import { findNext, findPrevious, openFind } from "../editor/searchPanel";
import { resetZoom, toggleSetting, zoomBy } from "../state/settings";
import { useTabs } from "../state/tabs";
import { askGoToLine, showError, showToast, useUi } from "../state/ui";
import {
  closeTab,
  cycleTab,
  exitApp,
  newTab,
  newWindow,
  openFiles,
  saveTab,
  saveTabAs,
} from "./actions";
import { copyText, pasteText } from "./clipboard";

type Run = () => void | Promise<unknown>;

const withView = (run: (view: EditorView) => void | Promise<unknown>): Run => {
  return () => {
    const view = getView();
    if (view) return run(view);
  };
};

/** For menu items: act on the editor, then put the cursor back in it. */
const inEditor = (run: (view: EditorView) => void | Promise<unknown>): Run =>
  withView(async (view) => {
    await run(view);
    view.focus();
  });

const activeId = () => useTabs.getState().activeId;

function insert(view: EditorView, text: string, userEvent: string): void {
  view.dispatch(view.state.replaceSelection(text), { scrollIntoView: true, userEvent });
}

function selectedText(view: EditorView): string {
  const { from, to } = view.state.selection.main;
  return view.state.sliceDoc(from, to);
}

async function goToLine(view: EditorView): Promise<void> {
  const { doc, selection } = view.state;
  const number = await askGoToLine(doc.lineAt(selection.main.head).number, doc.lines);
  if (number !== null) {
    const line = view.state.doc.line(Math.min(number, view.state.doc.lines));
    view.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
  }
}

function timeDate(): string {
  const now = new Date();
  const time = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  // Newer ICU data puts a narrow no-break space before AM/PM.
  return `${time} ${now.toLocaleDateString()}`.replace(/ /g, " ");
}

export const commands = {
  newTab: () => newTab(),
  newWindow,
  open: openFiles,
  save: () => saveTab(activeId()),
  saveAs: () => saveTabAs(activeId()),
  closeTab: () => closeTab(activeId()),
  exit: exitApp,
  nextTab: () => cycleTab(1),
  previousTab: () => cycleTab(-1),

  undo: inEditor((view) => void undo(view)),
  redo: inEditor((view) => void redo(view)),
  cut: inEditor(async (view) => {
    const text = selectedText(view);
    if (!text) return;
    await copyText(text);
    insert(view, "", "delete.cut");
  }),
  copy: inEditor(async (view) => {
    const text = selectedText(view);
    if (text) await copyText(text);
  }),
  paste: inEditor(async (view) => {
    const text = await pasteText();
    if (text) insert(view, text, "input.paste");
  }),
  delete: inEditor((view) => void deleteCharForward(view)),
  selectAll: inEditor((view) => void selectAll(view)),
  copyLine: withView(async (view) => {
    if (await copyCurrentLine(view)) showToast("Copied!");
  }),
  find: withView((view) => openFind(view, false)),
  replace: withView((view) => openFind(view, true)),
  findNext: withView(findNext),
  findPrevious: withView(findPrevious),
  goTo: inEditor(goToLine),
  timeDate: inEditor((view) => insert(view, timeDate(), "input")),

  zoomIn: () => zoomBy(1),
  zoomOut: () => zoomBy(-1),
  zoomReset: resetZoom,
  statusBar: () => toggleSetting("statusBar"),
  wordWrap: () => toggleSetting("wordWrap"),
  lineNumbers: () => toggleSetting("lineNumbers"),
  skipHeaders: () => toggleSetting("skipHeaders"),
} satisfies Record<string, Run>;

export type CommandId = keyof typeof commands;

export function runCommand(id: CommandId): void {
  const run: Run = commands[id];
  Promise.resolve()
    .then(run)
    .catch((error) => showError("Something went wrong", error));
}

/** Clipboard, undo and select-all stay with the focused field or editor. */
const SHORTCUTS: Record<string, CommandId> = {
  "Ctrl+n": "newTab",
  "Ctrl+Shift+n": "newWindow",
  "Ctrl+o": "open",
  "Ctrl+s": "save",
  "Ctrl+Shift+s": "saveAs",
  "Ctrl+w": "closeTab",
  "Ctrl+Tab": "nextTab",
  "Ctrl+Shift+Tab": "previousTab",
  "Ctrl+Shift+c": "copyLine",
  "Ctrl+f": "find",
  "Ctrl+h": "replace",
  "Ctrl+g": "goTo",
  F3: "findNext",
  "Shift+F3": "findPrevious",
  F5: "timeDate",
  "Ctrl+=": "zoomIn",
  "Ctrl++": "zoomIn",
  "Ctrl+Shift++": "zoomIn",
  "Ctrl+-": "zoomOut",
  "Ctrl+0": "zoomReset",
};

/** Browser features that make no sense in a desktop app. */
const BLOCKED = new Set(["Ctrl+r", "Ctrl+Shift+r", "Ctrl+p", "Ctrl+j", "Ctrl+u", "F7", "Ctrl+F5"]);

function chord(event: KeyboardEvent): string {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  return `${event.ctrlKey ? "Ctrl+" : ""}${event.shiftKey ? "Shift+" : ""}${key}`;
}

export function handleShortcut(event: KeyboardEvent): void {
  // AltGr reports Ctrl+Alt; leave it for typing.
  if (event.altKey || event.metaKey || event.isComposing) return;
  const keys = chord(event);
  const id = SHORTCUTS[keys];
  if (!id && !BLOCKED.has(keys)) return;
  event.preventDefault();
  event.stopPropagation();
  if (id && useUi.getState().dialog === null) runCommand(id);
}
