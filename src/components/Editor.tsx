import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { getView, mountEditor } from "../editor/documents";
import { useSettings, zoomBy } from "../state/settings";
import { useUi } from "../state/ui";

const BASE_FONT_PT = 11;

export default function Editor() {
  const host = useRef<HTMLDivElement>(null);
  const zoom = useSettings((settings) => settings.zoom);
  const dropping = useUi((ui) => ui.dropping);

  useEffect(() => mountEditor(host.current!), []);

  useLayoutEffect(() => getView()?.requestMeasure(), [zoom]);

  useEffect(() => {
    const element = host.current!;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (event.deltaY !== 0) zoomBy(event.deltaY < 0 ? 1 : -1);
    };
    // Must not be passive, or the browser zooms as well.
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const style = { "--editor-font-size": `${(BASE_FONT_PT * zoom) / 100}pt` } as CSSProperties;
  return (
    <main className="editor">
      <div ref={host} style={{ ...style, height: "100%" }} />
      {dropping && <div className="drop-hint">Drop to open in a new tab</div>}
    </main>
  );
}
