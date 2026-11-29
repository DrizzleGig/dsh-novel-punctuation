import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { parseTxt, parseMd } from "../lib/import/text.mjs";
import { parseDocx } from "../lib/import/docx.mjs";
import { parseEpub } from "../lib/import/epub.mjs";
import { safeUnzip, ImportError } from "../lib/import/limits.mjs";
import { resolveInsideWorkspace } from "../lib/import/index.mjs";
import { PunctuationStore } from "../lib/store.mjs";
import { PunctuationService } from "../lib/service.mjs";

function buffer(text) {
  return new TextEncoder().encode(text);
}

function docxBuffer(body) {
  const files = {
    "[Content_Types].xml": strToU8("<Types/>"),
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${body}</w:body></w:document>`),
  };
  return Buffer.from(zipSync(files));
}

function epubBuffer() {
  const files = {
    "mimetype": strToU8("application/epub+zip"),
    "META-INF/container.xml": strToU8('<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'),
    "OEBPS/content.opf": strToU8('<?xml version="1.0"?><package><manifest><item id="c1" href="chapter1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c1"/></spine></package>'),
    "OEBPS/chapter1.xhtml": strToU8('<?xml version="1.0"?><html><body><p>他走了,</p><p>你说。</p></body></html>'),
  };
  return Buffer.from(zipSync(files));
}

const SAMPLE = `他走进屋子，看见她坐在窗边。
“你来了。”她说。
“嗯。”他把伞靠在门边，雨水顺着伞骨往下滴。
她没回头，只说：“把门关上。”
他愣了一下，还是把门带上了。
`;

test("TXT and MD import keep text and strip frontmatter", () => {
  assert.equal(parseTxt(buffer("第一章\n正文。")).text, "第一章\n正文。");
  const md = parseMd(buffer("---\ntitle: x\n---\n正文。\n<!-- note -->"));
  assert.equal(md.text.trim(), "正文。");
});

test("DOCX extracts w:t text and paragraph breaks", () => {
  const docx = docxBuffer("<w:p><w:r><w:t>他走了,</w:t></w:r></w:p><w:p><w:r><w:t>你说。</w:t></w:r></w:p>");
  const parsed = parseDocx(docx);
  assert.match(parsed.text, /他走了,/);
  assert.match(parsed.text, /你说。/);
});

test("EPUB follows the spine and strips markup", () => {
  const parsed = parseEpub(epubBuffer());
  assert.match(parsed.text, /他走了/);
  assert.match(parsed.text, /你说。/);
});

test("zip path traversal is rejected", () => {
  const zip = Buffer.from(zipSync({ "../evil.txt": strToU8("x") }));
  assert.throws(() => safeUnzip(zip), (error) => error instanceof ImportError && error.code === "zip-unsafe-path");
});

test("DTD in DOCX is rejected", () => {
  const docx = docxBuffer("<!DOCTYPE foo><w:p><w:r><w:t>正文</w:t></w:r></w:p>");
  assert.throws(() => parseDocx(docx), /DTD/);
});

test("workspace path guard rejects escapes", () => {
  const base = "D:\\Novel-gate\\tmp\\ws";
  assert.throws(() => resolveInsideWorkspace(base, "..\\evil.txt"), /超出当前工作区/);
  assert.throws(() => resolveInsideWorkspace(base, "D:\\Windows\\win.ini"), /超出当前工作区/);
  assert.equal(resolveInsideWorkspace(base, "book.txt"), "D:\\Novel-gate\\tmp\\ws\\book.txt");
});

test("service imports, builds profile, briefs, checks and applies", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "punct-"));
  try {
    const store = new PunctuationStore(dir);
    await store.init();
    const service = new PunctuationService({ store });
    const imported = await service.importSource({ text: SAMPLE.repeat(500), title: "测试书" });
    assert.equal(imported.chapters, 1);
    assert.ok(imported.chars > 20_000);

    const built = await service.buildProfile({ name: "测试指纹" });
    assert.ok(built.profile.profileId);
    assert.ok(["usable", "strong"].includes(built.quality));
    const detail = await service.getProfile(built.profile.profileId);
    assert.equal(detail.features.dashPerK.kind, "density");
    assert.equal(detail.features.quoteStyle.kind, "dist");
    const profileFile = path.join(dir, ".dsh-novel-punctuation", "profiles", built.profile.profileId, "profile.json");
    const storedProfile = JSON.parse(await fs.readFile(profileFile, "utf8"));
    assert.ok(Array.isArray(storedProfile.evidence));
    await assert.rejects(() => fs.access(path.join(dir, ".dsh-novel-punctuation", "profiles", built.profile.profileId, "evidence.jsonl")));

    const brief = await service.brief({});
    assert.ok(brief.text.includes("标点简报"));
    assert.ok(Array.from(brief.text).length <= 600);
    const tiny = await service.brief({ maxChars: 120 });
    assert.ok(Array.from(tiny.text).length <= 120);
    assert.ok(tiny.text.includes("注意"));

    const exported = await service.exportProfile(built.profile.profileId);
    assert.equal(exported.profile.evidence.length, 0);
    const importedProfile = await service.importProfile(JSON.stringify(exported));
    assert.notEqual(importedProfile.profile.profileId, built.profile.profileId);
    assert.ok(importedProfile.profile.quoteStyle.includes("引号"));
    await assert.rejects(() => service.importProfile("{}"), /不是有效/);

    const batch = await service.checkBatch({ text: "第一章 甲\n他走了, 你说。\n第二章 乙\n好。。\n" });
    assert.equal(batch.chapterCount, 2);
    assert.ok(batch.totalIssues >= 2);

    const checked = await service.check({ text: "他走了, 你说。等等..." });
    assert.ok(checked.reportId);
    assert.ok(checked.issues.some((issue) => issue.ruleId === "H04"));
    await assert.rejects(() => service.check({ text: "正文。", profileId: "pf_missing" }), /指纹不存在/);
    const applied = await service.apply({ text: "他走了, 你说。等等...", reportId: checked.reportId, auto: true });
    assert.equal(applied.text, "他走了， 你说。等等……");

    const locked = await service.feedback({ action: "lock", ruleId: "A02", profileId: built.profile.profileId });
    assert.ok(locked.overrides.lockedRuleIds.includes("A02"));
    await Promise.all([
      service.feedback({ action: "lock", ruleId: "A03", profileId: built.profile.profileId }),
      service.feedback({ action: "lock", ruleId: "A04", profileId: built.profile.profileId }),
    ]);
    const afterConcurrent = await service.getProfile(built.profile.profileId);
    assert.ok(afterConcurrent.overrides.lockedRuleIds.includes("A03"));
    assert.ok(afterConcurrent.overrides.lockedRuleIds.includes("A04"));
    const unlocked = await service.feedback({ action: "unlock", ruleId: "A02", profileId: built.profile.profileId });
    assert.ok(!unlocked.overrides.lockedRuleIds.includes("A02"));
    const before = (await service.listProfiles()).length;
    await assert.rejects(() => service.deleteProfile(""), /profileId|非法/);
    assert.equal((await service.listProfiles()).length, before);

    const stored = await fs.readFile(path.join(dir, ".dsh-novel-punctuation", "works", imported.workId, "sources", `${imported.sourceId}.json`), "utf8");
    assert.ok(stored.length < SAMPLE.repeat(500).length);
    assert.ok(!stored.includes(SAMPLE.repeat(2)));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("apply rejects a report whose profile was deleted", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "punct-stale-"));
  try {
    const store = new PunctuationStore(dir);
    await store.init();
    const service = new PunctuationService({ store });
    await service.importSource({ text: SAMPLE.repeat(500), title: "stale" });
    const built = await service.buildProfile({ name: "stale" });
    const checked = await service.check({ text: "他走了, 你说。", profileId: built.profile.profileId });
    await service.deleteProfile(built.profile.profileId);
    await assert.rejects(
      () => service.apply({ text: "他走了, 你说。", reportId: checked.reportId, auto: true }),
      /指纹已删除/,
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("store survives corrupt JSON and isolates its directory", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "punct-store-"));
  try {
    const store = new PunctuationStore(dir);
    await store.init();
    await fs.mkdir(path.join(store.root, "profiles", "bad"), { recursive: true });
    await fs.writeFile(path.join(store.root, "profiles", "bad", "profile.json"), "{not json", "utf8");
    const profiles = await store.listProfiles();
    assert.equal(profiles.length, 0);
    assert.ok(store.warnings.length >= 1);
    const outside = path.join(dir, "outside.txt");
    await fs.writeFile(outside, "keep", "utf8");
    await assert.rejects(() => store.deleteWork(""), /非法/);
    await assert.rejects(() => store.deleteSource("w1", ""), /非法/);
    await store.saveSettings({ region: "taiwan" });
    assert.equal((await store.getSettings()).region, "taiwan");
    assert.equal(await fs.readFile(outside, "utf8"), "keep");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
