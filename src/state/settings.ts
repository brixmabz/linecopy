import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface Settings {
  zoom: number;
  statusBar: boolean;
  wordWrap: boolean;
  lineNumbers: boolean;
  skipHeaders: boolean;
}

export const useSettings = create<Settings>()(
  persist(
    (): Settings => ({
      zoom: 100,
      statusBar: true,
      wordWrap: true,
      lineNumbers: false,
      skipHeaders: false,
    }),
    { name: "settings" },
  ),
);

type Toggle = "statusBar" | "wordWrap" | "lineNumbers" | "skipHeaders";

export function toggleSetting(key: Toggle): void {
  useSettings.setState((settings) => ({ [key]: !settings[key] }));
}

/** Steps through multiples of 10% like Notepad. */
export function zoomBy(steps: number): void {
  useSettings.setState(({ zoom }) => ({ zoom: Math.min(500, Math.max(10, zoom + steps * 10)) }));
}

export function resetZoom(): void {
  useSettings.setState({ zoom: 100 });
}
