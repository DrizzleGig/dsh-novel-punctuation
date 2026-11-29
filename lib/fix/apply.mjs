/**
 * Apply punctuation-only edits and prove the invariants:
 * - stripPunctuation(before) === stripPunctuation(after)
 * - newline sequence unchanged
 * - no edit in a protected range, no surrogate split
 * - every applied edit is reversible
 */
import { splitsSurrogate, stripPunctuation } from "../core/tokenize.mjs";
import { validateEdit } from "./planner.mjs";

function overlap(a, b) {
  return a.startUtf16 < b.endUtf16 && a.endUtf16 > b.startUtf16;
}

export function applyEdits({ text, edits, protectedRanges = [] }) {
  const source = String(text ?? "");
  if (!Array.isArray(edits) || edits.length === 0) {
    return { ok: true, text: source, applied: [], invariant: invariant(source, source) };
  }

  const sorted = [...edits].sort((a, b) => a.startUtf16 - b.startUtf16 || a.endUtf16 - b.endUtf16);
  for (let i = 1; i < sorted.length; i += 1) {
    if (overlap(sorted[i - 1], sorted[i])) {
      throw Object.assign(new Error("编辑重叠，整批拒绝。"), { code: "overlapping-edits" });
    }
  }

  for (const edit of sorted) {
    const problem = validateEdit(source, edit);
    if (problem) throw Object.assign(new Error(problem), { code: "invalid-edit", details: { editId: edit.editId } });
    if (protectedRanges.some((range) => edit.startUtf16 < range.end && edit.endUtf16 > range.start)) {
      throw Object.assign(new Error("编辑落在受保护区间（代码/链接/URL 等），整批拒绝。"), { code: "protected-edit", details: { editId: edit.editId } });
    }
    if (splitsSurrogate(source, edit.startUtf16, edit.endUtf16)) {
      throw Object.assign(new Error("编辑切开代理对，整批拒绝。"), { code: "surrogate-edit" });
    }
  }

  let output = source;
  const descending = [...sorted].sort((a, b) => b.startUtf16 - a.startUtf16);
  for (const edit of descending) {
    output = output.slice(0, edit.startUtf16) + edit.after + output.slice(edit.endUtf16);
  }

  let cumulative = 0;
  const applied = sorted.map((edit) => {
    const outputStartUtf16 = edit.startUtf16 + cumulative;
    cumulative += edit.after.length - (edit.endUtf16 - edit.startUtf16);
    return { ...edit, outputStartUtf16 };
  });

  const check = invariant(source, output);
  if (!check.ok) {
    throw Object.assign(new Error(check.reason), { code: "invariant-failed", details: check });
  }
  return { ok: true, text: output, applied, invariant: check };
}

export function invariant(before, after) {
  if (stripPunctuation(before) !== stripPunctuation(after)) {
    return { ok: false, reason: "去掉标点后文本不相等：有非标点字符被改动。" };
  }
  if ((before.match(/\n/g) ?? []).length !== (after.match(/\n/g) ?? []).length) {
    return { ok: false, reason: "换行数量变化。" };
  }
  return { ok: true, reason: "" };
}

export function undoEdits({ text, applied }) {
  let output = String(text ?? "");
  const descending = [...(applied ?? [])].sort((a, b) => (b.outputStartUtf16 ?? b.startUtf16) - (a.outputStartUtf16 ?? a.startUtf16));
  for (const edit of descending) {
    const start = edit.outputStartUtf16 ?? edit.startUtf16;
    const end = start + (edit.after ?? "").length;
    if (output.slice(start, end) !== (edit.after ?? "")) {
      throw Object.assign(new Error("撤销失败：输出文本已变化。"), { code: "undo-mismatch", details: { editId: edit.editId } });
    }
    output = output.slice(0, start) + (edit.expectedBefore ?? "") + output.slice(end);
  }
  return output;
}

export function applySelected({ text, issues, selectedIssueIds, protectedRanges }) {
  const chosen = (issues ?? []).filter((issue) => selectedIssueIds.includes(issue.issueId));
  const edits = chosen.flatMap((issue) => issue.edits ?? []);
  return applyEdits({ text, edits, protectedRanges });
}
