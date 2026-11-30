# CHANGELOG

## 0.2.2（2026-11-30）

- README 增加「和其他小说工具的区别」段与选型页链接；首屏未改。
- locale 元数据补齐/清理；无运行时代码变更。

## 0.2.1（2026-11-29）

### 文档

- README 增加 npm / license / GitHub stars 徽章。
- 增加「共同作者」（MiyueWinter）、「喜欢它？」与「许可证」段落。
- `package.json` 增加 `contributors`：MiyueWinter <mingyue_11129@qq.com>。
- 仅文档与包元数据变更，无行为变更。

## 0.2.0（2026-11-29 发布）

> 首个对外版本。0.1.0 是内部里程碑，未单独发布。

### 新增

- 标点指纹：30+ 维统计，分全局/对话/叙述；median/MAD/p10/p90；质量四级（insufficient/provisional/usable/strong）；≤80 字证据与总预算。
- 语料导入：TXT/MD/DOCX/EPUB/粘贴；UTF-8/UTF-16/GB18030 识别；EPUB 按 spine、DOCX 按 `w:t` 提取；zip 路径穿越/压缩炸弹/DTD 防护；不写临时解压文件、不存全文。
- 判定：硬错误（半角混入、省略号/破折号形态、重复句末标点、行首标点、引号混用等）、文体/地域预设（大陆/台湾/香港 × 出版/网文/轻小说）、作者偏离、可选“模型偏好参考包”。
- 只动标点的修补：编辑原语、成对编辑组、保护区、UTF-16 代理对边界、`stripPunctuation` 不变式、逐条/整篇撤销、报告哈希/版本绑定。
- 右栏五页：语料、指纹、体检、学习、设置。
- 六个 Host 工具：`punctuation_import / profile / brief / check / apply / feedback`。
- **0.2 新增**：指纹对比；整本按章批量体检；指纹导出/导入（只含统计与规则，不含 evidence）；自定义规则开关（文体/作者/参考规则可关，硬错误不可关）。
- `punctuation_profile` 新增 `action=export/import`；`punctuation_check` 新增 `batch=true`。
- Typert remote 与面板 RPC 合约一致性测试。

### 修复（Codex 审查，2026-11-29）

- **P0**：`deleteProfile/deleteWork/deleteSource` 缺 ID 时不再把 `safeName("")` 当路径递归删除；store 增加 `requireId()`，service 明确报 `invalid-id`。
- **P1**：H06 长省略号串/H07 长破折号串整串一次编辑；H08/H09 重叠编辑过滤 + H09 吞掉后续句点；自动修只作用于 hard 层；R04 改手动。
- **P1**：`FeatureStat` 保存 `kind`；来源聚合按 kind 分支，分布先归一化再平均；`mutateProfile` 锁内读改写，lock/unlock 不再丢更新；apply 拒绝已删除/已更新指纹的旧报告；路径统一走 `resolveInsideWorkspace`。
- **P2**：`stripPunctuation` 不再把全角数学/货币符号算标点；未闭合 ASCII 引号标不确定；findPairs 深度改栈式；R01 低质量指纹不压制地域提示；删除作品清空 selectedWork；brief 保留注意行；同 work 导入/删除串行；损坏 JSON 隔离；H05 嵌套半角括号用配对栈全转；profile + evidence 改为单文件原子写（旧 evidence.jsonl 只读迁移）；`run` 不再清掉操作成功提示。**P2 已清零。**
- 审查记录：`docs/punctuation-0.1.0-Codex审查-2026-11-29.md`（工作区 docs）。

### 测试

- `npm test`：51 个用例通过（core / analysis / rules / fix / import / store / service / contract）。
- 覆盖：嵌套引号、跨段对话弃权、提示语误判、emoji/代理对、Markdown 保护区、zip 安全、损坏 JSON、并发 lock、删除指纹后旧报告、路径越界、apply/undo 不变式、RPC 合约。
- happy-dom 客户端 harness：五页签与指纹/体检/设置页关键文案 PASS（真实 Remote `{ok:true,value}` 包装）。

### 已知问题 / 待验证

- 真实 DSH 窗口逐页点击、真实书导入、真实作者交互尚未完成；当前为本地单测 + 合成夹具 + happy-dom harness。
- README 正文待网页端 ChatGPT 按工作区规则定稿；当前为事实版。
- 真实 EPUB/DOCX 兼容性只测了合成样本；复杂脚注/批注/竖排可能未覆盖。
- 0.2.0 已于 2026-11-29 发布到 npm；市场 PR #19839 待合并。

## 0.1.0（内部里程碑，未单独发布）

- 完成插件壳、纯分析内核、规则层、只动标点修补、导入、存储、六个工具、右栏五页、测试与打包。
- 细节见 0.2.0 的新增与修复。

## 0.0.0

- npm 建包占位（市场要求建包满 24 小时）。
