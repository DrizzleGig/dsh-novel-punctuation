import path from "node:path";
import {
  assertNoDoctype,
  findZipEntry,
  ImportError,
  readZipText,
  safeUnzip,
  stripHtml,
} from "./limits.mjs";

function attr(tag, name) {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return match?.[1] ?? match?.[2] ?? "";
}

function entryByPath(entries, wanted) {
  const normalized = String(wanted).replaceAll("\\", "/").replace(/^\.\//, "");
  if (entries[normalized]) return entries[normalized];
  const suffix = normalized.startsWith("/") ? normalized : `/${normalized}`;
  const key = Object.keys(entries).find((name) => name.replaceAll("\\", "/").endsWith(suffix));
  return key ? entries[key] : null;
}

export function parseEpub(buffer) {
  const { entries } = safeUnzip(buffer);
  const containerPath = findZipEntry(entries, "META-INF/container.xml");
  if (!containerPath) throw new ImportError("epub-no-container", "EPUB 缺少 META-INF/container.xml。");
  const container = readZipText(entries, containerPath);
  assertNoDoctype(container, "container.xml");
  const rootfile = attr(/<(?:[\w.-]+:)?rootfile\b[^>]*>/i.exec(container)?.[0] ?? "", "full-path");
  if (!rootfile) throw new ImportError("epub-no-rootfile", "EPUB 找不到 OPF。");
  const opfPath = decodeURIComponent(rootfile).replaceAll("\\", "/");
  const opfBytes = entryByPath(entries, opfPath);
  if (!opfBytes) throw new ImportError("epub-missing-opf", `EPUB 缺少 ${opfPath}`);
  const opf = new TextDecoder("utf-8").decode(opfBytes);
  assertNoDoctype(opf, "OPF");

  const items = new Map();
  for (const match of opf.matchAll(/<(?:[\w.-]+:)?item\b[^>]*>/gi)) {
    const tag = match[0];
    const id = attr(tag, "id");
    const href = attr(tag, "href");
    const mediaType = attr(tag, "media-type");
    if (id && href) items.set(id, { href: decodeURIComponent(href), mediaType });
  }
  const spine = [];
  for (const match of opf.matchAll(/<(?:[\w.-]+:)?itemref\b[^>]*>/gi)) {
    const idref = attr(match[0], "idref");
    if (idref && items.has(idref)) spine.push(items.get(idref));
  }
  const ordered = spine.length ? spine : [...items.values()].filter((item) => /html|xml/i.test(item.mediaType) && !/nav/i.test(item.href));
  if (!ordered.length) throw new ImportError("epub-no-spine", "EPUB 没有可读的正文条目。");

  const base = path.posix.dirname(opfPath);
  const chapters = [];
  const warnings = [];
  for (const item of ordered) {
    const resolved = path.posix.normalize(path.posix.join(base, item.href));
    const bytes = entryByPath(entries, resolved);
    if (!bytes) {
      warnings.push(`跳过缺失条目：${resolved}`);
      continue;
    }
    const html = new TextDecoder("utf-8").decode(bytes);
    const text = stripHtml(html);
    if (text) chapters.push(text);
  }
  if (!chapters.length) throw new ImportError("epub-empty", "EPUB 没有提取到正文。");
  return {
    text: chapters.join("\n\n"),
    format: "epub",
    warnings: [...warnings, "EPUB 只提取正文；脚注、图片说明可能未纳入。"],
  };
}
