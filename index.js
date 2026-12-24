/**
 * dsh-novel-punctuation — Host half.
 *
 * Registers six model-facing tools. All persistence lives under
 * `<workspace>/.dsh-novel-punctuation/`; this plugin never writes another
 * novel plugin's directory and never writes prose files.
 */
import path from "node:path";
import { access } from "node:fs/promises";
import { PunctuationStore } from "./lib/store.mjs";
import { PunctuationService } from "./lib/service.mjs";
import { resolveInsideWorkspace } from "./lib/import/index.mjs";
import { TOOL_INJECT } from "./lib/inject.mjs";

export const name = "novel-punctuation";
export const inject = TOOL_INJECT;

const output = {
  schema: { type: "object", additionalProperties: true },
  render: (_args, value) => [
    { type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) },
  ],
};

const dirParam = {
  type: "string",
  description: "工作区根目录（绝对路径）。插件只在这个目录下的 .dsh-novel-punctuation/ 读写。",
};

const profileModeParam = {
  type: "string", enum: ["default", "preset", "specified"],
  description: "default 使用当前默认指纹，preset 仅用地域与文体预设，specified 使用 profileId。省略时根据是否传入 profileId 选择。",
};

let hostCtx = null;

function fail(code, message, details) {
  const error = new Error(message);
  error.code = code;
  error.details = details;
  throw error;
}

async function requireDir(args, exec) {
  const raw = args?.dir ?? exec?.cwd;
  if (typeof raw !== "string" || !raw.trim()) fail("bad-dir", "dir 不能为空（传工作区绝对路径）");
  const dir = path.resolve(raw);
  try {
    await access(dir);
  } catch {
    fail("dir-not-found", `dir 不存在：${dir}`);
  }
  return dir;
}

async function serviceFor(dir, exec) {
  const store = new PunctuationStore(dir);
  await store.init();
  return new PunctuationService({
    store,
    ctx: hostCtx,
    agent: exec?.agent ?? null,
    sessionId: exec?.agent?.session?.id ?? exec?.sessionId ?? "",
  });
}

function guarded(fn) {
  return async (args, exec) => {
    try {
      return await fn(args ?? {}, exec);
    } catch (error) {
      return {
        ok: false,
        error: error?.code ?? "punctuation-failed",
        message: error instanceof Error ? error.message : String(error),
        ...(error?.details ? { details: error.details } : {}),
      };
    }
  };
}

const tools = [
  {
    name: "punctuation_import",
    description: "导入一本小说语料（TXT/MD/DOCX/EPUB 或粘贴文本），只保存统计与 ≤80 字证据，不保存整本原文。",
    parameters: {
      type: "object",
      properties: {
        dir: dirParam,
        path: { type: "string", description: "工作区内的 TXT/MD/DOCX/EPUB 路径；与 text 二选一。" },
        text: { type: "string", description: "直接粘贴的正文；与 path 二选一，适合短篇/片段。" },
        title: { type: "string" },
        format: { type: "string", enum: ["txt", "md", "docx", "epub", "paste"] },
        workId: { type: "string", description: "把来源追加到已有作品；不传则新建作品。" },
      },
      required: ["dir"],
      additionalProperties: false,
    },
    output,
    execute: guarded(async (args, exec) => {
      const dir = await requireDir(args, exec);
      const service = await serviceFor(dir, exec);
      return service.importSource({
        path: args.path ? resolveInsideWorkspace(dir, args.path) : undefined,
        text: args.text,
        title: args.title,
        format: args.format,
        workId: args.workId,
      });
    }),
  },
  {
    name: "punctuation_profile",
    description: "标点指纹管理。samples 列出已授权学习的标点样本和简报。compareDraft 对比定稿与续写的标点频率，不改正文。",
    parameters: {
      type: "object",
      properties: {
        dir: dirParam,
        action: { type: "string", enum: ["list", "get", "build", "compare", "delete", "export", "import", "samples", "compareDraft"], default: "list" },
        id: { type: "string", description: "compareDraft 的样本 ID，省略时须提供 reference。" },
        revision: { type: "integer", description: "所选样本版本。" },
        reference: { type: "string", description: "用于本次对照的人工定稿。" },
        text: { type: "string", description: "待对照的续写稿。角色对白和心理描写须由作者标明范围。" },
        kind: { type: "string", enum: ["book", "dialogue", "narration", "thought", "role"] },
        profileId: { type: "string" },
        sourceIds: { type: "array", items: { type: "string" } },
        name: { type: "string" },
        payload: { description: "export/import 的 JSON 文本或对象。", type: ["string", "object"] },
        a: { type: "string", description: "compare 的左指纹" },
        b: { type: "string", description: "compare 的右指纹" },
      },
      required: ["dir"],
      additionalProperties: false,
    },
    output,
    execute: guarded(async (args, exec) => {
      const dir = await requireDir(args, exec);
      const service = await serviceFor(dir, exec);
      if (args.action === "samples") return service.listSamples();
      if (args.action === "compareDraft") return service.compareDraft(args);
      if (args.action === "build") {
        return service.buildProfile({ sourceIds: args.sourceIds, name: args.name });
      }
      if (args.action === "get") {
        const profile = await service.getProfile(args.profileId);
        return profile ? { profile } : { profile: null };
      }
      if (args.action === "compare") {
        return service.compareProfiles(String(args.a ?? ""), String(args.b ?? ""));
      }
      if (args.action === "export") {
        return service.exportProfile(String(args.profileId ?? ""));
      }
      if (args.action === "import") {
        return service.importProfile(args.payload);
      }
      if (args.action === "delete") {
        return service.deleteProfile(String(args.profileId ?? ""));
      }
      return { profiles: await service.listProfiles() };
    }),
  },
  {
    name: "punctuation_brief",
    description: "写前标点简报（≤600 字）：从目标指纹或地域/文体预设生成可执行的标点规则；不返回语料原文。",
    parameters: {
      type: "object",
      properties: {
        dir: dirParam,
        profileId: { type: "string" },
        profileMode: profileModeParam,
        maxChars: { type: "number" },
      },
      required: ["dir"],
      additionalProperties: false,
    },
    output,
    execute: guarded(async (args, exec) => {
      const dir = await requireDir(args, exec);
      const service = await serviceFor(dir, exec);
      return service.brief(args);
    }),
  },
  {
    name: "punctuation_check",
    description: "标点体检：返回硬错误/文体偏离/作者偏离/参考包问题，每条带 span、证据与可修性；batch=true 按章节批量摘要；不写正文。",
    parameters: {
      type: "object",
      properties: {
        dir: dirParam,
        text: { type: "string" },
        path: { type: "string", description: "与 text 二选一。TXT 位置基于解码正文，MD、DOCX 和 EPUB 基于提取文本，详见返回的 coordinates。" },
        profileId: { type: "string" },
        profileMode: profileModeParam,
        mode: { type: "string", enum: ["conservative", "balanced", "strict"] },
        kinds: { type: "array", items: { type: "string", enum: ["hard", "register", "author", "pattern"] } },
        batch: { type: "boolean", description: "true=按章节批量体检，返回每章摘要。" },
        limit: { type: "number" },
      },
      required: ["dir"],
      additionalProperties: false,
    },
    output,
    execute: guarded(async (args, exec) => {
      const dir = await requireDir(args, exec);
      const service = await serviceFor(dir, exec);
      return args.batch === true ? service.checkBatch(args) : service.check(args);
    }),
  },
  {
    name: "punctuation_apply",
    description: "应用体检里选中的标点建议：只改标点、不改字词，返回新文本与编辑日志；不写书稿文件。",
    parameters: {
      type: "object",
      properties: {
        dir: dirParam,
        text: { type: "string" },
        reportId: { type: "string" },
        issueIds: { type: "array", items: { type: "string" } },
        auto: { type: "boolean", description: "true=应用报告里全部可自动修的硬错误。" },
      },
      required: ["dir", "text", "reportId"],
      additionalProperties: false,
    },
    output,
    execute: guarded(async (args, exec) => {
      const dir = await requireDir(args, exec);
      const service = await serviceFor(dir, exec);
      return service.apply({
        text: args.text,
        reportId: String(args.reportId),
        issueIds: args.issueIds,
        auto: args.auto === true,
      });
    }),
  },
  {
    name: "punctuation_feedback",
    description: "记录采纳/忽略/锁定/解锁。只有显式 lock 会改指纹覆盖；不根据采纳自动训练权重。",
    parameters: {
      type: "object",
      properties: {
        dir: dirParam,
        action: { type: "string", enum: ["accept", "ignore", "lock", "unlock"] },
        issueId: { type: "string" },
        ruleId: { type: "string" },
        profileId: { type: "string" },
      },
      required: ["dir", "action"],
      additionalProperties: false,
    },
    output,
    execute: guarded(async (args, exec) => {
      const dir = await requireDir(args, exec);
      const service = await serviceFor(dir, exec);
      return service.feedback({
        action: args.action,
        issueId: args.issueId,
        ruleId: args.ruleId,
        profileId: args.profileId,
      });
    }),
  },
];

export function apply(ctx) {
  hostCtx = ctx;
  for (const definition of tools) {
    if (typeof ctx.tools?.register !== "function") continue;
    ctx.effect(() => ctx.tools.register(definition));
  }
}

export { tools };
