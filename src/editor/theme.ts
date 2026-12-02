import { EditorView } from "@codemirror/view";

/** Colours live in styles.css as custom properties; the zoom sets --editor-font-size. */
export const notepadTheme = EditorView.theme(
  {
    "&": { height: "100%", color: "var(--text)", backgroundColor: "var(--editor-bg)" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      fontFamily: 'Consolas, "Cascadia Mono", monospace',
      fontSize: "var(--editor-font-size)",
      lineHeight: "1.3",
      overflow: "auto",
    },
    ".cm-content": { padding: "8px 0", caretColor: "#fff", cursor: "text" },
    ".cm-line": { padding: "0 6px 0 12px" },
    ".cm-cursor": { borderLeftColor: "#fff" },
    ".cm-selectionBackground": { backgroundColor: "#4a5560" },
    "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "#0b5d9e",
    },
    ".cm-gutters": { backgroundColor: "var(--editor-bg)", border: "none", color: "#8a8a8a" },
    ".cm-gutters.cm-gutters-after": { border: "none" },
    ".cm-lineNumbers .cm-gutterElement": { padding: "0 4px 0 14px" },

    ".cm-copyGutter .cm-gutterElement": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: "2.6em",
    },
    ".cm-copyButton": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      height: "1.3em",
      width: "2em",
      borderRadius: "4px",
      color: "#fff",
      opacity: "0.28",
      cursor: "pointer",
      transition: "opacity 80ms",
    },
    ".cm-copyRow": {
      backgroundColor: "rgba(255, 255, 255, 0.08)",
    },
    ".cm-copyHover .cm-copyButton": { opacity: "1" },
    ".cm-copyButton:hover": { backgroundColor: "rgba(255,255,255,0.1)", opacity: "1" },
    ".cm-copyButton:active": { backgroundColor: "rgba(255,255,255,0.06)" },
    ".cm-copyButton.cm-copied": { color: "#6ccb5f", opacity: "1" },

    ".cm-searchMatch": { backgroundColor: "rgba(255, 200, 0, 0.28)" },
    ".cm-searchMatch-selected": { backgroundColor: "rgba(255, 140, 0, 0.65)" },

    // The find box floats over the top-right corner instead of taking a row.
    ".cm-panels": {
      position: "absolute",
      top: "8px",
      right: "28px",
      left: "auto",
      zIndex: "200",
      backgroundColor: "transparent",
      color: "var(--text)",
    },
    ".cm-panels.cm-panels-top": { border: "none" },
  },
  { dark: true },
);
