import { create } from "zustand";

export interface DialogButton {
  value: string;
  label: string;
  primary?: boolean;
}

export type DialogRequest =
  | {
      kind: "choice";
      title: string;
      message: string;
      buttons: DialogButton[];
      resolve: (value: string) => void;
    }
  | { kind: "goto"; line: number; lines: number; resolve: (line: number | null) => void };

interface UiStore {
  line: number;
  column: number;
  characters: number;
  selected: number;
  canUndo: boolean;
  canRedo: boolean;
  toast: string | null;
  dialog: DialogRequest | null;
  dropping: boolean;
}

export const useUi = create<UiStore>()(() => ({
  line: 1,
  column: 1,
  characters: 0,
  selected: 0,
  canUndo: false,
  canRedo: false,
  toast: null,
  dialog: null,
  dropping: false,
}));

let toastTimer: number | undefined;

export function showToast(message: string, ms = 1200): void {
  window.clearTimeout(toastTimer);
  useUi.setState({ toast: message });
  toastTimer = window.setTimeout(() => useUi.setState({ toast: null }), ms);
}

// Dialogs are shown one at a time, in request order.
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(build: (resolve: (value: T) => void) => DialogRequest): Promise<T> {
  const result = queue.then(
    () =>
      new Promise<T>((resolve) => {
        useUi.setState({
          dialog: build((value) => {
            useUi.setState({ dialog: null });
            resolve(value);
          }),
        });
      }),
  );
  queue = result;
  return result;
}

/** Resolves to the chosen button's value, or "cancel" on Escape. */
export function askChoice(title: string, message: string, buttons: DialogButton[]) {
  return enqueue<string>((resolve) => ({ kind: "choice", title, message, buttons, resolve }));
}

export function showError(title: string, error: unknown): Promise<string> {
  const message = error instanceof Error ? error.message : String(error);
  return askChoice(title, message, [{ value: "ok", label: "OK", primary: true }]);
}

export function askGoToLine(line: number, lines: number): Promise<number | null> {
  return enqueue<number | null>((resolve) => ({ kind: "goto", line, lines, resolve }));
}
