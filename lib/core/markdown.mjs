/**
 * Markdown protection. Anything that looks like code, a link target,
 * a URL, an email, an HTML tag or frontmatter is never edited.
 * When syntax is ambiguous we protect more, not less.
 */

function pushRange(ranges, start, end, kind) {
  if (end > start) ranges.push({ start, end, kind });
}

export function markdownBlocks(source) {
  // Lone carriage returns are line breaks too. Substitute in this view only.
  source = source.replace(/\r(?!\n)/g, "\n");
  const ranges = [];

  const header = /^---\r?\n[\s\S]*?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  if (header) pushRange(ranges, 0, header[0].length, "frontmatter");

  // Comments and fences must not open one another. Preserve UTF-16 offsets.
  let fence = null;
  let comment = -1;
  let lineStart = header?.[0].length ?? 0;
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
    } else if (comment < 0 && match) {
      fence = { char: match[1][0], length: match[1].length, start: lineStart };
    } else {
      const tokens = /\x60+|<!--/g;
      let cursor = 0;
      while (cursor < line.length) {
        if (comment < 0) {
          tokens.lastIndex = cursor;
          const token = tokens.exec(line);
          if (!token) break;
          cursor = tokens.lastIndex;
          if (token[0] !== "<!--") {
            const close = line.indexOf(token[0], cursor);
            if (close >= 0) {
              cursor = close + token[0].length;
              pushRange(ranges, lineStart + token.index, lineStart + cursor, "inline-code");
            }
            continue;
          }
          comment = lineStart + token.index;
        }
        const close = line.indexOf("-->", cursor);
        if (close < 0) break;
        cursor = close + 3;
        pushRange(ranges, comment, lineStart + cursor, "comment");
        comment = -1;
      }
    }
    if (lineEnd < 0) break;
    lineStart = lineEnd + 1;
  }
  if (fence) pushRange(ranges, fence.start, source.length, "fence");
  if (comment >= 0) pushRange(ranges, comment, source.length, "comment");
  return ranges;
}

export function protectedRanges(text) {
  const source = String(text ?? "");
  const ranges = markdownBlocks(source);

  // Do not let a link starting inside a protected block swallow later prose.
  const fenced = mergeRanges(ranges);
  const outsideFence = (start, end) => !isProtected(fenced, start, end);

  for (const match of source.matchAll(/\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index + 1, match.index + match[0].length, "link");
    }
  }
  for (const match of source.matchAll(/<https?:\/\/[^\s<>]+>|https?:\/\/[^\s<>()\]，。；：！？、…“”‘’《》【】（）]+/g)) {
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
  // The exclamation mark and colon are syntax even beside Chinese characters.
  for (const match of source.matchAll(/!(?=\[[^\]\r\n]*\](?:\(|\[))|(?<=\]):(?=\S)/g)) {
    pushRange(ranges, match.index, match.index + 1, "markdown-marker");
  }
  for (const match of source.matchAll(/(?:(?<![A-Za-z0-9])[A-Za-z]:[\\/]|\.{1,2}\/)[^\s<>“”"。！？、，；]+|\([^()\r\n]{1,60}\)\.[a-zA-Z][a-zA-Z0-9_-]{0,14}/g)) {
    if (outsideFence(match.index, match.index + match[0].length)) {
      pushRange(ranges, match.index, match.index + match[0].length, "path");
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
  // mergeRanges returns disjoint, sorted intervals.
  let lo = 0, hi = ranges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ranges[mid].end <= start) lo = mid + 1;
    else hi = mid;
  }
  return lo < ranges.length && ranges[lo].start < end;
}

export function protectedSlices(text, ranges) {
  return ranges.map((range) => String(text).slice(range.start, range.end));
}
