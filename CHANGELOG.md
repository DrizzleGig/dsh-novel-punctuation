# CHANGELOG

## 0.2.0（开发中，未发布）

### 新增

- 指纹导出/导入：只含统计与规则，不含 evidence；导入时生成新 id、清空证据、校验 feature key。
- 整本体检：按章节切分逐个体检，返回每章 reportId 与摘要；面板显示每章错误/警告数。
- 指纹对比：两个指纹的连续/类别特征差异；面板显示前 12 行。

### 工具

- `punctuation_profile` 新增 `action=export/import`。
- `punctuation_check` 新增 `batch=true`。

## 0.1.0（开发完成，待发布）

### 新增

- 标点指纹：32 维统计，分全局/对话/叙述；median/MAD/p10/p90；质量四级（insufficient/provisional/usable/strong）；≤80 字证据与总预算。
- 语料导入：TXT/MD/DOCX/EPUB/粘贴；UTF-8/UTF-16/GB18030 识别；EPUB 按 spine、DOCX 按 `w:t` 提取；zip 路径穿越/压缩炸弹/DTD 防护；不写临时解压文件、不存全文。
- 判定：硬错误（半角混入、省略号/破折号形态、重复句末标点、行首标点、引号混用等）、文体/地域预设（大陆/台湾/香港 × 出版/网文/轻小说）、作者偏离、可选“模型偏好参考包”。
- 只动标点的修补：编辑原语、成对编辑组、保护区、UTF-16 代理对边界、`stripPunctuation` 不变式、逐条/整篇撤销、报告哈希/版本绑定。
- 右栏五页：语料、指纹、体检、学习、设置。
- 六个 Host 工具：`punctuation_import / profile / brief / check / apply / feedback`。
- Typert remote 与面板 RPC 合约一致性测试。

### 测试

- `npm test`：41 个用例通过（core / analysis / rules / fix / import / store / service / contract）。
- 覆盖：嵌套引号、跨段对话弃权、提示语误判、emoji/代理对、Markdown 保护区、zip 安全、损坏 JSON、apply/undo 不变式、RPC 合约。

### 已知问题 / 待验证

- 真实 DSH 宿主逐页冒烟、真实书导入、真实作者交互尚未做；当前为本地单测与合成夹具。
- README 正文待网页端 ChatGPT 按工作区规则定稿；当前为事实版。
- 真实 EPUB/DOCX 兼容性只测了合成样本；复杂脚注/批注/竖排可能未覆盖。
- 0.2.0 的多指纹对比、批量体检、自定义规则、导出导入尚未实现。

## 0.0.0

- npm 建包占位（市场要求建包满 24 小时）。
