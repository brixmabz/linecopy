import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile } from "@tauri-apps/plugin-fs";
import { createDoc, deleteDoc, getDocState, markSaved, refreshTab } from "../editor/documents";
import { fileName, getTab, updateTab, useTabs, type Tab } from "../state/tabs";
import { askChoice, showError, showToast } from "../state/ui";
import { decode, detectLineEnding, encode, EOL_TEXT } from "./encoding";
import { deleteSessionFiles, loadSessions, saveSession, type SavedTab } from "./session";

const FILTERS = [
  { name: "Text documents", extensions: ["txt"] },
  { name: "All files", extensions: ["*"] },
];

export const EXIT_EVENT = "app-exit";

const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const findOpenTab = (path: string) =>
  useTabs.getState().tabs.find((tab) => tab.path !== null && samePath(tab.path, path));

function addTab(tab: Omit<Tab, "id" | "dirty">, id: string, activate = true): void {
  useTabs.setState(({ tabs, activeId }) => ({
    tabs: [...tabs, { ...tab, id, dirty: false }],
    activeId: activate ? id : activeId,
  }));
  refreshTab(id);
}

export function newTab(): void {
  const id = crypto.randomUUID();
  createDoc(id, "");
  addTab({ path: null, title: "Untitled", eol: "CRLF", encoding: "UTF-8" }, id);
}

export async function newWindow(): Promise<void> {
  try {
    await invoke("new_window");
  } catch (error) {
    await showError("Can't open a new window", error);
  }
}

async function readDocument(path: string) {
  const { text, encoding } = decode(await readFile(path));
  return { text, encoding, eol: detectLineEnding(text) };
}

export async function openPaths(paths: string[]): Promise<void> {
  for (const path of paths) {
    const existing = findOpenTab(path);
    if (existing) {
      useTabs.setState({ activeId: existing.id });
      continue;
    }
    try {
      const { text, encoding, eol } = await readDocument(path);
      // A pristine untitled tab gives way to the file, as in Notepad.
      const current = getTab(useTabs.getState().activeId);
      const replaceable =
        current?.path === null && getDocState(current.id)?.doc.length === 0 ? current.id : null;
      const id = crypto.randomUUID();
      createDoc(id, text);
      addTab({ path, title: fileName(path), eol, encoding }, id);
      if (replaceable) removeTab(replaceable);
    } catch (error) {
      await showError(`Can't open ${fileName(path)}`, error);
    }
  }
}

export async function openFiles(): Promise<void> {
  const picked = await openDialog({ multiple: true, filters: FILTERS });
  if (picked) await openPaths(picked);
}

async function writeTab(tab: Tab, path: string): Promise<boolean> {
  const state = getDocState(tab.id);
  if (!state) return false;
  const { doc } = state;
  const text = doc.sliceString(0, doc.length, EOL_TEXT[tab.eol]);
  const { bytes, encoding } = encode(text, tab.encoding);
  try {
    await writeFile(path, bytes);
  } catch (error) {
    await showError(`Can't save ${fileName(path)}`, error);
    return false;
  }
  if (encoding !== tab.encoding) {
    showToast(`Saved as ${encoding}: ${tab.encoding} can't hold this text`, 3000);
  }
  updateTab(tab.id, { path, title: fileName(path), encoding });
  markSaved(tab.id, doc);
  return true;
}

/** Resolves to false when the user backs out or writing fails. */
export async function saveTab(id: string): Promise<boolean> {
  const tab = getTab(id);
  if (!tab) return false;
  return tab.path === null ? saveTabAs(id) : writeTab(tab, tab.path);
}

export async function saveTabAs(id: string): Promise<boolean> {
  const tab = getTab(id);
  if (!tab) return false;
  const suggestion = tab.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/[. ]+$/, "");
  const path = await saveDialog({
    defaultPath: tab.path ?? `${suggestion || "Untitled"}.txt`,
    filters: FILTERS,
  });
  if (!path) return false;
  const clash = findOpenTab(path);
  if (clash && clash.id !== id) {
    await showError(
      "File is already open",
      `${clash.title} is open in another tab. Close it or pick another name.`,
    );
    return false;
  }
  return writeTab(tab, path);
}

function removeTab(id: string): void {
  const { tabs, activeId } = useTabs.getState();
  const index = tabs.findIndex((tab) => tab.id === id);
  if (index < 0) return;
  const rest = tabs.filter((tab) => tab.id !== id);
  const next = activeId === id ? (rest[Math.min(index, rest.length - 1)]?.id ?? "") : activeId;
  useTabs.setState({ tabs: rest, activeId: next });
  deleteDoc(id);
}

export async function closeTab(id: string): Promise<void> {
  const tab = getTab(id);
  if (!tab) return;
  if (tab.dirty) {
    useTabs.setState({ activeId: id });
    const answer = await askChoice("LineCopy", `Do you want to save changes to ${tab.title}?`, [
      { value: "save", label: "Save", primary: true },
      { value: "discard", label: "Don't save" },
      { value: "cancel", label: "Cancel" },
    ]);
    if (answer === "save") {
      if (!(await saveTab(id))) return;
    } else if (answer !== "discard") return;
  }
  removeTab(id);
  // Like Notepad, closing the last tab closes the window.
  if (useTabs.getState().tabs.length === 0) await getCurrentWindow().close();
}

export function cycleTab(step: number): void {
  const { tabs, activeId } = useTabs.getState();
  const index = tabs.findIndex((tab) => tab.id === activeId);
  const next = tabs[(index + step + tabs.length) % tabs.length];
  if (next) useTabs.setState({ activeId: next.id });
}

/** Every window stores its session and closes. */
export function exitApp(): Promise<void> {
  return emit(EXIT_EVENT);
}

/** Runs on window close; resolves to false to keep the window open. */
export async function prepareClose(): Promise<boolean> {
  try {
    await saveSession();
    return true;
  } catch (error) {
    if (!useTabs.getState().tabs.some((tab) => tab.dirty)) return true;
    const answer = await askChoice(
      "Unsaved tabs can't be kept",
      `The session could not be stored (${String(error)}). Closing now loses unsaved changes.`,
      [
        { value: "close", label: "Close anyway" },
        { value: "cancel", label: "Cancel", primary: true },
      ],
    );
    return answer === "close";
  }
}

async function restoreTab(saved: SavedTab): Promise<string | null> {
  const id = crypto.randomUUID();
  if (saved.text !== undefined) {
    const { path, eol, encoding } = saved;
    createDoc(id, saved.text, saved.saved ?? "", saved.cursor);
    addTab({ path, title: path === null ? "Untitled" : fileName(path), eol, encoding }, id, false);
    return id;
  }
  if (saved.path === null) return null;
  try {
    const { text, encoding, eol } = await readDocument(saved.path);
    createDoc(id, text, undefined, saved.cursor);
    addTab({ path: saved.path, title: fileName(saved.path), eol, encoding }, id, false);
    return id;
  } catch {
    showToast(`${fileName(saved.path)} is no longer available`, 3000);
    return null;
  }
}

/** Always leaves at least one tab open and active. */
export async function restoreSession(): Promise<void> {
  try {
    const { session, merged } = await loadSessions();
    let active: string | null = null;
    for (const [index, saved] of session.tabs.entries()) {
      const id = await restoreTab(saved);
      if (index === session.active) active = id;
    }
    useTabs.setState(({ tabs }) => ({ activeId: active ?? tabs[0]?.id ?? "" }));
    if (merged.length > 0) {
      await saveSession();
      await deleteSessionFiles(merged);
    }
  } catch (error) {
    console.error("Could not restore the session", error);
    void showError("Couldn't restore the last session", error);
    useTabs.setState(({ tabs, activeId }) => ({ activeId: activeId || (tabs[0]?.id ?? "") }));
  }
  if (useTabs.getState().tabs.length === 0) newTab();
}
