import { history, historyKeymap, insertNewline, standardKeymap } from "@codemirror/commands";
import { search } from "@codemirror/search";
import { Compartment, EditorState, type Extension, type StateEffect } from "@codemirror/state";
import { drawSelection, EditorView, keymap, lineNumbers, type ViewUpdate } from "@codemirror/view";
import type { Settings } from "../state/settings";
import { copyGutter } from "./copyGutter";
import { createFindPanel } from "./searchPanel";
import { notepadTheme } from "./theme";

const wrap = new Compartment();
const numbers = new Compartment();
const copyButtons = new Compartment();

type CopyText = (text: string) => Promise<void>;

const wrapExt = (s: Settings): Extension => (s.wordWrap ? EditorView.lineWrapping : []);
const numbersExt = (s: Settings): Extension => (s.lineNumbers ? lineNumbers() : []);
const copyExt = (s: Settings, copy: CopyText) => copyGutter({ skipHeaders: s.skipHeaders, copy });

function swallowWithoutSelection(event: Event, view: EditorView): boolean {
  if (!view.state.selection.main.empty) return false;
  event.preventDefault();
  return true;
}

/** Notepad does nothing on copy/cut without a selection; CodeMirror takes the whole line. */
const ignoreEmptyClipboard = EditorView.domEventHandlers({
  copy: swallowWithoutSelection,
  cut: swallowWithoutSelection,
});

// Only the standard keys: CodeMirror's defaultKeymap adds code-editor shortcuts
// (toggle comment, delete line, ...) that Notepad doesn't have.
const notepadKeymap = keymap.of([
  {
    key: "Tab",
    run: (view) => {
      view.dispatch(view.state.replaceSelection("\t"), {
        scrollIntoView: true,
        userEvent: "input",
      });
      return true;
    },
  },
  { key: "Enter", run: insertNewline, shift: insertNewline },
  ...historyKeymap,
  ...standardKeymap,
]);

export function editorExtensions(
  settings: Settings,
  copy: CopyText,
  onUpdate: (update: ViewUpdate) => void,
): Extension {
  return [
    notepadTheme,
    history(),
    drawSelection(),
    EditorState.tabSize.of(8),
    ignoreEmptyClipboard,
    notepadKeymap,
    search({ top: true, createPanel: createFindPanel }),
    wrap.of(wrapExt(settings)),
    numbers.of(numbersExt(settings)),
    copyButtons.of(copyExt(settings, copy)),
    EditorView.contentAttributes.of({ "aria-label": "Text editor" }),
    EditorView.updateListener.of(onUpdate),
  ];
}

export function settingsEffects(settings: Settings, copy: CopyText): StateEffect<unknown>[] {
  return [
    wrap.reconfigure(wrapExt(settings)),
    numbers.reconfigure(numbersExt(settings)),
    copyButtons.reconfigure(copyExt(settings, copy)),
  ];
}
