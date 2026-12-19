/**
 * Import limits and safe zip handling. EPUB/DOCX are zips; treat every
 * archive as hostile until it passes these checks.
 */
import { unzipSync, strFromU8 } from "fflate";
import { LIMITS } from "../schema.mjs";

export class ImportError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function assertFileSize(buffer) {
  if (!buffer || buffer.length === 0) throw new ImportError("empty-file", "文件为空。");
  if (buffer.length > LIMITS.maxFileBytes) {
    throw new ImportError("file-too-large", `文件超过 ${Math.round(LIMITS.maxFileBytes / 1024 / 1024)}MB 限制。`);
  }
}

export function assertCodePoints(text) {
  const length = Array.from(String(text ?? "")).length;
  if (length > LIMITS.maxTextCodePoints) {
    throw new ImportError("text-too-large", `正文超过 ${LIMITS.maxTextCodePoints} 字上限。`);
  }
  return length;
}

export function unsafeZipPath(name) {
  const value = String(name ?? "").replaceAll("\\", "/");
  return (
    value.startsWith("/") ||
    /^[A-Za-z]:/.test(value) ||
    value.split("/").includes("..") ||
    value.includes("\u0000")
  );
}

export function safeUnzip(buffer) {
  assertFileSize(buffer);
  let entries = 0;
  let total = 0;
  const stats = [];
  const unzipped = unzipSync(buffer, {
    filter(file) {
      entries += 1;
      if (entries > LIMITS.maxEntries) throw new ImportError("zip-too-many-entries", "压缩包条目过多。");
      if (unsafeZipPath(file.name)) throw new ImportError("zip-unsafe-path", `压缩包包含不安全路径：${file.name}`);
      const original = Number(file.originalSize ?? 0);
      const compressed = Number(file.size ?? 0);
      if (original > LIMITS.maxUnzippedBytes || total + original > LIMITS.maxUnzippedBytes) {
        throw new ImportError("zip-too-large", "解压后内容超过上限。");
      }
      if (original > 1024 * 1024 && compressed > 0 && original / compressed > LIMITS.maxCompressionRatio) {
        throw new ImportError("zip-bomb", `压缩比异常：${file.name}`);
      }
      total += original;
      stats.push({ name: file.name, original, compressed });
      return true;
    },
  });
  return { entries: unzipped, stats, totalOriginal: total };
}

export function readZipText(entries, name) {
  const data = entries[name];
  if (!data) throw new ImportError("zip-missing-entry", `压缩包缺少 ${name}`);
  return strFromU8(data);
}

export function findZipEntry(entries, suffix) {
  return Object.keys(entries).find((name) => name.endsWith(suffix)) ?? "";
}

export function decodeXmlEntities(text) {
  return String(text ?? "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

export function assertNoDoctype(xml, label) {
  if (/<!DOCTYPE|<!ENTITY/i.test(String(xml ?? ""))) {
    throw new ImportError("xml-doctype", `${label} 含 DTD/实体声明，已拒绝。`);
  }
}

export function stripHtml(html) {
  // Only the simple HTML declaration is allowed, once and before the root.
  let value = String(html ?? "").replace(/^\s*(?:<\?xml\b[^?]*\?>\s*)?<!doctype\s+html\s*>/i, "");
  assertNoDoctype(value, "XHTML");
  value = value.replace(/<(\/?)[\w.-]+:([a-z][\w.-]*)\b/gi, "<$1$2");
  value = value.replace(/<script\b[\s\S]*?<\/script>/gi, "");
  value = value.replace(/<style\b[\s\S]*?<\/style>/gi, "");
  value = value.replace(/<!--[\s\S]*?-->/g, "");
  const body = /<body\b[^>]*>([\s\S]*?)<\/body\s*>/i.exec(value);
  if (body) value = body[1];
  else if (/<(?:html|head)\b/i.test(value)) return "";
  value = value.replace(/<br\s*\/?>/gi, "\n");
  value = value.replace(/<\/(p|div|h[1-6]|li|blockquote|section|article|tr)>/gi, "\n");
  value = value.replace(/<[^>]+>/g, "");
  value = decodeXmlEntities(value);
  return value
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
