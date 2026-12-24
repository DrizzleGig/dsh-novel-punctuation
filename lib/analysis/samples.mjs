// Explicitly selected baselines, independent of work imports and rule locks.
// Never persist the sample text, locations, or a speaker inferred from prose.
import fs from "node:fs/promises";
import { eligibleCodePoints, round } from "../core/text.mjs";
import { protectedRanges } from "../core/markdown.mjs";
import { analyzeSegments } from "./segments.mjs";
import { maskProtected } from "./features.mjs";
import { hashText, makeId, nowIso, codePointLength } from "../schema.mjs";

const labels = { book: "整段", dialogue: "对白", narration: "叙述", thought: "心理描写", role: "角色对白" };
const measures = [
  ["dash", "破折号", /—+|--+/gu, "留意插入语和突然中断的停顿。"],
  ["ellipsis", "省略号", /…+|\.{3,}/gu, "看看犹豫和留白是否符合人物语气。"],
  ["stack", "叠用问叹号", /[！？!?]{2,}/gu, "检查情绪强调是否集中在少数台词。"],
  ["question", "问号", /[？?]+/gu, "确认追问和反问的频率是否适合本场戏。"],
  ["exclaim", "叹号", /[！!]+/gu, "留意强调语气的变化。"],
  ["semi", "分号", /[；;]/gu, "检查并列分句是否需要这种停顿。"],
  ["colon", "冒号", /[：:]/gu, "核对提示语和列举的节奏。"],
  ["comma", "逗号", /[，,]/gu, "留意分句长短和换气节奏。"],
  ["period", "句号", /。/gu, "对照短句断句的频率。"],
];
const minimum = 100;
const validId = (id) => typeof id === "string" && /^sample_[0-9a-f]{16}$/.test(id);
const channels = (kind) => kind === "book" ? ["book", "dialogue", "narration"] : [kind];
const density = (count, chars) => chars ? round(count * 1000 / chars, 2) : 0;
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function emptyStats(kind) {
  return Object.fromEntries(channels(kind).map((channel) => [channel, {
    chars: 0, counts: Object.fromEntries(measures.map(([key]) => [key, 0])),
  }]));
}

function measure(text, kind, max, track = false) {
  requireValue(Object.hasOwn(labels, kind), "请选择样本类型。");
  requireValue(typeof text === "string" && text.trim(), "请填入需要分析的正文。");
  requireValue(codePointLength(text) <= max, "样本文本超过上限，请按章节拆分。");
  const masked = maskProtected(text, protectedRanges(text));
  const stats = emptyStats(kind);
  const locations = {};
  let skipped = 0;
  function add(channel, start, end) {
    if (start >= end || !stats[channel]) return;
    const part = masked.slice(start, end);
    const bucket = stats[channel];
    bucket.chars += eligibleCodePoints(part);
    for (const [key, , pattern] of measures) {
      for (const match of part.matchAll(pattern)) {
        bucket.counts[key]++;
        if (track) {
          const marks = locations[channel + "." + key] ??= [];
          if (marks.length < 5) marks.push({ startUtf16: start + match.index, endUtf16: start + match.index + match[0].length });
        }
      }
    }
  }
  if (kind === "thought") {
    // The author explicitly selected an interior monologue. Do not classify it from verbs.
    add(kind, 0, masked.length);
  } else {
    const segments = analyzeSegments(masked);
    const unquoted = !/[“”‘’「」『』"]/.test(masked);
    for (const p of segments.paragraphs) {
      if (p.confidence === "low" || p.text.includes('"')) { skipped++; continue; }
      add("book", p.start, p.end);
      if (unquoted && (kind === "role" || kind === "dialogue")) {
        add(kind, p.start, p.end);
        continue;
      }
      let cursor = p.start;
      for (const span of p.dialogueSpans) {
        add("narration", cursor, span.start);
        add(kind === "role" ? "role" : "dialogue", span.contentStart, span.contentEnd);
        cursor = span.end;
      }
      add("narration", cursor, p.end);
    }
  }
  requireValue(stats[kind].chars, "没有可用的" + labels[kind] + "文本，请核对引号、样本范围与保护区。");
  return { stats, locations, skipped };
}

function summary(sample) {
  const { id, kind, name, revision, skipped, stats } = sample;
  const parts = channels(kind).filter((channel) => stats[channel].chars).map((channel) => {
    const { chars, counts } = stats[channel];
    const marks = measures.map(([key, label]) => label + " " + density(counts[key], chars)).join("、");
    return labels[channel] + "（" + chars + " 字" + (chars < minimum ? "，样本偏少" : "") + "）每千字 " + marks + "。";
  });
  const brief = ["【" + name + " · " + labels[kind] + "】", ...parts, "只参考标点节奏，场景和人物意图优先，切勿机械凑数。"].join("\n");
  return { id, kind, name, revision, skipped, chars: stats[kind].chars, brief };
}

function isSample(item, id) {
  return item?.id === id && item.version === 1 && Object.hasOwn(labels, item.kind)
    && typeof item.name === "string" && Array.isArray(item.hashes) && item.hashes.length === item.revision
    && channels(item.kind).every((key) => {
      const row = item.stats?.[key];
      return Number.isSafeInteger(row?.chars) && row.chars >= 0
        && measures.every(([m]) => Number.isSafeInteger(row.counts?.[m]) && row.counts[m] >= 0);
    });
}

async function readSample(store, id, expected) {
  requireValue(validId(id), "请选择有效的样本。");
  const item = await store.readJson("samples/" + id + ".json");
  requireValue(isSample(item, id), "样本已删除或损坏，请刷新列表。");
  if (expected != null) requireValue(item.revision === expected, "样本已更新，请刷新后再试。");
  return item;
}

export async function listSamples(store) {
  const items = [];
  for (const file of await store.listFiles("samples")) {
    const id = file.slice(0, -5);
    if (!file.endsWith(".json") || !validId(id)) continue;
    const item = await store.readJson("samples/" + file);
    if (isSample(item, id)) items.push(summary(item));
    else store.warnings.push("已跳过异常的标点样本。");
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
}

export async function saveSample(store, { id, revision, kind, name, text }) {
  const settings = await store.getSettings();
  const result = measure(text, kind, settings.maxInputCodePoints);
  const digest = hashText(text.trim().replace(/\r\n?/g, "\n"));
  return store.withLock("samples", async () => {
    let item;
    if (id != null) {
      requireValue(Number.isSafeInteger(revision), "追加时请指定样本版本。");
      item = await readSample(store, id, revision);
      requireValue(item.kind === kind, "样本类型不匹配，不能跨类型追加。");
      requireValue(!item.hashes.includes(digest), "这段内容已经学过，无需重复追加。");
    } else {
      requireValue(typeof name === "string" && name.trim() && codePointLength(name.trim()) <= 48
        && !/[\r\n\t]/.test(name), "请输入 1 到 48 字的样本名称，角色建议使用书名和人名。");
      name = name.trim();
      const existing = await listSamples(store);
      requireValue(!existing.some((s) => s.kind === kind && s.name === name), "同类样本已存在，请选择追加或更换名称。");
      item = { id: makeId("sample"), kind, name, version: 1, revision: 0, skipped: 0, hashes: [], stats: emptyStats(kind) };
    }
    for (const [key, row] of Object.entries(result.stats)) {
      const dest = item.stats[key];
      dest.chars += row.chars;
      for (const [m] of measures) dest.counts[m] += row.counts[m];
    }
    item.skipped += result.skipped;
    item.hashes.push(digest);
    item.revision++;
    item.updatedAt = nowIso();
    await store.writeJson("samples/" + item.id + ".json", item);
    return summary(item);
  });
}

export async function deleteSample(store, { id, revision, confirmed }) {
  requireValue(confirmed === true && Number.isSafeInteger(revision), "请确认要删除的样本和版本。");
  return store.withLock("samples", async () => {
    await readSample(store, id, revision);
    await fs.unlink(store.resolve("samples/" + id + ".json"));
    return { deleted: true };
  });
}

export async function compareDraft(store, { id, revision, kind = "book", reference, text }) {
  requireValue(id == null || reference == null, "已保存样本和临时定稿只能选择一项。");
  const { maxInputCodePoints: max } = await store.getSettings();
  const sample = id != null ? await readSample(store, id, revision) : null;
  if (sample) kind = sample.kind;
  const left = sample ?? measure(reference, kind, max);
  const right = measure(text, kind, max, true);
  const groups = channels(kind).map((key) => {
    const a = left.stats[key], b = right.stats[key];
    const sparse = Math.min(a.chars, b.chars) < minimum;
    const rows = measures.map(([metric, label, , hint]) => {
      const before = a.counts[metric], after = b.counts[metric];
      const base = density(before, a.chars), current = density(after, b.chars);
      const delta = round(current - base, 2);
      const notable = !sparse && Math.max(before, after) >= 3 && Math.abs(delta) >= Math.max(1, base * 0.4);
      return { key: metric, label, before, after, base, current, delta, notable, hint,
        marks: right.locations[key + "." + metric] ?? [] };
    }).sort((x, y) => Number(y.notable) - Number(x.notable) || Math.abs(y.delta) - Math.abs(x.delta));
    return { key, label: labels[key], baseChars: a.chars, draftChars: b.chars, sparse, rows };
  });
  return { groups, referenceName: sample?.name || "本次定稿", skipped: [left.skipped, right.skipped] };
}
