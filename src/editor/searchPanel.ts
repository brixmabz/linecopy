import {
  closeSearchPanel,
  openSearchPanel,
  replaceAll,
  SearchQuery,
  searchPanelOpen,
  setSearchQuery,
} from "@codemirror/search";
import { EditorSelection } from "@codemirror/state";
import { EditorView, type Panel, type ViewUpdate } from "@codemirror/view";

/** Shared by every tab, like Notepad's find box. */
const find = {
  search: "",
  replace: "",
  matchCase: false,
  wrapAround: true,
  showReplace: false,
};

const MAX_COUNT = 9999;

interface Match {
  from: number;
  to: number;
}

const panels = new WeakMap<EditorView, FindPanel>();

function currentQuery(): SearchQuery {
  return new SearchQuery({
    search: find.search,
    replace: find.replace,
    caseSensitive: find.matchCase,
    literal: true,
  });
}

function pushQuery(view: EditorView): void {
  view.dispatch({ effects: setSearchQuery.of(currentQuery()) });
}

function firstMatch(view: EditorView, from: number, to: number): Match | null {
  if (!find.search) return null;
  const result = currentQuery().getCursor(view.state, from, to).next();
  return result.done ? null : { from: result.value.from, to: result.value.to };
}

function lastMatch(view: EditorView, from: number, to: number): Match | null {
  if (!find.search) return null;
  let last: Match | null = null;
  const cursor = currentQuery().getCursor(view.state, from, to);
  for (let item = cursor.next(); !item.done; item = cursor.next()) {
    last = { from: item.value.from, to: item.value.to };
  }
  return last;
}

function selectMatch(view: EditorView, match: Match | null): void {
  if (!match) {
    panels.get(view)?.showNoMatch();
    return;
  }
  const selection = EditorSelection.single(match.from, match.to);
  view.dispatch({
    selection,
    effects: EditorView.scrollIntoView(selection.main, { y: "nearest", yMargin: 60 }),
    userEvent: "select.search",
  });
}

export function findNext(view: EditorView): void {
  if (!find.search) return openFind(view, false);
  const end = view.state.doc.length;
  const ahead = firstMatch(view, view.state.selection.main.to, end);
  selectMatch(view, ahead ?? (find.wrapAround ? firstMatch(view, 0, end) : null));
}

export function findPrevious(view: EditorView): void {
  if (!find.search) return openFind(view, false);
  const behind = lastMatch(view, 0, view.state.selection.main.from);
  selectMatch(view, behind ?? (find.wrapAround ? lastMatch(view, 0, view.state.doc.length) : null));
}

/** Replaces the selected match and moves on; otherwise just finds the next one. */
function replaceCurrent(view: EditorView): void {
  const { from, to, empty } = view.state.selection.main;
  const match = empty ? null : firstMatch(view, from, to);
  if (match && match.from === from && match.to === to) {
    view.dispatch({
      changes: { from, to, insert: find.replace },
      selection: { anchor: from + find.replace.length },
      userEvent: "input.replace",
    });
  }
  findNext(view);
}

export function openFind(view: EditorView, withReplace: boolean): void {
  const { from, to, empty } = view.state.selection.main;
  if (!empty && view.state.doc.lineAt(from).to >= to) find.search = view.state.sliceDoc(from, to);
  find.showReplace = withReplace;
  openSearchPanel(view);
  pushQuery(view);
  panels.get(view)?.activate();
}

export function closeFind(view: EditorView): void {
  if (searchPanelOpen(view.state)) closeSearchPanel(view);
}

/** Re-opens the box after a tab switch; the caller decides where focus goes. */
export function reopenFind(view: EditorView): void {
  openSearchPanel(view);
  pushQuery(view);
}

function svg(path: string): string {
  return `<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

const ICONS = {
  down: svg("M8 3v10M4 9l4 4 4-4"),
  up: svg("M8 13V3M4 7l4-4 4 4"),
  close: svg("M3.5 3.5l9 9M12.5 3.5l-9 9"),
  expand: svg("M3.5 6l4.5 4.5L12.5 6"),
  collapse: svg("M3.5 10L8 5.5l4.5 4.5"),
};

class FindPanel implements Panel {
  readonly dom = document.createElement("div");
  readonly top = true;
  private readonly searchField = this.field("Find", "search");
  private readonly replaceField = this.field("Replace", "replace");
  private readonly status = document.createElement("span");
  private readonly replaceRow = document.createElement("div");
  private readonly expand = this.button("", "Toggle replace", () => {
    find.showReplace = !find.showReplace;
    this.sync();
    (find.showReplace ? this.replaceField : this.searchField).focus();
  });
  private readonly matchCase = this.option("Match case", "matchCase");
  private readonly wrapAround = this.option("Wrap around", "wrapAround");
  private readonly view: EditorView;
  private timer: number | undefined;

  constructor(view: EditorView) {
    this.view = view;
    this.dom.className = "find-box";
    this.searchField.setAttribute("main-field", "true");
    this.status.className = "find-status";
    this.status.setAttribute("role", "status");

    const findRow = document.createElement("div");
    findRow.className = "find-row";
    findRow.append(
      this.expand,
      this.searchField,
      this.button(ICONS.down, "Find next (F3)", () => findNext(view)),
      this.button(ICONS.up, "Find previous (Shift+F3)", () => findPrevious(view)),
      this.button(ICONS.close, "Close (Esc)", () => this.close()),
    );
    this.replaceRow.className = "find-row";
    this.replaceRow.append(
      this.replaceField,
      this.button("Replace", "Replace", () => replaceCurrent(view), "text-button"),
      this.button("Replace all", "Replace all", () => this.replaceAll(), "text-button"),
    );
    const optionRow = document.createElement("div");
    optionRow.className = "find-row";
    optionRow.append(this.matchCase, this.wrapAround, this.status);
    this.dom.append(findRow, this.replaceRow, optionRow);

    this.dom.addEventListener("keydown", (event) => this.keydown(event));
    this.sync();
    panels.set(view, this);
  }

  update(update: ViewUpdate): void {
    if (update.docChanged || update.selectionSet) this.scheduleCount();
  }

  destroy(): void {
    window.clearTimeout(this.timer);
    if (panels.get(this.view) === this) panels.delete(this.view);
  }

  activate(): void {
    this.sync();
    this.searchField.focus();
    this.searchField.select();
  }

  showNoMatch(): void {
    window.clearTimeout(this.timer);
    this.setStatus("No more matches", true);
  }

  private sync(): void {
    this.searchField.value = find.search;
    this.replaceField.value = find.replace;
    this.replaceRow.hidden = !find.showReplace;
    this.expand.innerHTML = find.showReplace ? ICONS.collapse : ICONS.expand;
    this.matchCase.setAttribute("aria-pressed", String(find.matchCase));
    this.wrapAround.setAttribute("aria-pressed", String(find.wrapAround));
    this.scheduleCount();
  }

  private close(): void {
    closeFind(this.view);
    this.view.focus();
  }

  private replaceAll(): void {
    pushQuery(this.view);
    replaceAll(this.view);
    this.scheduleCount();
  }

  private scheduleCount(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.count(), 120);
  }

  private count(): void {
    if (!find.search) return this.setStatus("", false);
    const selected = this.view.state.selection.main;
    const cursor = currentQuery().getCursor(this.view.state);
    let total = 0;
    let index = 0;
    for (let item = cursor.next(); !item.done && total < MAX_COUNT; item = cursor.next()) {
      total++;
      if (item.value.from === selected.from && item.value.to === selected.to) index = total;
    }
    if (total === 0) return this.setStatus("No results", true);
    const label = total === MAX_COUNT ? `${MAX_COUNT}+` : String(total);
    this.setStatus(index ? `${index} of ${label}` : `${label} found`, false);
  }

  private setStatus(text: string, noMatch: boolean): void {
    this.status.textContent = text;
    this.dom.classList.toggle("no-match", noMatch);
  }

  private keydown(event: KeyboardEvent): void {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.close();
    } else if (event.key === "Enter" && event.target === this.searchField) {
      event.preventDefault();
      if (event.shiftKey) findPrevious(this.view);
      else findNext(this.view);
    } else if (event.key === "Enter" && event.target === this.replaceField) {
      event.preventDefault();
      replaceCurrent(this.view);
    }
  }

  private field(placeholder: string, key: "search" | "replace"): HTMLInputElement {
    const input = document.createElement("input");
    input.className = "text-field";
    input.placeholder = placeholder;
    input.spellcheck = false;
    input.setAttribute("aria-label", placeholder);
    input.addEventListener("input", () => {
      find[key] = input.value;
      pushQuery(this.view);
      this.scheduleCount();
    });
    return input;
  }

  private button(
    content: string,
    title: string,
    run: () => void,
    className = "",
  ): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.title = title;
    button.innerHTML = content;
    button.setAttribute("aria-label", title);
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", run);
    return button;
  }

  private option(label: string, key: "matchCase" | "wrapAround"): HTMLButtonElement {
    const toggle = () => {
      find[key] = !find[key];
      pushQuery(this.view);
      this.sync();
    };
    return this.button(label, label, toggle, "option");
  }
}

export function createFindPanel(view: EditorView): Panel {
  return new FindPanel(view);
}
