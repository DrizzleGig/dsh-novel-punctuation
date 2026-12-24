// Optional. node test/panel.edge.mjs <React 18 project> <Playwright Core project> [screenshot dir]
// Synthetic DSH slots and failures. Use the real client, local service and on-disk reports.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PunctuationStore } from "../lib/store.mjs";
import { PunctuationService } from "../lib/service.mjs";

const deps = (dir = ".") => createRequire(resolve(dir, "package.json"));
const react = deps(process.argv[2]);
const { chromium } = deps(process.argv[3])("playwright-core");
const out = process.argv[4];
const root = await mkdtemp(join(tmpdir(), "punct-edge-"));
let browser;
try {
  const store = new PunctuationStore(root);
  await store.init();
  const service = new PunctuationService({ store });
  const source = await service.importSource({ text: "“来啦。”", title: "渡口" });
  await service.importSource({ text: "远处还有一盏灯。", title: "灯塔" });
  let failLoad = true, failFeedback = true;
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({ viewport: { width: 340, height: 760 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await page.exposeFunction("rpc", async (method, sid, options) => {
    assert.equal(sid, "fixture");
    if (method === "getState" && failLoad) { failLoad = false; throw Error("测试加载失败"); }
    if (method === "feedback" && failFeedback) { failFeedback = false; throw Error("测试反馈失败"); }
    if (method === "getProfile") return { profile: await service.getProfile(options.profileId) };
    if (method === "listProfileVersions") return { versions: await service.listProfileVersions(options.profileId) };
    assert.ok(["getState", "check", "checkBatch", "reviewChapter", "apply", "feedback", "buildProfile", "brief",
      "saveSample", "deleteSample", "compareDraft"].includes(method));
    return service[method](options);
  });
  await page.setContent(`<!doctype html><style>
    body{margin:0;font:14px "Microsoft YaHei",sans-serif}#top{padding:8px}#pane{height:calc(100vh - 50px)}
    .dark{color-scheme:dark;--dsw-alias-bg-l1:#202124;--dsw-alias-label-primary:#f3f5f6;background:#202124}
    </style><form><div id="top"></div><div id="pane"></div></form>`);
  for (const pkg of ["react", "react-dom"]) {
    await page.addScriptTag({ path: join(dirname(react.resolve(pkg)), "umd", pkg + ".production.min.js") });
  }
  await page.evaluate(() => {
    window.__ModuleLoader__ = { load(def) { window.plugin = def.factory(() => React); } };
    window.copies = [];
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => window.copies.push(text) } });
    document.querySelector("form").onsubmit = (event) => { event.preventDefault(); throw Error("form submit"); };
  });
  await page.addScriptTag({ path: fileURLToPath(new URL("../client.js", import.meta.url)) });
  await page.evaluate(async () => {
    const slots = {}, remote = {}, panel = ReactDOM.createRoot(document.querySelector("#pane"));
    let tab, failOpen = true;
    function mount(slot) { return React.createElement(slot.Component, slot.props.inject("fixture")); }
    const services = {
      "remote.punctuationPanel": remote,
      sidebarRightTabs: { register(def) { tab = def; } },
      sidebarRight: { async openTab(kind) {
        if (failOpen) { failOpen = false; throw Error("测试启动失败"); }
        const slot = slots["sidebar.right.pane.tab"];
        if (kind !== tab.kind || tab.id !== slot.props.key) throw Error("wrong tab");
        panel.render(mount(slot));
      } },
    };
    const ctx = {
      effect: (fn) => fn(), get: (key) => services[key], inject: (_, fn) => fn(ctx),
      slots: { inject: (_, fn) => fn(), register(props, Component) { slots[props.name] = { props, Component }; } },
      remote: { async $mount({ descriptors }) {
        for (const { method } of descriptors) remote[method] = (...args) => window.rpc(method, ...args);
      } },
    };
    await window.plugin.apply(ctx);
    ReactDOM.createRoot(document.querySelector("#top")).render(mount(slots["conversation.session.header.utilities"]));
  });

  const button = (name) => page.getByRole("button", { name, exact: true });
  const tab = (name) => page.getByRole("tab", { name, exact: true });
  const input = page.getByLabel("待检正文");
  const preview = page.getByLabel("修改预览");
  const shot = async (name) => {
    if (!out) return;
    await mkdir(out, { recursive: true });
    await page.screenshot({ path: join(out, name + ".png") });
  };
  const fits = async () => assert.deepEqual(await page.evaluate(() =>
    [...document.querySelectorAll("body,.np-panel,.np-scroll")].filter((el) =>
      el.scrollWidth > el.clientWidth + 1).map((el) => el.className || "body")), []);
  await button("打开标点面板").press("Enter");
  await button("重新打开标点面板").click();
  await page.getByText(/测试加载失败/).first().waitFor();
  await button("重试").click();
  await input.waitFor();
  await tab("体检").press("ArrowRight");
  assert.equal(await tab("语料").getAttribute("aria-selected"), "true");
  await page.getByText("渡口", { exact: true }).locator("../..").getByRole("button", { name: "仅用本书建指纹" }).click();
  await button("生成写前简报").click();
  await button("复制简报").click();
  assert.match(await page.evaluate(() => window.copies[0]), /标点简报·渡口/);
  const [profile] = await store.listProfiles();
  assert.deepEqual((await store.getProfile(profile.profileId)).sourceRefs.map((ref) => ref.sourceId), [source.sourceId]);
  console.log("PASS Edge: launcher, load retry, keyboard, single-book fingerprint and brief");
  for (const width of [280, 320, 420, 640]) {
    await page.setViewportSize({ width, height: 720 });
    for (const name of ["语料", "指纹", "对照", "学习", "设置", "体检"]) {
      await tab(name).click();
      await fits();
    }
  }
  await page.setViewportSize({ width: 360, height: 820 });
  await shot("empty");
  const original = "雨停了,灯还亮着。\n“别等了,走吧。”";
  await input.fill(original);
  await page.getByText(/收起右栏可保留输入/).waitFor();
  await button("开始体检").click();
  const checks = page.getByRole("checkbox", { name: /选择建议/ });
  await checks.first().check();
  assert.deepEqual(await page.locator("mark").allTextContents(), [",", ","]);
  await button("预览选中（1）").click();
  assert.equal(await preview.inputValue(), original.replace(",", "，"));
  await checks.first().uncheck();
  assert.equal(await button("复制结果").count(), 0);
  await button("本次忽略").first().click();
  await page.getByRole("alert").waitFor();
  assert.equal(await checks.count(), 2);
  await button("本次忽略").first().click();
  await button("已忽略 1").waitFor();
  await button("自动修硬错误").click();
  assert.equal(await preview.inputValue(), original.replace("了,走", "了，走"));
  await button("复制结果").click();
  assert.equal(await page.evaluate(() => window.copies.at(-1)), await preview.inputValue());
  await button("已忽略 1").click();
  await button("恢复显示").click();
  await button("定位原文").last().click();
  assert.deepEqual(await input.evaluate((el) => [el.selectionStart, el.selectionEnd]),
    [original.lastIndexOf(","), original.lastIndexOf(",") + 1]);
  assert.equal(await input.inputValue(), original);
  await shot("review");
  await page.evaluate(() => document.body.classList.add("dark"));
  await button("自动修硬错误").click();
  await preview.waitFor();
  await fits();
  await shot("dark");
  await page.setViewportSize({ width: 280, height: 480 });
  await input.fill("春雨,落下。\n".repeat(60));
  console.log("Checking the last listed issue at 280 × 480");
  await button("开始体检").click();
  await checks.nth(49).waitFor();
  await shot("long");
  await button("定位原文").nth(49).click();
  assert.equal(await input.evaluate((el) => el.selectionStart), "春雨,落下。\n".length * 49 + 2);
  assert.ok(await input.evaluate((el) => el.scrollTop > 0), "long draft should reveal the selected punctuation");
  await checks.nth(49).check();
  await fits();
  await button("预览选中（1）").click();
  assert.equal((await preview.inputValue()).split("，").length, 2);
  await shot("last");
  await button("工作区文件").click();
  assert.equal(await button("复制结果").count(), 0);
  await button("粘贴正文").click();
  assert.equal(await input.inputValue(), "春雨,落下。\n".repeat(60));
  const book = "第一章 清晨\n他走了。\n第二章 夜航\n她说：\"明天,还来吗？\"";
  await input.fill(book);
  await button("整本体检").click();
  await page.getByLabel("仅看有问题的章节").check();
  await button("复核本章").click();
  await page.getByLabel("本章原文").waitFor();
  await button("自动修硬错误").click();
  assert.match(await preview.inputValue(), /“明天，还来吗？”/);
  await page.locator("summary").filter({ hasText: "前后对照" }).click();
  const pair = page.locator("details > div").filter({ hasText: "位置 " }).filter({ has: page.locator("mark", { hasText: "“" }) });
  await pair.getByRole("button", { name: "撤销此条" }).click();
  await button("恢复此条").waitFor();
  assert.match(await preview.inputValue(), /"明天，还来吗？"/);
  await button("恢复此条").click();
  await button("恢复此条").waitFor({ state: "hidden" });
  assert.match(await preview.inputValue(), /“明天，还来吗？”/);
  await fits();
  await button("返回整本").click();
  assert.equal(await input.inputValue(), book);
  assert.ok(await page.getByLabel("仅看有问题的章节").isChecked());
  await button("复核本章").click();
  await page.getByLabel("本章原文").waitFor();
  assert.equal(await page.getByRole("checkbox", { name: /选择建议/, checked: true }).count(), 2);
  await button("返回整本").click();
  console.log("PASS Edge: chapter drill-down, grouped quote undo/redo, review return");

  const file = join(root, "雨夜.txt");
  const windowsBook = "第一章 清晨\r\n天亮了。\r\n第二章 夜航\r\n风停了,船来了。";
  await writeFile(file, windowsBook);
  await button("工作区文件").click();
  await page.getByLabel("体检文件路径").fill("雨夜.txt");
  await button("整本体检").click();
  await button("复核本章").last().click();
  await button("自动修硬错误").click();
  await button("复制结果").click();
  await page.getByText("结果已复制。").waitFor();
  const copied = await page.evaluate(() => window.copies.slice());
  assert.equal(copied.at(-1), "第二章 夜航\r\n风停了，船来了。");
  assert.equal(await readFile(file, "utf8"), windowsBook);
  const changed = windowsBook.replace("天亮了", "下雨了");
  await writeFile(file, changed);
  await button("复制结果").click();
  await page.getByRole("alert").filter({ hasText: "整书内容" }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.copies), copied);
  assert.equal(await preview.count(), 0, "stale preview must disappear when copy validation fails");
  assert.equal(await button("复制结果").count(), 0);
  assert.equal(await page.getByRole("checkbox", { name: /选择建议/, checked: true }).count(), 1);
  assert.equal(await readFile(file, "utf8"), changed);
  await button("返回整本").click();
  await button("粘贴正文").click();
  assert.equal(await input.inputValue(), book);
  console.log("PASS Edge: CRLF chapter copy, file change removes stale preview and leaves clipboard intact");

  await input.fill("一段叙述。\n“别走……”");
  await input.evaluate((el) => el.setSelectionRange(el.value.indexOf("“"), el.value.length));
  await button("作为定稿").click();
  assert.equal(await page.getByLabel("人工定稿").inputValue(), "“别走……”");
  await page.getByLabel("样本类型").selectOption("role");
  await page.locator("summary").filter({ hasText: "保存为独立样本" }).click();
  await page.getByLabel("样本名称").fill("归舟 · 小满");
  await button("保存样本").click();
  await page.getByText("查看标点习惯与简报").waitFor();
  const area = page.getByLabel("AI 续写");
  await area.fill("“别走——”");
  await button("对照标点习惯").click();
  await page.getByText(/一侧不足 100 字/).waitFor();
  await page.getByText("其余标点与位置").click();
  await page.locator('button[title="在续写中定位破折号"]').click();
  assert.equal(await area.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)), "——");
  await fits();
  await area.fill("“再见！”");
  assert.equal(await page.getByText("如何看差异").count(), 0);
  await page.getByText("追加或删除样本").click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("删除样本").click();
  assert.equal((await service.listSamples()).samples.length, 1);
  page.once("dialog", (dialog) => dialog.accept());
  await button("删除样本").click();
  await page.getByLabel("人工定稿").waitFor();
  assert.equal((await service.listSamples()).samples.length, 0);
  console.log("PASS Edge: selection, role sample, comparison position, edits invalidate results, deletion cancel/confirm");
  await tab("体检").click();
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error("denied"); }; });
  await input.fill("夜里,风还在吹。");
  await button("开始体检").click();
  await button("自动修硬错误").click();
  await button("复制结果").click();
  await page.getByText("无法访问剪贴板，请手动选中并复制。").waitFor();
  assert.equal(await preview.inputValue(), "夜里，风还在吹。");
  assert.deepEqual(errors, []);
  console.log("PASS Edge: widths 280–640, feedback failure, ignore/restore, copy, locate, dark theme and long results");
} finally {
  await browser?.close();
  await rm(root, { recursive: true, force: true });
}
