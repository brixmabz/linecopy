import { redoDepth, undoDepth } from "@codemirror/commands";
import { searchPanelOpen } from "@codemirror/search";
import { EditorState, Text, type StateEffect } from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import { copyText } from "../lib/clipboard";
import { getTab, updateTab, useTabs } from "../state/tabs";
import { useSettings } from "../state/settings";
import { useUi } from "../state/ui";
import { clearCopied, clearHover } from "./copyGutter";
import { closeFind, reopenFind } from "./searchPanel";
import { editorExtensions, settingsEffects } from "./setup";

/** One EditorState per tab; a single EditorView shows the active one. */
interface Doc {
  state: EditorState;
  /** Contents on disk (or empty), for the unsaved dot. */
  saved: Text;
  scroll?: StateEffect<unknown>;
}

const docs = new Map<string, Doc>();
let view: EditorView | null = null;
let shownId = "";
let onDocChange: () => void = () => {};

export function setDocChangeListener(listener: () => void): void {
  onDocChange = listener;
}

export function getView(): EditorView | null {
  return view;
}

function toText(text: string): Text {
  return Text.of(text.split(/\r\n?|\n/));
}

/** `saved` omitted means the document matches what is on disk. */
export function createDoc(id: string, text: string, saved?: string, cursor = 0): void {
  const doc = toText(text);
  const anchor = Math.min(Math.max(0, cursor), doc.length);
  docs.set(id, {
    state: EditorState.create({
      doc,
      selection: { anchor },
      extensions: editorExtensions(useSettings.getState(), copyText, handleUpdate),
    }),
    saved: saved === undefined ? doc : toText(saved),
  });
}

export function deleteDoc(id: string): void {
  docs.delete(id);
}

export function getDocState(id: string): EditorState | undefined {
  return id === shownId && view ? view.state : docs.get(id)?.state;
}

export function getSavedText(id: string): string | undefined {
  return docs.get(id)?.saved.toString();
}

export function markSaved(id: string, saved: Text): void {
  const doc = docs.get(id);
  if (!doc) return;
  doc.saved = saved;
  refreshTab(id);
}

function untitledName(doc: Text): string {
  for (let n = 1; n <= Math.min(doc.lines, 20); n++) {
    const text = doc.line(n).text.trim();
    if (text) return text.slice(0, 40);
  }
  return "Untitled";
}

export function refreshTab(id: string): void {
  const doc = docs.get(id);
  const tab = getTab(id);
  const state = getDocState(id);
  if (!doc || !tab || !state) return;
  updateTab(id, {
    dirty: !state.doc.eq(doc.saved),
    ...(tab.path === null ? { title: untitledName(state.doc) } : {}),
  });
}

function refreshStatus(state: EditorState): void {
  const { main } = state.selection;
  const line = state.doc.lineAt(main.head);
  useUi.setState({
    line: line.number,
    column: main.head - line.from + 1,
    characters: state.doc.length,
    selected: main.to - main.from,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
  });
}

function handleUpdate(update: ViewUpdate): void {
  if (update.docChanged) {
    refreshTab(shownId);
    onDocChange();
  }
  if (update.docChanged || update.selectionSet) refreshStatus(update.state);
}

function show(id: string): void {
  const doc = docs.get(id);
  if (!view || !doc || id === shownId) return;
  const findOpen = searchPanelOpen(view.state);
  const previous = docs.get(shownId);
  if (previous) {
    closeFind(view);
    clearCopied(view);
    clearHover(view);
    previous.state = view.state;
    previous.scroll = view.scrollSnapshot();
  }
  shownId = id;
  view.setState(doc.state);
  const effects = settingsEffects(useSettings.getState(), copyText);
  view.dispatch({ effects: doc.scroll ? [...effects, doc.scroll] : effects });
  if (findOpen) reopenFind(view);
  refreshStatus(view.state);
  view.focus();
}

/** Creates the view and keeps it in step with the stores. */
export function mountEditor(parent: HTMLElement): () => void {
  const { activeId } = useTabs.getState();
  const doc = docs.get(activeId);
  if (!doc) return () => {};
  shownId = activeId;
  view = new EditorView({ parent, state: doc.state });
  view.dispatch({ effects: settingsEffects(useSettings.getState(), copyText) });
  refreshStatus(view.state);
  view.focus();

  const stopTabs = useTabs.subscribe((state, before) => {
    if (state.activeId !== before.activeId) show(state.activeId);
  });
  const stopSettings = useSettings.subscribe((settings, before) => {
    if (!view) return;
    if (
      settings.wordWrap !== before.wordWrap ||
      settings.lineNumbers !== before.lineNumbers ||
      settings.skipHeaders !== before.skipHeaders
    ) {
      view.dispatch({ effects: settingsEffects(settings, copyText) });
    }
  });
  return () => {
    stopTabs();
    stopSettings();
    if (view) {
      const current = docs.get(shownId);
      if (current) current.state = view.state;
      view.destroy();
    }
    view = null;
    shownId = "";
  };
}
