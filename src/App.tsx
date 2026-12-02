import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import Dialog from "./components/Dialog";
import Editor from "./components/Editor";
import MenuBar from "./components/MenuBar";
import StatusBar from "./components/StatusBar";
import TitleBar from "./components/TitleBar";
import { EXIT_EVENT, openPaths, prepareClose } from "./lib/actions";
import { handleShortcut } from "./lib/commands";
import { useSettings } from "./state/settings";
import { useTabs } from "./state/tabs";
import { useUi } from "./state/ui";

function useAppEvents(): void {
  useEffect(() => {
    const appWindow = getCurrentWindow();
    const subscriptions = [
      appWindow.onCloseRequested(async (event) => {
        if (!(await prepareClose())) event.preventDefault();
      }),
      listen(EXIT_EVENT, () => void appWindow.close()),
      appWindow.listen<string[]>("open-files", ({ payload }) => void openPaths(payload)),
      getCurrentWebview().onDragDropEvent(({ payload }) => {
        if (payload.type === "enter") useUi.setState({ dropping: payload.paths.length > 0 });
        else if (payload.type === "leave") useUi.setState({ dropping: false });
        else if (payload.type === "drop") {
          useUi.setState({ dropping: false });
          void openPaths(payload.paths);
        }
      }),
    ];

    void invoke<string[]>("take_startup_files").then(openPaths);

    const onContextMenu = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(".cm-content, input")) event.preventDefault();
    };
    // Settings are shared between windows through localStorage.
    const onStorage = () => void useSettings.persist.rehydrate();
    window.addEventListener("keydown", handleShortcut, true);
    window.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("storage", onStorage);
    return () => {
      for (const subscription of subscriptions) void subscription.then((stop) => stop());
      window.removeEventListener("keydown", handleShortcut, true);
      window.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const title = useTabs(({ tabs, activeId }) => {
    const tab = tabs.find((other) => other.id === activeId);
    return tab ? `${tab.dirty ? "*" : ""}${tab.title} - LineCopy` : "LineCopy";
  });
  useEffect(() => void getCurrentWindow().setTitle(title), [title]);
}

export default function App() {
  useAppEvents();
  const statusBar = useSettings((settings) => settings.statusBar);
  const toast = useUi((ui) => ui.toast);
  return (
    <div className="app">
      <TitleBar />
      <MenuBar />
      <Editor />
      {statusBar && <StatusBar />}
      {toast !== null && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <Dialog />
    </div>
  );
}
