import {
  Facet,
  RangeSet,
  StateEffect,
  StateField,
  type Extension,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  gutter,
  GutterMarker,
  gutterLineClass,
  ViewPlugin,
} from "@codemirror/view";

export interface CopyGutterConfig {
  skipHeaders: boolean;
  /** Writes to the clipboard; resolves once the text is actually there. */
  copy: (text: string) => Promise<void>;
}

const COPIED_MS = 1000;
const COPY_ICON =
  '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3.2L13 5"/></svg>';

const config = Facet.define<CopyGutterConfig, CopyGutterConfig>({
  combine: (values) =>
    values[0] ?? { skipHeaders: false, copy: (text) => navigator.clipboard.writeText(text) },
});

/** Section headers end in a run of rule characters, e.g. "IFM______". */
export function isHeaderLine(text: string): boolean {
  return /([_=\-*])\1{2,}\s*$/.test(text);
}

export function hasCopyButton(text: string, skipHeaders: boolean): boolean {
  return text.trim() !== "" && !(skipHeaders && isHeaderLine(text));
}

// Positions are line starts.
const setHover = StateEffect.define<number | null>();
const setRow = StateEffect.define<number | null>();
const setCopied = StateEffect.define<number | null>();

function linePosField(effectType: typeof setHover): StateField<number | null> {
  return StateField.define<number | null>({
    create: () => null,
    update(pos, tr) {
      if (pos !== null && tr.docChanged) {
        pos = tr.newDoc.lineAt(tr.changes.mapPos(pos, 1)).from;
      }
      for (const effect of tr.effects) if (effect.is(effectType)) pos = effect.value;
      return pos;
    },
  });
}

/** Line under the mouse: its button brightens. */
const hoverField = linePosField(setHover);
/** Line whose button is under the mouse: the whole row is tinted. */
const rowField = linePosField(setRow);
const copiedField = linePosField(setCopied);

class GutterClass extends GutterMarker {
  constructor(readonly elementClass: string) {
    super();
  }
  eq(other: GutterClass) {
    return other.elementClass === this.elementClass;
  }
}

function gutterClass(field: StateField<number | null>, className: string): Extension {
  const marker = new GutterClass(className);
  return gutterLineClass.compute([field], (state) => {
    const pos = state.field(field);
    return pos === null ? RangeSet.empty : RangeSet.of([marker.range(pos)]);
  });
}

const rowLine = Decoration.line({ class: "cm-copyRow" });
const rowDecoration = EditorView.decorations.compute([rowField], (state) => {
  const pos = state.field(rowField);
  return pos === null ? Decoration.none : Decoration.set([rowLine.range(pos)]);
});

class CopyMarker extends GutterMarker {
  constructor(readonly copied: boolean) {
    super();
  }
  eq(other: CopyMarker) {
    return other.copied === this.copied;
  }
  toDOM() {
    const button = document.createElement("span");
    button.className = this.copied ? "cm-copyButton cm-copied" : "cm-copyButton";
    button.title = this.copied ? "Copied!" : "Copy line";
    button.innerHTML = this.copied ? CHECK_ICON : COPY_ICON;
    return button;
  }
}
const copyMarker = new CopyMarker(false);
const copiedMarker = new CopyMarker(true);

let clearTimer: number | undefined;

async function copyLineAt(view: EditorView, pos: number): Promise<boolean> {
  const line = view.state.doc.lineAt(pos);
  const text = line.text.trim();
  if (!text) return false;
  const { state } = view;
  try {
    await state.facet(config).copy(text);
  } catch (error) {
    console.error("Copy failed", error);
    return false;
  }
  // The user may have edited or switched tabs while the clipboard was written.
  if (view.state.doc.eq(state.doc)) {
    window.clearTimeout(clearTimer);
    view.dispatch({ effects: setCopied.of(line.from) });
    clearTimer = window.setTimeout(() => clearCopied(view), COPIED_MS);
  }
  return true;
}

/** Drops transient marks; call before stashing a state on tab switch. */
export function clearCopied(view: EditorView): void {
  view.dispatch({ effects: [setCopied.of(null)] });
}

export function clearHover(view: EditorView): void {
  setHovered(view, null, null);
}

/** Copies the line holding the cursor, leaving the selection alone. */
export function copyCurrentLine(view: EditorView): Promise<boolean> {
  return copyLineAt(view, view.state.selection.main.head);
}

function setHovered(view: EditorView, line: number | null, row: number | null): void {
  const { state } = view;
  if (state.field(hoverField) === line && state.field(rowField) === row) return;
  view.dispatch({ effects: [setHover.of(line), setRow.of(row)] });
}

function updateHover(view: EditorView, clientX: number, clientY: number): void {
  const height = clientY - view.documentTop;
  let pos: number | null = null;
  if (height >= 0 && height <= view.contentHeight) {
    const block = view.lineBlockAtHeight(height);
    if (height <= block.bottom) pos = block.from;
  }
  const target = document.elementFromPoint(clientX, clientY);
  setHovered(view, pos, target?.closest(".cm-copyButton") ? pos : null);
}

/** Listens on the scroller, which spans the text and both gutters. */
const hoverEvents = ViewPlugin.define((view) => {
  const scroller = view.scrollDOM;
  let mouse: { x: number; y: number } | null = null;
  const move = (event: MouseEvent) => {
    mouse = { x: event.clientX, y: event.clientY };
    updateHover(view, mouse.x, mouse.y);
  };
  const leave = () => {
    mouse = null;
    clearHover(view);
  };
  // Scrolling moves another line under a resting mouse.
  const scroll = () => {
    if (mouse) updateHover(view, mouse.x, mouse.y);
  };
  scroller.addEventListener("mousemove", move);
  scroller.addEventListener("mouseleave", leave);
  scroller.addEventListener("scroll", scroll);
  return {
    destroy() {
      scroller.removeEventListener("mousemove", move);
      scroller.removeEventListener("mouseleave", leave);
      scroller.removeEventListener("scroll", scroll);
    },
  };
});

const onButton = (event: Event) =>
  event.target instanceof Element && event.target.closest(".cm-copyButton") !== null;

export function copyGutter(options: CopyGutterConfig): Extension {
  return [
    config.of(options),
    hoverField,
    copiedField,
    rowField,
    gutterClass(hoverField, "cm-copyHover"),
    gutterClass(rowField, "cm-copyRow"),
    rowDecoration,
    hoverEvents,
    gutter({
      class: "cm-copyGutter",
      side: "after",
      renderEmptyElements: true,
      lineMarker(view, block) {
        const line = view.state.doc.lineAt(block.from);
        if (!hasCopyButton(line.text, view.state.facet(config).skipHeaders)) return null;
        return view.state.field(copiedField) === line.from ? copiedMarker : copyMarker;
      },
      lineMarkerChange: (update) =>
        update.startState.field(copiedField, false) !== update.state.field(copiedField, false) ||
        update.startState.facet(config) !== update.state.facet(config),
      initialSpacer: () => copyMarker,
      domEventHandlers: {
        // Swallowing mousedown keeps focus, cursor and selection untouched.
        mousedown: (_view, _line, event) => {
          event.preventDefault();
          return true;
        },
        click: (view, line, event) => {
          if (!onButton(event) || (event as MouseEvent).button !== 0) return false;
          void copyLineAt(view, line.from);
          return true;
        },
      },
    }),
  ];
}
