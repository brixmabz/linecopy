import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";

/** Windows clipboard text uses CRLF; the editor uses LF internally. */
export function copyText(text: string): Promise<void> {
  return writeText(text.replace(/\r?\n/g, "\r\n"));
}

/** Empty when the clipboard holds no text. */
export async function pasteText(): Promise<string> {
  try {
    return await readText();
  } catch {
    return "";
  }
}
