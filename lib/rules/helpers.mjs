/**
 * Rule helpers: issue/edit construction and small predicates.
 * No IO; rules receive a context built by `buildRuleContext`.
 */
import { CODE_POINT_LIMIT, RULE_VERSION } from "./limits.mjs";
export { isProtected as inProtected } from "../core/markdown.mjs";

export function makeIssue(context, spec) {
  const {
    ruleId,
    layer,
    severity = "warning",
    confidence = "medium",
    start,
    end,
    actual = "",
    suggestion = "",
    explanation = "",
    sourceRef = "",
    fixability = "none",
    edits = [],
    evidence,
    ruleVersion = RULE_VERSION,
  } = spec;
  const issueId = `${ruleId}:${start}:${end}`;
  const finalizedEdits = edits.map((edit) => ({ ...edit, issueId, editId: `${issueId}:${edit.editId}` }));
  return {
    issueId,
    ruleId,
    layer,
    severity,
    confidence,
    startUtf16: start,
    endUtf16: end,
    actual,
    suggestion,
    explanation,
    sourceRef,
    evidence: evidence ?? (context.deferEvidence || context.settings?.keepEvidence === false
      ? null : { quote: snippetAround(context.text, start, end) }),
    fixability,
    editIds: finalizedEdits.map((edit) => edit.editId),
    edits: finalizedEdits,
    ruleVersion,
  };
}

export function makeEdit({ editId, operation = "replace", start, end, expectedBefore, after }) {
  return { editId, operation, startUtf16: start, endUtf16: end, expectedBefore, after };
}

export function charBefore(text, index) {
  if (index <= 0) return "";
  const last = text.charCodeAt(index - 1);
  const from = last >= 0xdc00 && last <= 0xdfff ? index - 2 : index - 1;
  return text.slice(Math.max(0, from), index);
}

export function charAfter(text, index) {
  const point = text.codePointAt(index);
  return point == null ? "" : String.fromCodePoint(point);
}

export function isAsciiPunctInCjkContext(text, index) {
  const before = charBefore(text, index);
  const after = charAfter(text, index + 1);
  const cjkNear = isCjkLike(before) || isCjkLike(after);
  if (!cjkNear) return false;
  // Decimal numbers, version strings and ASCII words are not Chinese punctuation.
  if (/[0-9]/.test(before) && /[0-9]/.test(after)) return false;
  if (/[A-Za-z]/.test(before) && /[A-Za-z]/.test(after)) return false;
  return true;
}

export function isCjkLike(ch) {
  if (!ch) return false;
  const code = ch.codePointAt(0);
  return (
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0x20000 && code <= 0x2fa1f)
  );
}

export function snippetAround(text, start, end, limit = CODE_POINT_LIMIT) {
  const from = Math.max(0, start - 18);
  const to = Math.min(text.length, end + 18);
  let value = text.slice(from, to);
  if (Array.from(value).length > limit) value = Array.from(value).slice(0, limit).join("");
  return value;
}

export function quoteSpanText(text, span) {
  return text.slice(span.start, span.end);
}
