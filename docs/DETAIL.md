# dsh-novel-punctuation · DETAIL

## 它是什么

标点层的写作辅助：从作者导入的真实小说语料统计“标点指纹”，写前生成 brief，写后做体检，只对标点做可回退的修改。它不是标点规范大全，也不是 AI 检测器。

## 三层裁决

1. **作者指纹**（最高，已覆盖的特征）：从导入语料统计，含引号样式、省略号/破折号形态、分号/叠用/提示语分布。
2. **文体/地域惯例**（中，冷启动/未覆盖）：地域（大陆/台湾/香港）× 文体（出版/网文/轻小说）。地域决定引号体系；文体决定叠用、波浪号、段首/空行等容忍度。
3. **规范硬错误**（只否决硬错误）：成对失配、半角混入中文句、省略号三点、单破折号、重复句末标点。作者习惯不能静默压掉硬错误。

解析不确定时弃权：跨段引号、嵌套引号无法可靠配对、提示语归属不明、对话/叙述低置信，只标“未覆盖”，不做局部风格判定。

## 使用说明

- 语料页默认「新建作品」。将片段加入已有作品时，先选择「追加到《作品名》」。导入成功后选择框回到新建状态。用「查看来源」可核对和移除单个来源，已生成的指纹不会跟随更新。
- 体检页初始使用设置中的严格度，临时切换只影响当前面板。勾选「粘贴单章体检后自动预览硬错误修复」并保存后，有可自动处理的硬错误才生成预览。关闭时仍可手动点击「自动修硬错误」。路径和整本体检只生成报告。
- 建指纹时按有效章节计算样本数 `n`、中位数、MAD 和分位数，另记来源数 `sourceCount`。多来源密度的推荐值按各来源等权平均。分布按出现过该特征的来源等权平均，`count` 保留总出现次数。
- 已有指纹不会自动重算。要更新章节分布，用已有来源重建指纹即可。若原始来源受旧版解析错误影响，应从原书重新导入再建指纹。升级前的体检报告须重新生成才能应用。
- EPUB 的容器和 OPF 属性可以使用单引号或双引号。XHTML 章节允许简单的 `<!DOCTYPE html>`，不处理外部 DTD 或自定义实体。完整 HTML 页面只读 body，缺少 body 的完整页面跳过。

## 数据布局

```
.dsh-novel-punctuation/
  settings.json
  works/<workId>/meta.json
  works/<workId>/sources/<sourceId>.json  # 来源元数据 + 章节块特征 + 短证据
  profiles/<profileId>/profile.json       # 统计 + 证据（单文件原子写，≤80 字/条）
  profiles/<profileId>/versions/<rev>.json
  reports/<reportId>.json                 # 体检结果（Issue/Edit/摘要，不含全文）
  feedback.jsonl
```

- 全文只在导入/体检时存在内存；不落盘、不写临时解压文件。
- 证据单条 ≤80 个 code point；单指纹总量 ≤5,000，单作品 ≤8,000。
- 版本快照只存统计与规则，不复制 evidence。
- 报告绑定 `inputHash + parserVersion + rulesVersion + profileRevision`；apply 过期报告会被拒绝。
- 删除作品会删来源/证据/章节块；指纹与报告不自动删，需手动清理。

## 模块

| 模块 | 职责 |
|---|---|
| `lib/core/tokenize.mjs` | Unicode 标点识别、UTF-16 span、成对栈、`stripPunctuation` |
| `lib/core/markdown.mjs` | 代码块/行内代码/链接/URL/HTML/表格线的保护区 |
| `lib/core/text.mjs` | 段落/句子/章节、eligible code points、median/MAD/percentile |
| `lib/analysis/segments.mjs` | 对话/叙述/不确定区域、提示语位置与标点 |
| `lib/analysis/features.mjs` | 32 维特征 |
| `lib/analysis/profile.mjs` | 聚合、质量、证据、对比 |
| `lib/rules/*` | hard / register / author / pattern |
| `lib/fix/planner.mjs`、`apply.mjs` | 编辑筛选、冲突、应用、不变式、撤销 |
| `lib/import/*` | TXT/MD/DOCX/EPUB + 限额/zip 安全 |
| `lib/store.mjs` | 原子写、路径边界、损坏恢复、版本 |
| `lib/service.mjs` | 工具与面板共用业务层 |
| `lib/remote*.js`、`lib/typert-bind.js` | 右栏 RPC |
| `client.js` | 右栏五页 |

## 工具

| 工具 | 作用 |
|---|---|
| `punctuation_import` | 导入语料；只写本包目录 |
| `punctuation_profile` | list/get/build/compare/delete |
| `punctuation_brief` | 写前 brief（≤600 字） |
| `punctuation_check` | 体检；返回 issues/reportId，不写正文 |
| `punctuation_apply` | 应用报告中的建议；返回新文本，不写文件 |
| `punctuation_feedback` | accept/ignore/lock/unlock；只有 lock 改 overrides |

## 修补不变式

1. `stripPunctuation(before) === stripPunctuation(after)`。
2. 换行数量不变。
3. 非标点字符不变。
4. 不切代理对；不落在保护区。
5. 成对编辑（引号/括号）原子应用。
6. 报告 hash/版本绑定；过期拒绝。
7. 可逆：按 `applied` 逆序还原。

## 规则

- 硬错误：H04 半角混入、H05 半角括号、H06 省略号、H07 破折号、H08 重复句末标点、H09 省略号+句号、H10 行首标点、H11 标点前空格、H01/H03 括号/引号失配、H02 引号混用、H18 半角双引号。
- 文体：R01 引号体系、R02 叠用上限、R03 波浪号、R04 间隔号。
- 作者：A01 引号样式、A02 破折号密度、A03 对话分号、A04 叠用、A05 提示语分布（只报告）。
- 参考包（默认关，strict 模式）：P01 破折号悬置结论、P02 分号串、P03 结论冒号；标注研究参考，不是判定。

## 隐私与安全

- 无网络、无模型调用、无遥测。
- 日志/错误不带正文；只带 ID/长度/错误码。
- 导入限额：单文件 50MB、解压 200MB、压缩比 100:1、条目 2,000；拒绝 `../`、绝对路径、DTD/XXE。
- hash 是可关联元数据；导出/分享前提示。
- 关闭证据（`keepEvidence: false`）后，新语料、新指纹和新体检报告不保存原文证据。体检报告保留校验信息、规则、统计、位置与标点编辑。导出旧报告时也会按当前设置过滤证据。
- 「设置 → 数据 → 清除历史体检报告中的原文片段」须确认后执行。它会逐份移除该工作区体检报告内的证据及旧版 H18 复制的对话内容。已导出到其他位置的文件、语料及指纹不会改变。
- 同一 Host 进程内的写队列按真实目录及资源区分。不要让多个进程并发写同一个工作区。来源与作品元数据分别原子替换，普通写入错误会尝试回退，进程异常终止时不保证跨文件原子性。

## 测试

`npm test` 覆盖核心解析、语料导入、标点规则、编辑与撤销、存储、服务及 RPC 合约。`test/regression.test.mjs` 另覆盖报告脱敏、跨实例并发、写入失败回退、卷首和指纹版本恢复。`test/p2.test.mjs` 覆盖规则锁定与迁移、置信度、分布统计、EPUB、换行偏移及重复修复。

用 `node test/panel.smoke.mjs ../tmp/render-harness` 单独运行面板模拟。参数指向装有 React 19、react-dom 和 happy-dom 的目录。该模拟通过临时工作区真实调用业务服务，未启动 DSH。

## 已知限制

- 复杂 Markdown 不做完整 AST；保护区宁可多保护。
- 跨段对话不逐段判对错；只标不确定。
- 真实 EPUB/DOCX 兼容性未大规模验证；脚注/批注/竖排可能漏。
- 撤销函数可按编辑记录还原文本，当前右栏仍以独立预览和复制为主，未提供逐条撤销入口。
