import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs/promises";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { workspace } from "./workspace.mjs";
import { computeFeatures } from "../lib/analysis/features.mjs";
import { findPairs } from "../lib/core/tokenize.mjs";
import { parseDocx } from "../lib/import/docx.mjs";
import { parseEpub } from "../lib/import/epub.mjs";
import { runRules } from "../lib/rules/index.mjs";

test("adjacent pairs are siblings, real nesting remains nested and dialogue endings are local", () => {
  for (const text of ["“一。”“二。”“三。”", "“一。” “二。” “三。”", "「一。」\n「二。」\n「三。」"]) {
    assert.deepEqual(findPairs(text).pairs.map((p) => p.depth), [0, 0, 0]);
    assert.equal(computeFeatures(text).dialogueTurns, 3);
  }
  assert.deepEqual(findPairs("“他说‘好’。”").pairs.map((p) => p.depth), [0, 1]);
  assert.equal(computeFeatures("(甲)“好。”").dialogueTurns, 1);
  assert.deepEqual(computeFeatures("“好，走吧”“好，走吧。 ”").features.insideQuoteFinal.dist, { none: 1, "。": 1 });
  assert.ok(runRules({ text: "“甲。”「乙。」", settings: {} }).issues.some((i) => i.ruleId === "H02"));
});

test("densities describe occurrences, brief flags omitted advice and respects its exact limit", async (t) => {
  const { service } = await workspace(t);
  await service.importSource({ text: "甲".repeat(500) + "——" + "乙".repeat(500) + "……" });
  const { profile } = await service.buildProfile();
  const data = await service.getProfile(profile.profileId);
  assert.equal(profile.statsVersion, 2);
  for (const key of ["dash", "ellipsis"]) {
    assert.equal(data.features[key + "Form"].count, 1);
    assert.equal(data.features[key + "PerK"].value, 1);
    assert.equal(data.features[key + "PerK"].count, 1);
  }
  const full = await service.brief();
  assert.match(full.text, /破折号约 1 次/);
  assert.equal(full.truncated, false);
  assert.equal(full.shownAdvice, full.advice.length);
  for (const maxChars of [0, 1, 60, 120, 150]) {
    const small = await service.brief({ maxChars });
    assert.ok(Array.from(small.text).length <= maxChars);
    assert.equal(small.truncated, true);
    assert.ok(small.shownAdvice < small.advice.length);
  }
});

test("A01 requires enough evidence on both sides", async (t) => {
  const { service } = await workspace(t);
  for (const n of [1, 3]) {
    const src = await service.importSource({ text: "明月当空，远山如黛。".repeat(2500) + "\n" + "「行。」".repeat(n) });
    const { profile: { profileId } } = await service.buildProfile({ sourceIds: [src.sourceId] });
    for (const turns of [1, 3]) {
      const { issues } = await service.check({ profileId, text: "“走。”".repeat(turns) });
      assert.equal(issues.some((i) => i.ruleId === "A01"), n >= 3 && turns >= 3);
    }
  }
});

test("portable profiles reject invalid measurements and strip nested annotations on both boundaries", async (t) => {
  const { service, store } = await workspace(t);
  await service.importSource({ text: "她说：“明天……还来吗？”" });
  const original = (await service.buildProfile()).profile;
  const originalData = await store.getProfile(original.profileId);
  const marker = "模拟旧记录附注甲";
  originalData.features.quoteStyle.evidence = [{ quote: marker }];
  originalData.features.freeText = { note: marker };
  originalData.extra = marker;
  await store.saveProfile(originalData);
  const exported = await service.exportProfile(original.profileId);
  assert.doesNotMatch(JSON.stringify(exported), new RegExp(marker));
  exported.profile.features.quoteStyle.notes = marker;
  exported.profile.quality = "strong";
  const { profile: imported } = await service.importProfile(exported);
  assert.equal(imported.quality, "insufficient");
  assert.doesNotMatch(JSON.stringify(await store.getProfile(imported.profileId)), new RegExp(marker));
  const compared = await service.compareProfiles(original.profileId, imported.profileId);
  assert.equal(compared.rows.length, 33);
  assert.ok(compared.rows.every((r) => r.left === r.right));
  const valid = exported.profile;
  for (const patch of [
    { schemaVersion: 999 }, { statsVersion: 12 }, { eligibleCodePoints: -1 }, { chunkCount: -2 },
    { features: [] }, { features: {} }, { features: { unsupported: {} } },
    { features: { quoteStyle: { kind: "dist", dist: {}, count: 0 } } },
    { features: { dashPerK: { kind: "density", value: 1, n: 0 } } },
    { features: { quoteStyle: { kind: "dist", dist: { unknown: 1 }, count: 1 } } },
    { features: { quoteStyle: { kind: "dist", dist: { curly: -1 }, count: 1 } } },
    { features: { quoteStyle: { kind: "dist", dist: { curly: 1 }, count: 1.5 } } },
    { features: { commaPerK: { kind: "density", value: Infinity } } },
    { features: { dialogueCharRatio: { kind: "ratio", value: 3 } } },
  ]) {
    await assert.rejects(service.importProfile({ ...valid, ...patch }), { code: "bad-profile" });
  }
  assert.equal((await store.listProfiles()).length, 2);
});

test("old density units are labelled, excluded from comparisons and refreshed from saved counts", async (t) => {
  const { store, service } = await workspace(t);
  const { workId, sourceId } = await service.importSource({ text: "甲——乙……" });
  const source = await store.getSource(workId, sourceId);
  delete source.statsVersion;
  source.chunks[0].features.dashPerK.count = 2;
  await store.saveSource(workId, source);
  const { profile } = await service.buildProfile();
  assert.equal((await store.getProfile(profile.profileId)).features.dashPerK.count, 1);
  assert.deepEqual(await store.getSource(workId, sourceId), source);
  const old = await service.exportProfile(profile.profileId);
  delete old.profile.statsVersion;
  const id = (await service.importProfile(old)).profile.profileId;
  assert.match((await service.brief({ profileId: id })).text, /旧统计/);
  const compared = await service.compareProfiles(id, profile.profileId);
  assert.ok(compared.warning);
  assert.ok(!compared.rows.some((row) => row.key === "dashPerK"));
});

test("TXT path checks preserve CRLF and extracted files declare UTF-16 coordinate basis", async (t) => {
  const { dir, call } = await workspace(t);
  const text = "头一段。\r\n小舟,到了。\r\n";
  const file = path.join(dir, "书.txt");
  await fs.writeFile(file, text);
  const pathCheck = await call("check", { path: "书.txt" });
  const pasteCheck = await call("check", { text });
  assert.equal(pathCheck.coordinates.basis, "decoded");
  assert.equal(pasteCheck.coordinates.basis, "original");
  assert.equal(pathCheck.issues[0].startUtf16, text.indexOf(","));
  assert.deepEqual(pathCheck.issues, pasteCheck.issues);
  const applied = await call("apply", { text, reportId: pathCheck.reportId, auto: true });
  assert.equal(applied.text, text.replace(",", "，"));
  assert.equal(await fs.readFile(file, "utf8"), text);
  await fs.writeFile(path.join(dir, "书.md"), "---\ntitle: 说明\n---\n" + text);
  const md = await call("check", { path: "书.md" });
  assert.equal(md.coordinates.basis, "extracted");
  assert.equal(md.coordinates.unit, "UTF-16");
  assert.equal(md.issues[0].startUtf16, 7);
});

test("DOCX ignores XML formatting and keeps explicit paragraph, tab and break elements", () => {
  const runs = ["<w:r><w:t>小舟</w:t></w:r>", "<w:r><w:t>,到了。</w:t></w:r>"];
  for (const indent of ["", "\n    "]) {
    const body = "<w:p>" + runs.join(indent) + "<w:tab/><w:t>甲&amp;乙</w:t><w:br/><w:t>雨</w:t>" +
      "<w:instrText>忽略域代码</w:instrText><w:delText>已删</w:delText></w:p><w:p><w:t>末段</w:t></w:p>";
    const input = zipSync({ "word/document.xml": strToU8("<w:document><w:body>" + body + "</w:body></w:document>") });
    assert.equal(parseDocx(input).text, "小舟,到了。\t甲&乙\n雨\n末段");
  }
});

test("prefixed EPUB container, OPF and XHTML preserve the spine and body", () => {
  const epub = zipSync({
    "META-INF/container.xml": strToU8('<c:container><c:rootfile full-path="OPS/book.opf"/></c:container>'),
    "OPS/book.opf": strToU8('<opf:package xmlns:opf="http://www.idpf.org/2007/opf"><opf:manifest>' +
      '<opf:item id="a" href="a.xhtml"/><opf:item id="b" href="b.xhtml"/></opf:manifest>' +
      '<opf:spine><opf:itemref idref="b"/><opf:itemref idref="a"/></opf:spine></opf:package>'),
    "OPS/a.xhtml": strToU8("<h:html><h:head>元数据</h:head><h:body><h:p>末章</h:p></h:body></h:html>"),
    "OPS/b.xhtml": strToU8("<html><body><p>开篇</p></body></html>"),
  });
  assert.equal(parseEpub(epub).text, "开篇\n\n末章");
});
