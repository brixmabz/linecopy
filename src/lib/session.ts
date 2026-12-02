import { appDataDir, join } from "@tauri-apps/api/path";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  exists,
  mkdir,
  readDir,
  readFile,
  remove,
  rename,
  writeFile,
} from "@tauri-apps/plugin-fs";
import { getDocState, getSavedText } from "../editor/documents";
import { useTabs } from "../state/tabs";
import type { Encoding, LineEnding } from "./encoding";

export interface SavedTab {
  path: string | null;
  eol: LineEnding;
  encoding: Encoding;
  cursor: number;
  /** Set only for unsaved tabs; clean ones are re-read from disk. */
  text?: string;
  /** What was on disk when `text` diverged from it. */
  saved?: string;
}

export interface Session {
  active: number;
  tabs: SavedTab[];
}

const MAIN = "main";
let directory = "";

async function sessionDir(): Promise<string> {
  if (!directory) {
    const base = await join(await appDataDir(), import.meta.env.DEV ? "sessions-dev" : "sessions");
    await mkdir(base, { recursive: true });
    directory = base;
  }
  return directory;
}

function snapshot(): Session {
  const { tabs, activeId } = useTabs.getState();
  return {
    active: tabs.findIndex((tab) => tab.id === activeId),
    tabs: tabs.map((tab) => {
      const state = getDocState(tab.id);
      const saved: SavedTab = {
        path: tab.path,
        eol: tab.eol,
        encoding: tab.encoding,
        cursor: state?.selection.main.head ?? 0,
      };
      if (tab.dirty || tab.path === null) {
        saved.text = state?.doc.toString() ?? "";
        saved.saved = getSavedText(tab.id) ?? "";
      }
      return saved;
    }),
  };
}

async function write(): Promise<void> {
  const path = await join(await sessionDir(), `session-${getCurrentWindow().label}.json`);
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot()));
  // Never leave a half-written session behind.
  await writeFile(`${path}.tmp`, bytes);
  await rename(`${path}.tmp`, path);
}

let writing: Promise<void> = Promise.resolve();
let timer: number | undefined;
let enabled = false;

/** Writes now; rejects when the session could not be stored. */
export function saveSession(): Promise<void> {
  window.clearTimeout(timer);
  const result = writing.catch(() => {}).then(write);
  writing = result;
  return result;
}

export function scheduleSession(): void {
  if (!enabled) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    saveSession().catch((error) => console.error("Could not store the session", error));
  }, 800);
}

/** Call once the restored tabs are in place, so a partial load is never stored. */
export function enableSessionSaving(): void {
  enabled = true;
}

export interface LoadedSession {
  session: Session;
  /** Session files of other windows, now merged; delete after re-saving. */
  merged: string[];
}

/** Only the first window restores; it also adopts tabs of last run's other windows. */
export async function loadSessions(): Promise<LoadedSession> {
  const result: LoadedSession = { session: { active: 0, tabs: [] }, merged: [] };
  if (getCurrentWindow().label !== MAIN) return result;
  const dir = await sessionDir();
  const mainName = `session-${MAIN}.json`;
  const names = (await readDir(dir))
    .map((entry) => entry.name)
    .filter((name) => /^session-.+\.json$/.test(name))
    .sort((a, b) => Number(b === mainName) - Number(a === mainName) || a.localeCompare(b));
  for (const name of names) {
    const path = await join(dir, name);
    try {
      const session = JSON.parse(new TextDecoder().decode(await readFile(path))) as Session;
      if (!Array.isArray(session.tabs)) throw new Error("not a session file");
      const restored = result.session.tabs;
      if (name === mainName) {
        result.session.active = session.active;
        restored.push(...session.tabs);
      } else {
        result.merged.push(path);
        // Leave out blank tabs and unmodified files that are already there.
        for (const tab of session.tabs) {
          const redundant =
            tab.path === null
              ? !tab.text
              : tab.text === undefined && restored.some((other) => other.path === tab.path);
          if (!redundant) restored.push(tab);
        }
      }
    } catch (error) {
      // Set it aside rather than overwriting what may be recoverable.
      console.error("Unreadable session file", path, error);
      await rename(path, `${path}.${Date.now()}.bad`);
    }
  }
  return result;
}

export async function deleteSessionFiles(paths: string[]): Promise<void> {
  for (const path of paths) {
    if (await exists(path)) await remove(path);
  }
}
