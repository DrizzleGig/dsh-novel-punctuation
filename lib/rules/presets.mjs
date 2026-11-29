/**
 * Region and register presets. These are readable rules, not score bands.
 * Every rule cites a source in `source`; editor heuristics are labelled.
 */

export const REGION_PRESETS = {
  mainland: {
    id: "mainland",
    name: "大陆简体",
    quoteOpen: "“",
    quoteClose: "”",
    innerOpen: "‘",
    innerClose: "’",
    interpunct: "·",
    source: "GB/T 15834-2011；大陆出版物与网文默认",
  },
  taiwan: {
    id: "taiwan",
    name: "台湾繁体",
    quoteOpen: "「",
    quoteClose: "」",
    innerOpen: "『",
    innerClose: "』",
    interpunct: "·",
    source: "教育部《重訂標點符號手冊》修訂版",
  },
  hongkong: {
    id: "hongkong",
    name: "香港繁体",
    quoteOpen: "「",
    quoteClose: "」",
    innerOpen: "『",
    innerClose: "』",
    interpunct: "·",
    source: "香港繁体出版物常见用法",
  },
};

export const REGISTER_PRESETS = {
  publishing: {
    id: "publishing",
    name: "出版/严肃",
    stackingMax: 1,
    paragraphIndent: "two-fullwidth",
    blankLine: 0,
    allowWave: false,
    source: "GB/T 15834-2011；出版编辑惯例",
  },
  webnovel: {
    id: "webnovel",
    name: "网文/类型",
    stackingMax: 2,
    paragraphIndent: "none",
    blankLine: 1,
    allowWave: true,
    source: "网文平台排版惯例（纯纯写作/平台指南）",
  },
  lightnovel: {
    id: "lightnovel",
    name: "轻小说",
    stackingMax: 2,
    paragraphIndent: "none",
    blankLine: 1,
    allowWave: true,
    source: "轻小说/网文常见排版；『』作内心话",
  },
};

export function getPresets(settings = {}) {
  const region = REGION_PRESETS[settings.region] ?? REGION_PRESETS.mainland;
  const register = REGISTER_PRESETS[settings.register] ?? REGISTER_PRESETS.webnovel;
  return { region, register };
}

export function isExpectedQuote(region, open, close) {
  return open === region.quoteOpen && close === region.quoteClose;
}

export function isExpectedInnerQuote(region, open, close) {
  return open === region.innerOpen && close === region.innerClose;
}
