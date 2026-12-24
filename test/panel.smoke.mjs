// Optional integration smoke test. Pass a directory with React 19, react-dom
// and happy-dom installed. No DSH session or user workspace is accessed.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PunctuationService } from "../lib/service.mjs";
import { PunctuationStore } from "../lib/store.mjs";

const resolve = createRequire(path.resolve(process.argv[2] ?? ".", "package.json")).resolve;
const { Window } = await import(pathToFileURL(resolve("happy-dom")));
const win = new Window({ url: "http://localhost/" });
Object.assign(globalThis, {
  window: win, document: win.document, HTMLElement: win.HTMLElement,
  Node: win.Node, Event: win.Event, IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", { value: win.navigator, configurable: true });
const { default: React, act } = await import(pathToFileURL(resolve("react")));
const { createRoot } = await import(pathToFileURL(resolve("react-dom/client")));
let plugin;
win.__ModuleLoader__ = { load(def) { plugin = def.factory(() => React); } };
await import("../client.js");

const dir = await mkdtemp(path.join(os.tmpdir(), "punct-panel-"));
const container = document.createElement("div");
document.body.appendChild(container);
const root = createRoot(container);
try {
  const store = new PunctuationStore(dir);
  await store.init();
  const service = new PunctuationService({ store });
  await service.importSource({ text: "“测试！”" });
  const { profile: { profileId } } = await service.buildProfile();
  await service.saveSettings({ strictness: "strict", autoApplySafeHardRules: false });
  const pending = new Set();
  const checkedModes = [];
  let delayed;
  const remote = {};
  for (const name of ["getState", "getProfile", "listProfileVersions", "check", "checkBatch", "apply",
    "feedback", "restoreProfile", "clearReportEvidence", "saveSettings", "importSource", "listSources", "deleteSource",
    "previewChapterTitles", "clearChapterTitles", "brief"]) {
    remote[name] = (_sessionId, opts = {}) => {
      const invoke = async () => {
        if (name === "check" || name === "checkBatch") checkedModes.push(opts.mode);
        if (delayed?.method === name) await delayed.promise;
        if (name === "saveSettings") return { settings: await service.saveSettings(opts) };
        if (name === "listSources") return { sources: await service.listSources(opts.workId) };
        if (name === "deleteSource") return service.deleteSource(opts.workId, opts.sourceId);
        if (name === "getProfile") return { profile: await service.getProfile(opts.profileId) };
        if (name === "listProfileVersions") return { versions: await service.listProfileVersions(opts.profileId) };
        if (name === "restoreProfile") return service.restoreProfile(opts.profileId, opts.revision);
        return service[name](opts);
      };
      const result = invoke().then(
        (value) => ({ ok: true, value }),
        (error) => ({ ok: false, error: { code: error.code, message: error.message } }),
      );
      pending.add(result);
      return result;
    };
  }
  let Panel;
  const ctx = {
    remote: { async $mount() {} },
    get: (name) => name === "remote.punctuationPanel" ? remote : { register() {} },
    effect: (fn) => fn(),
    inject: (_, fn) => fn(ctx),
    slots: {
      inject: (_, fn) => fn(),
      register(props, component) { if (props.name === "sidebar.right.pane.tab") Panel = component; },
    },
  };
  await plugin.apply(ctx);
  async function step(action) {
    await act(async () => { action(); });
    while (pending.size) {
      const calls = [...pending];
      pending.clear();
      await act(async () => { await Promise.all(calls); });
    }
  }
  const press = (label) => {
    const button = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
    assert.ok(button && !button.disabled, label + " unavailable: " + container.textContent);
    button.click();
  };
  const click = (label) => step(() => press(label));
  const change = (selector, value) => {
    const area = container.querySelector(selector);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(area), "value").set.call(area, value);
    area.dispatchEvent(new win.Event(area.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  };
  const paste = (value) => step(() => change("textarea", value));
  const preview = () => container.querySelector("textarea[readonly]")?.value;
  await step(() => root.render(React.createElement(Panel, { sessionId: "test", remote })));
  assert.ok(container.querySelector('textarea[aria-label="待检正文"]'));
  await click("语料");
  const target = 'select[aria-label="导入目标"]';
  const enterSource = async (name) => {
    await paste(name + "的独立文本。");
    await step(() => change('input[placeholder="标题（可选）"]', name));
  };
  for (const name of ["第一本", "第二本"]) {
    assert.equal(container.querySelector(target).value, "");
    await enterSource(name);
    await click("导入");
  }
  const works = await store.listWorks();
  assert.equal(works.length, 3);
  assert.ok(works.every((work) => work.sourceIds.length === 1));
  const first = works.find((work) => work.title === "第一本");
  await step(() => change(target, first.workId));
  await enterSource("附录");
  await click("追加来源");
  assert.equal(container.querySelector(target).value, "");
  assert.equal((await store.getWork(first.workId)).sourceIds.length, 2);
  const sourceButton = (label, title) => [...container.querySelectorAll("button")]
    .find((el) => el.textContent === label && el.parentNode.parentNode.textContent.includes(title));
  await step(() => sourceButton("查看来源", "第一本").click());
  const remove = () => [...container.querySelectorAll("button")]
    .find((el) => el.textContent === "移除来源" && el.parentNode.textContent.includes("附录")).click();
  win.confirm = () => false;
  await step(remove);
  assert.equal((await store.getWork(first.workId)).sourceIds.length, 2);
  win.confirm = () => true;
  await step(remove);
  assert.deepEqual((await store.getWork(first.workId)).sourceIds, first.sourceIds);
  console.log("PASS panel: separate works, explicit append, source list and confirmed removal");
  await click("体检");
  assert.equal(container.querySelector("select").value, "strict");
  await paste("　　你好,世界。\n");
  await click("开始体检");
  assert.equal(checkedModes.at(-1), "strict");
  assert.equal(preview(), undefined);
  assert.ok(!container.textContent.includes("锁定此类"));
  await click("自动修硬错误");
  assert.equal(container.querySelector("textarea[readonly]")?.value, "　　你好，世界。\n");
  await paste("\n第一章 春\n来。\n第二章 秋\n去。");
  assert.equal(preview(), undefined);
  assert.ok(!container.textContent.includes("复制结果"));
  await click("整本体检");
  assert.match(container.textContent, /整本体检完成：2 章/);
  assert.equal(preview(), undefined);
  await click("设置");
  await step(() => {
    const toggle = [...container.querySelectorAll("label")].find((item) => item.textContent.includes("自动预览"));
    toggle.querySelector("input").click();
  });
  await step(() => change('select[aria-label="默认严格度"]', "balanced"));
  await click("保存设置");
  assert.equal((await store.getSettings()).autoApplySafeHardRules, true);
  await click("体检");
  await paste("自动,预览。");
  await click("开始体检");
  assert.equal(checkedModes.at(-1), "balanced");
  assert.equal(preview(), "自动，预览。");
  await click("工作区文件");
  await step(() => change("input[placeholder*=工作区]", "章节.txt"));
  assert.equal(preview(), undefined);
  await click("粘贴正文");
  assert.equal(container.querySelector("textarea").value, "自动,预览。");
  for (const method of ["check", "apply", "checkBatch"]) {
    await paste("旧稿,内容。");
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    delayed = { method, promise };
    await act(async () => { press(method === "checkBatch" ? "整本体检" : "开始体检"); });
    if (method === "apply") {
      const [check] = pending;
      await act(async () => { await check; });
    }
    await act(async () => { change("textarea", "新稿,内容。"); });
    await step(resolve);
    delayed = null;
    assert.equal(preview(), undefined);
    assert.doesNotMatch(container.textContent, /复制结果|导出报告|整本体检完成/);
  }
  console.log("PASS panel: saved mode, opt-in preview, stale check/apply/batch responses ignored");
  await paste("太好了！！！");
  await click("开始体检");
  await click("锁定此类（不再提示）");
  await click("学习");
  assert.match(container.textContent, /revision 1/);
  await click("回滚");
  assert.deepEqual((await store.getProfile(profileId)).overrides.lockedRuleIds, []);
  await click("设置");
  const cleanup = "清除历史体检报告中的原文片段";
  const hasEvidence = async () => (await store.listReports()).some((r) => r.issues.some((i) => i.evidence));
  win.confirm = () => false;
  await click(cleanup);
  assert.ok(await hasEvidence());
  win.confirm = () => true;
  await click(cleanup);
  assert.equal(await hasEvidence(), false);
  console.log("PASS panel: whitespace, batch, lock, restore, cancel and confirm evidence cleanup");

  const labelInput = (label) => [...container.querySelectorAll("label")]
    .find((el) => el.textContent.includes(label)).querySelector("input");
  await service.saveSettings({ keepEvidence: false });
  await click("刷新");
  assert.equal(labelInput("保存不超过").checked, false);
  await step(() => change('select[aria-label="默认严格度"]', "strict"));
  await click("保存设置");
  assert.equal((await service.getSettings()).keepEvidence, false);
  await step(() => change('select[aria-label="默认严格度"]', "balanced"));
  await service.saveSettings({ strictness: "conservative" });
  await click("保存设置");
  assert.match(container.textContent, /已在别处修改/);
  await click("刷新");
  await click("还原");
  assert.equal(container.querySelector('select[aria-label="默认严格度"]').value, "conservative");
  await service.saveSettings({ strictness: "balanced" });
  await service.feedback({ action: "lock", ruleId: "R02", profileId });
  await click("刷新");
  await click("指纹");
  const choice = 'select[aria-label="体检指纹"]';
  await step(() => change(choice, ""));
  await click("刷新");
  await click("生成写前简报");
  assert.match(container.textContent, /标点简报·预设/);
  await click("体检");
  await paste("太好了！！！");
  await click("开始体检");
  assert.match(container.textContent, /未使用指纹/);
  assert.match(container.textContent, /R02/);
  assert.equal((await store.listReports())[0].profileId, "");
  for (const selection of ["@default", profileId]) {
    await step(() => change(choice, selection));
    await click("开始体检");
    assert.doesNotMatch(container.textContent, /R02/);
    assert.equal((await store.listReports())[0].profileId, profileId);
  }
  console.log("PASS panel: refresh, settings conflict and explicit preset/default/profile selection");

  await step(() => change(choice, ""));
  await paste(Array.from({ length: 31 }, (_, i) => "第" + (i + 1) + "章 雨\n" + (i === 30 ? "他,来了。" : "他来了。")).join("\n"));
  await click("整本体检");
  assert.match(container.textContent, /31 章，共 1 条/);
  assert.match(container.textContent, /1–30 \/ 31 章/);
  await click("下一页");
  assert.match(container.textContent, /错误 1/);
  assert.match(container.textContent, /31–31 \/ 31 章/);
  await step(() => labelInput("仅看有问题").click());
  assert.match(container.textContent, /1–1 \/ 1 章/);
  assert.match(container.textContent, /第 31 章/);
  await paste("甲,乙。\n".repeat(60));
  await click("开始体检");
  await click("自动修硬错误");
  assert.match(container.textContent, /列出 50 \/ 60/);
  assert.match(container.textContent, /10 条未应用/);
  assert.equal(preview().split(",").length - 1, 10);
  assert.ok(!(await hasEvidence()));
  console.log("PASS panel: paged chapter results, issues-only filter and incomplete preview");

  await click("设置");
  await writeFile(store.resolve("settings.json"), "{");
  await click("刷新");
  assert.match(container.textContent, /暂停保存证据/);
  await click("确认恢复并保存设置");
  assert.equal((await service.getSettings()).keepEvidence, false);
  await service.saveSettings({ keepEvidence: true });
  await service.importSource({ text: "第一章 春\n起风。\n第二章 冬\n落雪。" });
  const cleanIndex = "预览并清理章节索引中的标题";
  win.confirm = () => false;
  await click(cleanIndex);
  assert.equal((await service.previewChapterTitles()).titles, 2);
  win.confirm = (message) => message.includes("2 个章节标题");
  await click(cleanIndex);
  assert.equal((await service.previewChapterTitles()).titles, 0);
  console.log("PASS panel: damaged settings notice, index preview, cancel and confirm");
} finally {
  await act(async () => root.unmount());
  await rm(dir, { recursive: true, force: true });
  await win.happyDOM.close();
}
