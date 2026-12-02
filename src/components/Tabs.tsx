import { closeTab } from "../lib/actions";
import { runCommand } from "../lib/commands";
import { useTabs } from "../state/tabs";

export default function Tabs() {
  const { tabs, activeId } = useTabs();
  return (
    <div className="tabs" role="tablist" data-tauri-drag-region>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tab"
          aria-selected={tab.id === activeId}
          className={`tab${tab.id === activeId ? " active" : ""}${tab.dirty ? " dirty" : ""}`}
          title={tab.path ?? tab.title}
          // preventDefault keeps focus in the editor and stops middle-click autoscroll.
          onMouseDown={(event) => {
            event.preventDefault();
            if (event.button === 0) useTabs.setState({ activeId: tab.id });
          }}
          onAuxClick={(event) => {
            if (event.button === 1) void closeTab(tab.id);
          }}
        >
          <span className="tab-title">{tab.title}</span>
          <button
            className="tab-close"
            tabIndex={-1}
            aria-label={`Close ${tab.title}`}
            onMouseDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
            onClick={() => void closeTab(tab.id)}
          >
            <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeLinecap="round">
              <path d="M1 1l8 8M9 1L1 9" />
            </svg>
          </button>
        </div>
      ))}
      <button
        className="new-tab"
        tabIndex={-1}
        aria-label="New tab"
        title="New tab (Ctrl+N)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => runCommand("newTab")}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeLinecap="round">
          <path d="M6 1v10M1 6h10" />
        </svg>
      </button>
    </div>
  );
}
