/**
 * Import router: file or paste -> plain text + warnings.
 * No full text is written here; the caller computes features and stores
 * only metadata/statistics.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { assertCodePoints, assertFileSize, ImportError } from "./limits.mjs";
import { cleanText } from "./detect.mjs";
import { parseMd, parseTxt } from "./text.mjs";
import { parseDocx } from "./docx.mjs";
import { parseEpub } from "./epub.mjs";

const FORMAT_BY_EXT = new Map([
  [".txt", "txt"],
  [".md", "md"],
  [".markdown", "md"],
  [".docx", "docx"],
  [".epub", "epub"],
]);

export function inferFormat(filePath) {
  return FORMAT_BY_EXT.get(path.extname(String(filePath)).toLowerCase()) ?? "";
}

export function resolveInsideWorkspace(baseDir, candidate) {
  const base = path.resolve(String(baseDir));
  const resolved = path.resolve(base, String(candidate));
  if (resolved !== base && !resolved.startsWith(`${base}${path.sep}`)) {
    throw new ImportError("path-escape", "文件路径超出当前工作区。");
  }
  return resolved;
}

export function titleFromPath(filePath) {
  const base = path.basename(String(filePath));
  return base.replace(/\.[^.]+$/, "") || "未命名";
}

export async function readImportFile(filePath) {
  const resolved = path.resolve(String(filePath));
  const stat = await fs.stat(resolved);
  if (!stat.isFile()) throw new ImportError("not-a-file", "路径不是文件。");
  if (stat.size > 50 * 1024 * 1024) throw new ImportError("file-too-large", "文件超过 50MB 限制。");
  return fs.readFile(resolved);
}

export async function importSource({ path: filePath, text, title, format, forCheck = false } = {}) {
  if (filePath) {
    const buffer = await readImportFile(filePath);
    assertFileSize(buffer);
    const inferred = format || inferFormat(filePath);
    let parsed;
    if (inferred === "txt") parsed = parseTxt(buffer, forCheck);
    else if (inferred === "md") parsed = parseMd(buffer);
    else if (inferred === "docx") parsed = parseDocx(buffer);
    else if (inferred === "epub") parsed = parseEpub(buffer);
    else throw new ImportError("unsupported-format", "只支持 TXT/MD/DOCX/EPUB。");
    assertCodePoints(parsed.text);
    return {
      text: parsed.text,
      title: title || titleFromPath(filePath),
      format: parsed.format,
      warnings: parsed.warnings ?? [],
    };
  }

  const value = cleanText(text ?? "");
  if (!value.trim()) throw new ImportError("empty-text", "粘贴文本为空。");
  assertCodePoints(value);
  return {
    text: value,
    title: title || "粘贴文本",
    format: "paste",
    warnings: [],
  };
}
