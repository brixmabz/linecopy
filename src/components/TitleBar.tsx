import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import Tabs from "./Tabs";

const glyph = (path: string) => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor">
    <path d={path} />
  </svg>
);

export default function TitleBar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const appWindow = getCurrentWindow();
    const refresh = () => void appWindow.isMaximized().then(setMaximized);
    refresh();
    const unlisten = appWindow.onResized(refresh);
    return () => void unlisten.then((stop) => stop());
  }, []);

  const appWindow = getCurrentWindow();
  return (
    <header className="titlebar" data-tauri-drag-region>
      <svg className="app-icon" viewBox="0 0 16 16">
        <rect x="2" y="1" width="10" height="13" rx="1.5" fill="#e9f3fb" />
        <path d="M2 4V2.5A1.5 1.5 0 0 1 3.5 1h7A1.5 1.5 0 0 1 12 2.5V4z" fill="#2f8fd8" />
        <path d="M4 6.5h6M4 8.5h4.5" stroke="#6d8ba3" />
        <rect x="8" y="9" width="6" height="6" rx="1" fill="#4cc2ff" />
      </svg>
      <Tabs />
      <div className="drag-space" data-tauri-drag-region />
      <div className="window-buttons">
        <button tabIndex={-1} aria-label="Minimize" onClick={() => void appWindow.minimize()}>
          {glyph("M0 5.5h10")}
        </button>
        <button
          tabIndex={-1}
          aria-label={maximized ? "Restore" : "Maximize"}
          onClick={() => void appWindow.toggleMaximize()}
        >
          {glyph(maximized ? "M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" : "M.5.5h9v9h-9z")}
        </button>
        <button
          tabIndex={-1}
          className="close"
          aria-label="Close"
          onClick={() => void appWindow.close()}
        >
          {glyph("M0 0l10 10M10 0L0 10")}
        </button>
      </div>
    </header>
  );
}
