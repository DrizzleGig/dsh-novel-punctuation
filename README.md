# dsh-novel-punctuation

[![npm](https://img.shields.io/npm/v/dsh-novel-punctuation.svg)](https://www.npmjs.com/package/dsh-novel-punctuation)
[![license](https://img.shields.io/npm/l/dsh-novel-punctuation.svg)](https://github.com/DrizzleGig/dsh-novel-punctuation/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/DrizzleGig/dsh-novel-punctuation.svg?style=social)](https://github.com/DrizzleGig/dsh-novel-punctuation/stargazers)

让标点也有自己的写作习惯。

从你导入的真实小说中学习标点指纹：写前了解自己的标点习惯，写后检查和调整标点。只改标点，不改字词，让不同作品逐渐形成符合自己习惯的标点风格。

> **0.3.0** 新增逐章复核、定稿与 AI 续写对照、角色和场景样本、逐条撤销。详见[使用说明](docs/DETAIL.md)和[更新记录](CHANGELOG.md)。

## 它解决什么

同样一句话，不同作者可能有完全不同的标点习惯：有人喜欢用分号组织长句，有人习惯用破折号制造停顿，有人对对话提示语、引号和省略号有自己的偏好。

「标点」不要求你遵循一套统一的写法，而是从真实作品中学习你的习惯，在保留个人风格的同时，发现不一致和真正的规范错误。

它不是标点规范大全，也不是 AI 检测器。

## 功能

- **学习标点指纹**：导入 TXT、MD、DOCX、EPUB 或直接粘贴文本，从真实语料中统计标点使用习惯。
- **写前简报**：生成标点 brief，让 AI 写作前了解你的标点偏好。
- **写后体检**：检查标点使用情况，支持整本小说按章节批量体检。
- **指纹对比**：对比不同语料的标点习惯，查看风格差异。
- **指纹迁移**：导出、导入指纹，方便在不同写作项目间复用。
- **自定义规则**：R/A/P 规则可独立开关，保留作者对标点风格的选择权。

## 三层判断

1. **作者指纹**：优先参考导入语料中真实存在的标点习惯。
2. **文体与地域惯例**：参考大陆、台湾、香港地区，以及出版、网文、轻小说等不同写作习惯。
3. **规范硬错误**：始终保留，不受作者偏好和规则开关影响。

## 只改标点，不改文字

支持省略号、引号、括号和破折号等形态调整。分号使用习惯、破折号密度及对话提示语分布可在体检中查看，具体修改由作者决定。

去掉修改前后的可编辑标点，剩余文本必须严格相等。右栏提供独立预览，原文保持不变。0.3.0 可展开「前后对照与撤销」，逐条恢复或撤销建议。成对引号会一起处理。

## 右栏工作流

- **语料**：导入、管理小说语料。
- **指纹**：查看作者标点画像及指纹对比。
- **体检**：检查单章或整本小说。0.3.0 可直接复核某章，返回时保留列表页码、筛选和勾选。升级后要先重新做一次整本体检，才能逐章复核旧稿。
- **对照（0.3.0）**：比较人工定稿和 AI 续写的标点习惯。可按角色对白、对白、叙述或心理描写独立保存样本，生成可复制的简报。角色和心理描写由作者指定范围。
- **学习**：查看和反馈标点习惯。
- **设置**：管理规则与个人偏好。

## DSH 工具

提供六个 Host 工具：

`punctuation_import` / `punctuation_profile` / `punctuation_brief` / `punctuation_check` / `punctuation_apply` / `punctuation_feedback`

## 安装

```bash
npm i dsh-novel-punctuation
```

这条命令安装 npm 正式版。也可以用 DSH 的插件管理器安装本包。进入已有会话，点击会话顶部的「标点」打开右侧面板。

- GitHub：https://github.com/DrizzleGig/dsh-novel-punctuation
- npm：https://www.npmjs.com/package/dsh-novel-punctuation

## 边界与隐私

- 不改写正文，不调整字词、语序和句子结构。
- 不替作者决定应该使用哪一种标点风格。
- 不提供统一的标点规范强制替换。
- 不进行 AI 味检测或写作质量评分。
- 全程本地运行，不联网、不调用模型。
- 本地保存章节索引、统计数据、文本 hash、标点编辑和可选的短证据（每条最多 80 字）。如需清除旧版报告中保存的对话原文，请在「设置 → 数据」中确认清理。
- 硬性规范错误始终保留，不能通过关闭个人规则将其静音。
- 指纹导出文件包含统计、规则和指纹元数据，不包含原文证据。

## 已知限制

- 0.3.0 已在 Windows 隔离 DSH 桌面窗口用合成稿测试。真实长篇、复杂 EPUB/DOCX 和其他平台仍需验证。
- 关闭标签会清空临时正文和预览。临时离开时可收起右侧边栏。修改结果需要复制，插件不会回写书稿。
- 当前版本优先覆盖中文小说；复杂脚注、批注、竖排文本可能未完整覆盖。

## 和其他小说工具的区别

- punctuation 只改标点、不改字词；voice 管文风/句子层面的 AI 味；kit/free 负责正文与资料。
- 通常先 voice 统一文风，再用 punctuation 做成稿标点；punctuation 不写正文、不改剧情。
- **选型页**：<https://drizzlegig.github.io/dsh-novel-kit/>

## 共同作者

0.2.0 起共同作者：[@MiyueWinter](https://github.com/MiyueWinter) —— 文案、测试与反馈。

## 喜欢它？

如果「标点」帮你发现了稿子的标点问题，欢迎在 [GitHub](https://github.com/DrizzleGig/dsh-novel-punctuation) 点亮 ⭐，也欢迎 [Issue](https://github.com/DrizzleGig/dsh-novel-punctuation/issues) 或 [PR](https://github.com/DrizzleGig/dsh-novel-punctuation/pulls)。

## 许可证

MIT License，见 [LICENSE](LICENSE)。
