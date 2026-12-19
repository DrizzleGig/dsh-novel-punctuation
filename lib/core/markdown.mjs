/**
 * Markdown protection. Anything that looks like code, a link target,
 * a URL, an email, an HTML tag or frontmatter is never edited.
 * When syntax is ambiguous we protect more, not less.
 */

function pushRange(ranges, start, end, kind) {
  if (end > start) ranges.push({ start, end, kind });
}

export function protectedRanges(text) {
  const source = String(text ?? "");
  const ranges = [];

  if (/^---\r?\n/.test(source)) {
    const end = source.indexOf("\n---", 4);
    if (end > 0) pushRange(ranges, 0, end + 4, "frontmatter");
  }

  // Fenced code blocks: line based so an unclosed fence protects to EOF.
  let fence = null;
  let lineStart = 0;
  while (lineStart <= source.length) {
    const lineEnd = source.indexOf("\n", lineStart);
    const end = lineEnd < 0 ? source.length : lineEnd;
    const line = source.slice(lineStart, end);
    const match = /^\s*(```+|~~~+)/.exec(line);
    if (fence) {
      if (match && match[1][0] === fence.char && match[1].length >= fence.length && !line.slice(match[0].length).trim()) {
        pushRange(ranges, fence.start, end, "fence");
        fence = null;
      }
    } else if (match) {
      fence = { char: match[1][0], length: match[1].length, start: lineStart };
    }
    if (lineEnd < 0) break;
    lineStart = lineEnd + 1;
  }
  if (fence) pushRange(ranges, fence.start, source.length, "fence");

  // Inline code and links, but skip anything already inside a fence.
  const fenced = ranges.filter((range) => range.kind === "fence");
  const outsideFence = (start, end) => !fenced.some((range) => start < range.end && end > range.start);

  for (const match of source.matchAll(/`[^`\n]+`/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "inline-code");
    }
  }
  for (const match of source.matchAll(/\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "link");
    }
  }
  for (const match of source.matchAll(/<?https?:\/\/[^\s<>()\]]+>?/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "url");
    }
  }
  for (const match of source.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "email");
    }
  }
  for (const match of source.matchAll(/<\/?[A-Za-z][^>\n]*>/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "html");
    }
  }
  // Table separator rows contain only punctuation and dashes.
  for (const match of source.matchAll(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "table-rule");
    }
  }

  return mergeRanges(ranges);
}

export function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || b.end - a.end);
  const merged = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
      last.kind = last.kind === range.kind ? last.kind : `${last.kind}+${range.kind}`;
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

export function isProtected(ranges, start, end) {
  return ranges.some((range) => start < range.end && end > range.start);
}

export function protectedSlices(text, ranges) {
  return ranges.map((range) => String(text).slice(range.start, range.end));
}
