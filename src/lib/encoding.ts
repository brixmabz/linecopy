export type LineEnding = "CRLF" | "LF" | "CR";
export type Encoding = "UTF-8" | "UTF-8 with BOM" | "UTF-16 LE" | "UTF-16 BE" | "ANSI";

export const EOL_TEXT: Record<LineEnding, string> = { CRLF: "\r\n", LF: "\n", CR: "\r" };
export const EOL_LABEL: Record<LineEnding, string> = {
  CRLF: "Windows (CRLF)",
  LF: "Unix (LF)",
  CR: "Macintosh (CR)",
};

/** The most common ending wins; a file without line breaks gets Windows'. */
export function detectLineEnding(text: string): LineEnding {
  let crlf = 0;
  let lf = 0;
  let cr = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 10) lf++;
    else if (code === 13) {
      if (text.charCodeAt(i + 1) === 10) {
        crlf++;
        i++;
      } else cr++;
    }
  }
  if (crlf >= lf && crlf >= cr) return "CRLF";
  return lf >= cr ? "LF" : "CR";
}

export function decode(bytes: Uint8Array): { text: string; encoding: Encoding } {
  // TextDecoder drops the matching BOM itself.
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(bytes), encoding: "UTF-8 with BOM" };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes), encoding: "UTF-16 LE" };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes), encoding: "UTF-16 BE" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "UTF-8" };
  } catch {
    // Not UTF-8: reading it as such would destroy accented characters on save.
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "ANSI" };
  }
}

function utf16(text: string, littleEndian: boolean): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(2 + text.length * 2);
  const data = new DataView(bytes.buffer);
  data.setUint16(0, 0xfeff, littleEndian);
  for (let i = 0; i < text.length; i++) {
    data.setUint16(2 + i * 2, text.charCodeAt(i), littleEndian);
  }
  return bytes;
}

function ansi(text: string): Uint8Array<ArrayBuffer> | null {
  const all = new TextDecoder("windows-1252").decode(Uint8Array.from({ length: 256 }, (_, i) => i));
  const table = new Map([...all].map((char, byte) => [char, byte]));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const byte = table.get(text.charAt(i));
    if (byte === undefined) return null;
    bytes[i] = byte;
  }
  return bytes;
}

/** Falls back to UTF-8 when ANSI can't hold the text; returns what was used. */
export function encode(
  text: string,
  encoding: Encoding,
): { bytes: Uint8Array<ArrayBuffer>; encoding: Encoding } {
  switch (encoding) {
    case "UTF-16 LE":
      return { bytes: utf16(text, true), encoding };
    case "UTF-16 BE":
      return { bytes: utf16(text, false), encoding };
    case "UTF-8 with BOM":
      return { bytes: new TextEncoder().encode("﻿" + text), encoding };
    case "ANSI": {
      const bytes = ansi(text);
      if (bytes) return { bytes, encoding };
      break;
    }
  }
  return { bytes: new TextEncoder().encode(text), encoding: "UTF-8" };
}
