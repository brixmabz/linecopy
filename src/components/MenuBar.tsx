import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { getView } from "../editor/documents";
import { runCommand, type CommandId } from "../lib/commands";
import { useSettings } from "../state/settings";
import { useUi } from "../state/ui";

interface Item {
  id: CommandId;
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
}

interface Menu {
  label: string;
  items: (Item | "separator")[];
}

function useMenus(): Menu[] {
  const { canUndo, canRedo, selected, characters } = useUi();
  const { statusBar, wordWrap, lineNumbers, skipHeaders } = useSettings();
  const noSelection = selected === 0;
  const empty = characters === 0;
  return [
    {
      label: "File",
      items: [
        { id: "newTab", label: "New tab", shortcut: "Ctrl+N" },
        { id: "newWindow", label: "New window", shortcut: "Ctrl+Shift+N" },
        { id: "open", label: "Open", shortcut: "Ctrl+O" },
        { id: "save", label: "Save", shortcut: "Ctrl+S" },
        { id: "saveAs", label: "Save as", shortcut: "Ctrl+Shift+S" },
        "separator",
        { id: "closeTab", label: "Close tab", shortcut: "Ctrl+W" },
        { id: "exit", label: "Exit" },
      ],
    },
    {
      label: "Edit",
      items: [
        { id: "undo", label: "Undo", shortcut: "Ctrl+Z", disabled: !canUndo },
        { id: "redo", label: "Redo", shortcut: "Ctrl+Y", disabled: !canRedo },
        "separator",
        { id: "cut", label: "Cut", shortcut: "Ctrl+X", disabled: noSelection },
        { id: "copy", label: "Copy", shortcut: "Ctrl+C", disabled: noSelection },
        { id: "copyLine", label: "Copy line", shortcut: "Ctrl+Shift+C", disabled: empty },
        { id: "paste", label: "Paste", shortcut: "Ctrl+V" },
        { id: "delete", label: "Delete", shortcut: "Del", disabled: empty },
        "separator",
        { id: "find", label: "Find", shortcut: "Ctrl+F" },
        { id: "findNext", label: "Find next", shortcut: "F3" },
        { id: "findPrevious", label: "Find previous", shortcut: "Shift+F3" },
        { id: "replace", label: "Replace", shortcut: "Ctrl+H" },
        { id: "goTo", label: "Go to", shortcut: "Ctrl+G" },
        "separator",
        { id: "selectAll", label: "Select all", shortcut: "Ctrl+A" },
        { id: "timeDate", label: "Time/Date", shortcut: "F5" },
      ],
    },
    {
      label: "View",
      items: [
        { id: "zoomIn", label: "Zoom in", shortcut: "Ctrl+Plus" },
        { id: "zoomOut", label: "Zoom out", shortcut: "Ctrl+Minus" },
        { id: "zoomReset", label: "Restore default zoom", shortcut: "Ctrl+0" },
        "separator",
        { id: "statusBar", label: "Status bar", checked: statusBar },
        { id: "wordWrap", label: "Word wrap", checked: wordWrap },
        { id: "lineNumbers", label: "Line numbers", checked: lineNumbers },
        { id: "skipHeaders", label: "Skip header lines", checked: skipHeaders },
      ],
    },
  ];
}

export default function MenuBar() {
  const menus = useMenus();
  const [open, setOpen] = useState<number | null>(null);
  const bar = useRef<HTMLElement>(null);
  const flyout = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(null);
    getView()?.focus();
  };

  useEffect(() => {
    if (open === null) return;
    const outside = (event: Event) => {
      if (!(event.target instanceof Node && bar.current?.contains(event.target))) setOpen(null);
    };
    const blurred = () => setOpen(null);
    document.addEventListener("mousedown", outside, true);
    window.addEventListener("blur", blurred);
    return () => {
      document.removeEventListener("mousedown", outside, true);
      window.removeEventListener("blur", blurred);
    };
  }, [open]);

  // Keyboard-opened menus start on their first item.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || useUi.getState().dialog) return;
      const index = ["f", "e", "v"].indexOf(event.key.toLowerCase());
      if (index < 0) return;
      event.preventDefault();
      setOpen(index);
      requestAnimationFrame(() => focusItem(0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function focusItem(index: number): void {
    const items = [...(flyout.current?.querySelectorAll<HTMLElement>("button:enabled") ?? [])];
    items[(index + items.length) % items.length]?.focus();
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (open === null) return;
    const items = [...(flyout.current?.querySelectorAll("button:enabled") ?? [])];
    const index = document.activeElement ? items.indexOf(document.activeElement) : -1;
    switch (event.key) {
      case "ArrowDown":
        focusItem(index + 1);
        break;
      case "ArrowUp":
        focusItem(index < 0 ? -1 : index - 1);
        break;
      case "ArrowLeft":
      case "ArrowRight": {
        const step = event.key === "ArrowRight" ? 1 : -1;
        setOpen((open + step + menus.length) % menus.length);
        requestAnimationFrame(() => focusItem(0));
        break;
      }
      case "Escape":
        close();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <nav className="menubar" ref={bar} role="menubar" onKeyDown={onKeyDown}>
      {menus.map((menu, index) => (
        <div className="menu" key={menu.label}>
          <button
            className={`menu-button${open === index ? " open" : ""}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === index}
            onClick={() => setOpen(open === index ? null : index)}
            onMouseEnter={() => open !== null && setOpen(index)}
          >
            {menu.label}
          </button>
          {open === index && (
            <div className="menu-flyout" role="menu" ref={flyout}>
              {menu.items.map((item, position) =>
                item === "separator" ? (
                  <div className="menu-separator" role="separator" key={position} />
                ) : (
                  <button
                    key={item.id}
                    className="menu-item"
                    role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
                    aria-checked={item.checked}
                    disabled={item.disabled}
                    onClick={() => {
                      close();
                      runCommand(item.id);
                    }}
                  >
                    <span className="menu-check">
                      {item.checked && (
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor">
                          <path d="M1.5 6.5l3 3 6-7" />
                        </svg>
                      )}
                    </span>
                    <span className="menu-label">{item.label}</span>
                    <span className="menu-shortcut">{item.shortcut}</span>
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
    </nav>
  );
}
