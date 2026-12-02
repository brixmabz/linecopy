import { EOL_LABEL } from "../lib/encoding";
import { useSettings } from "../state/settings";
import { useTabs } from "../state/tabs";
import { useUi } from "../state/ui";

export default function StatusBar() {
  const { line, column, characters, selected } = useUi();
  const zoom = useSettings((settings) => settings.zoom);
  const tab = useTabs(({ tabs, activeId }) => tabs.find((other) => other.id === activeId));
  const count = characters.toLocaleString();
  const unit = characters === 1 ? "character" : "characters";
  return (
    <footer className="statusbar">
      <span>
        Ln {line}, Col {column}
      </span>
      <span>{selected ? `${selected.toLocaleString()} of ${count} ${unit}` : `${count} ${unit}`}</span>
      <span>Plain text</span>
      <span className="status-space" />
      <span>{zoom}%</span>
      <span>{EOL_LABEL[tab?.eol ?? "CRLF"]}</span>
      <span>{tab?.encoding ?? "UTF-8"}</span>
    </footer>
  );
}
