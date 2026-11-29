const QUOTE_LABELS = {
  curly: "弯引号“”",
  corner: "直角引号「」",
  "curly-single": "单弯引号‘’",
  "corner-double": "双直角引号『』",
  "ascii-double": "半角双引号",
  other: "其他引号",
};

const TAG_LABELS = {
  before: "前置（他说：“……”）",
  after: "后置（“……，”他说）",
  middle: "中间（“……，”他说，“……”）",
};

export function quoteLabel(style) {
  return QUOTE_LABELS[style] ?? style ?? "";
}

export function tagLabel(position) {
  return TAG_LABELS[position] ?? position ?? "";
}
