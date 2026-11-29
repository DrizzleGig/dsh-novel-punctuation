/**
 * Encoding detection for imported text. UTF-8 first, then GB18030,
 * then a lossy fallback; never crash on a weird file.
 */
export function decodeBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "utf-8-bom" };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "utf-16le" };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "utf-16be" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    try {
      return { text: new TextDecoder("gb18030").decode(bytes), encoding: "gb18030" };
    } catch {
      return { text: new TextDecoder("utf-8").decode(bytes), encoding: "utf-8-lossy" };
    }
  }
}

export function cleanText(text) {
  return String(text ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\u0000/g, "")
    .replace(/[\u200b-\u200d\u2060]/g, "")
    .replace(/\r\n?/g, "\n");
}
