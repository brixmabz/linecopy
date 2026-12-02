import { getCurrentWindow } from "@tauri-apps/api/window";
import ReactDOM from "react-dom/client";
import { flushSync } from "react-dom";
import App from "./App";
import { setDocChangeListener } from "./editor/documents";
import { restoreSession } from "./lib/actions";
import { enableSessionSaving, scheduleSession } from "./lib/session";
import { useTabs } from "./state/tabs";
import "./styles.css";

const SHOW_TIMEOUT_MS = 3000;

/** The window starts hidden so it never flashes blank or at the wrong size. */
async function showWindow(): Promise<void> {
  const appWindow = getCurrentWindow();
  if (await appWindow.isVisible()) return;
  await appWindow.show();
  await appWindow.setFocus();
}

async function start(): Promise<void> {
  await restoreSession();
  setDocChangeListener(scheduleSession);
  useTabs.subscribe(scheduleSession);
  enableSessionSaving();
  const root = ReactDOM.createRoot(document.getElementById("root")!);
  flushSync(() => root.render(<App />));
}

// Restoring can stall, e.g. on an unreachable network drive.
const showAnyway = window.setTimeout(() => void showWindow(), SHOW_TIMEOUT_MS);
void start().finally(() => {
  window.clearTimeout(showAnyway);
  return showWindow();
});
