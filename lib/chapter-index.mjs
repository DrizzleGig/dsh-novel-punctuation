import fs from "node:fs/promises";
import { hashText } from "./schema.mjs";
import { chapterLabel } from "./core/text.mjs";

// A preview returns counts and a digest only. Never quarantine, repair or
// return title content during a scan. Recheck each source under its work lock.
async function inspect(store, workId, sourceId) {
  const file = store.resolve(`works/${workId}/sources/${sourceId}.json`);
  const raw = await fs.readFile(file, "utf8");
  const source = JSON.parse(raw);
  if (source.workId !== workId || source.sourceId !== sourceId || !Array.isArray(source.chunks)) {
    throw new Error("来源索引无效。");
  }
  let count = 0;
  for (const [index, chunk] of source.chunks.entries()) {
    if (!chunk || typeof chunk !== "object" || Array.isArray(chunk)) throw new Error("章节索引无效。");
    const label = chapterLabel(index);
    if (chunk.title && chunk.title !== label && !["全文", "卷首"].includes(chunk.title)) {
      chunk.title = label;
      count++;
    }
  }
  return { source, count, digest: hashText(raw) };
}

export async function chapterIndex(store, options = {}) {
  const changes = [];
  let skipped = 0;
  let titles = 0;
  for (const workId of (await store.listDirs("works")).sort()) {
    if (!/^w_[A-Za-z0-9_-]+$/.test(workId)) continue;
    for (const file of (await store.listFiles(`works/${workId}/sources`)).sort()) {
      if (!/^src_[A-Za-z0-9_-]+\.json$/.test(file)) continue;
      const sourceId = file.slice(0, -5);
      try {
        const { count, digest } = await inspect(store, workId, sourceId);
        if (count) changes.push({ workId, sourceId, digest });
        titles += count;
      } catch {
        skipped++;
      }
    }
  }
  const previewToken = hashText(JSON.stringify(changes));
  if (!options.confirmed) return { sources: changes.length, titles, skipped, previewToken };
  if (options.confirmed !== true || options.previewToken !== previewToken) {
    throw Object.assign(new Error("来源已变化，请重新预览清理范围。"), { code: "stale-preview" });
  }
  let updated = 0;
  let replaced = 0;
  for (const { workId, sourceId, digest } of changes) {
    await store.withLock("work:" + workId, async () => {
      try {
        const current = await inspect(store, workId, sourceId);
        if (current.digest !== digest) { skipped++; return; }
        await store.saveSource(workId, current.source);
        updated++;
        replaced += current.count;
      } catch {
        skipped++;
      }
    });
  }
  return { updated, replaced, skipped };
}
