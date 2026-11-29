import {
  assertNoDoctype,
  decodeXmlEntities,
  findZipEntry,
  ImportError,
  readZipText,
  safeUnzip,
} from "./limits.mjs";

export function parseDocx(buffer) {
  const { entries, stats } = safeUnzip(buffer);
  const documentPath = findZipEntry(entries, "word/document.xml");
  if (!documentPath) throw new ImportError("docx-no-document", "DOCX 缺少 word/document.xml。");
  let xml = readZipText(entries, documentPath);
  assertNoDoctype(xml, "DOCX");
  xml = xml.replace(/<w:delText\b[\s\S]*?<\/w:delText>/g, "");
  xml = xml.replace(/<w:instrText\b[\s\S]*?<\/w:instrText>/g, "");
  xml = xml.replace(/<w:p\b[^>]*\/>/g, "\n");
  xml = xml.replace(/<\/w:p>/g, "\n");
  xml = xml.replace(/<w:tab\b[^>]*\/>/g, "\t");
  xml = xml.replace(/<w:br\b[^>]*\/>/g, "\n");
  xml = xml.replace(/<[^>]+>/g, "");
  const text = decodeXmlEntities(xml)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) throw new ImportError("docx-empty", "DOCX 没有可提取的正文。");
  return {
    text,
    format: "docx",
    warnings: stats.length > 1 ? [] : ["DOCX 结构较简单，脚注/批注可能未纳入。"],
  };
}
