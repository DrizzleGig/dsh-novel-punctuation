/**
 * Fix planning: select issues, validate their edits, reject overlaps
 * and pair groups that would be applied partially.
 */
import { splitsSurrogate } from "../core/tokenize.mjs";

export function validateEdit(text, edit) {
  if (!edit || typeof edit !== "object") return "编辑为空";
  const start = Number(edit.startUtf16);
  const end = Number(edit.endUtf16);
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > text.length) {
    return "编辑偏移越界";
  }
  if (splitsSurrogate(text, start, end)) return "编辑切开代理对";
  if (typeof edit.expectedBefore !== "string") return "缺少 expectedBefore";
  if (text.slice(start, end) !== edit.expectedBefore) return "原文已变化（expectedBefore 不匹配）";
  if (typeof edit.after !== "string") return "缺少 after";
  return null;
}

export function planEdits(text, issues, selectedIssueIds) {
  const source = String(text ?? "");
  const wanted = selectedIssueIds?.length ? new Set(selectedIssueIds) : null;
  const chosen = (issues ?? []).filter((issue) => (wanted ? wanted.has(issue.issueId) : true) && (issue.edits?.length ?? 0) > 0);
  const edits = [];
  const rejected = [];

  for (const issue of chosen) {
    const group = issue.edits ?? [];
    const problem = group.map((edit) => validateEdit(source, edit)).find(Boolean);
    if (problem) {
      rejected.push({ issueId: issue.issueId, reason: problem });
      continue;
    }
    edits.push(...group);
  }

  const sorted = [...edits].sort((a, b) => a.startUtf16 - b.startUtf16 || a.endUtf16 - b.endUtf16);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i].startUtf16 < sorted[i - 1].endUtf16) {
      throw Object.assign(new Error("选中的建议有重叠编辑；请取消其中一条后重试。"), {
        code: "overlapping-edits",
        details: { previous: sorted[i - 1].editId, current: sorted[i].editId },
      });
    }
  }

  return { edits: sorted, rejected };
}
