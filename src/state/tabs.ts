import { create } from "zustand";
import type { Encoding, LineEnding } from "../lib/encoding";

export interface Tab {
  id: string;
  /** null until the document has been saved somewhere. */
  path: string | null;
  title: string;
  dirty: boolean;
  eol: LineEnding;
  encoding: Encoding;
}

interface TabStore {
  tabs: Tab[];
  activeId: string;
}

/** Tab metadata only; document text lives in editor/documents.ts. */
export const useTabs = create<TabStore>()(() => ({ tabs: [], activeId: "" }));

export function getTab(id: string): Tab | undefined {
  return useTabs.getState().tabs.find((tab) => tab.id === id);
}

export function updateTab(id: string, patch: Partial<Tab>): void {
  const tab = getTab(id);
  if (!tab) return;
  const changed = (Object.keys(patch) as (keyof Tab)[]).some((key) => tab[key] !== patch[key]);
  if (!changed) return;
  useTabs.setState(({ tabs }) => ({
    tabs: tabs.map((other) => (other.id === id ? { ...other, ...patch } : other)),
  }));
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}
