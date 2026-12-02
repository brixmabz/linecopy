import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { getView } from "../editor/documents";
import { useUi, type DialogRequest } from "../state/ui";

function Frame({ onEscape, children }: { onEscape: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input, .primary")?.focus();
    // Give focus back to the text once the dialog is gone.
    return () => getView()?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      onEscape();
    } else if (event.key === "Tab" && box.current) {
      const items = [...box.current.querySelectorAll<HTMLElement>("input, button")];
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next = (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      items[next]?.focus();
    }
  }

  return (
    <div
      className="smoke"
      onKeyDown={onKeyDown}
      onMouseDown={(event) => {
        // A click on the backdrop must not take focus out of the dialog.
        if (event.target === event.currentTarget) event.preventDefault();
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" ref={box}>
        {children}
      </div>
    </div>
  );
}

function ChoiceDialog({ request }: { request: Extract<DialogRequest, { kind: "choice" }> }) {
  return (
    <Frame onEscape={() => request.resolve("cancel")}>
      <div className="dialog-body">
        <h2>{request.title}</h2>
        <div>{request.message}</div>
      </div>
      <div className="dialog-buttons">
        {request.buttons.map((button) => (
          <button
            key={button.value}
            className={button.primary ? "primary" : undefined}
            onClick={() => request.resolve(button.value)}
          >
            {button.label}
          </button>
        ))}
      </div>
    </Frame>
  );
}

function GoToDialog({ request }: { request: Extract<DialogRequest, { kind: "goto" }> }) {
  const [value, setValue] = useState(String(request.line));
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);

  function submit(): void {
    const line = Number(value);
    if (line >= 1 && line <= request.lines) request.resolve(line);
    else setError(`Enter a line number from 1 to ${request.lines}`);
  }

  return (
    <Frame onEscape={() => request.resolve(null)}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="dialog-body">
          <h2>Go to line</h2>
          <label>
            Line number
            <input
              ref={input}
              className="text-field"
              inputMode="numeric"
              value={value}
              onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
            />
          </label>
          <div className="dialog-error" role="alert">
            {error}
          </div>
        </div>
        <div className="dialog-buttons">
          <button type="submit" className="primary">
            Go to
          </button>
          <button type="button" onClick={() => request.resolve(null)}>
            Cancel
          </button>
        </div>
      </form>
    </Frame>
  );
}

export default function Dialog() {
  const request = useUi((ui) => ui.dialog);
  if (!request) return null;
  return request.kind === "goto" ? (
    <GoToDialog request={request} />
  ) : (
    <ChoiceDialog request={request} />
  );
}
