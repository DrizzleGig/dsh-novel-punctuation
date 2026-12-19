window.__ModuleLoader__.load({
  id: "dsh-novel-punctuation",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    /* remote contract mirrors lib/remote-contract.js */
    const scalar = (validate) => ({
      parse: (value) => { validate(value); return value; },
      safeParse: (value) => { try { validate(value); return { success: true, data: value }; } catch (error) { return { success: false, error }; } },
    });
    const sid = scalar((value) => { if (typeof value !== "string" || !value) throw new Error("bad sessionId"); });
    const obj = scalar((value) => { if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("bad options"); });
    const res = scalar((value) => { if (!value || typeof value !== "object") throw new Error("bad result"); });
    const codec = (name, schema) => ({ mode: "strict", typeSymbol: name, create: () => schema });
    const param = (name, schema) => ({ name, wire: name, source: "json", codec: codec(name, schema) });
    const invoke = (method, params) => ({
      id: `dsh-novel-punctuation#punctuationPanel/${method}`,
      namespace: "punctuationPanel",
      service: "punctuationPanel",
      method,
      invocation: { kind: "direct" },
      parameters: [param("sessionId", sid), ...params],
      result: codec("PunctuationResult", res),
    });
    const REMOTE = {
      package: "dsh-novel-punctuation",
      descriptors: [
        invoke("status", []),
        invoke("getState", []),
        invoke("listWorks", []),
        invoke("listSources", [param("options", obj)]),
        invoke("importSource", [param("options", obj)]),
        invoke("deleteWork", [param("options", obj)]),
        invoke("deleteSource", [param("options", obj)]),
        invoke("buildProfile", [param("options", obj)]),
        invoke("listProfiles", []),
        invoke("getProfile", [param("options", obj)]),
        invoke("deleteProfile", [param("options", obj)]),
        invoke("restoreProfile", [param("options", obj)]),
        invoke("listProfileVersions", [param("options", obj)]),
        invoke("exportProfile", [param("options", obj)]),
        invoke("importProfile", [param("options", obj)]),
        invoke("checkBatch", [param("options", obj)]),
        invoke("brief", [param("options", obj)]),
        invoke("check", [param("options", obj)]),
        invoke("apply", [param("options", obj)]),
        invoke("feedback", [param("options", obj)]),
        invoke("getSettings", []),
        invoke("saveSettings", [param("options", obj)]),
        invoke("listFeedback", [param("options", obj)]),
        invoke("compareProfiles", [param("options", obj)]),
        invoke("exportReport", [param("options", obj)]),
        invoke("clearReportEvidence", [param("options", obj)]),
        invoke("previewChapterTitles", []),
        invoke("clearChapterTitles", [param("options", obj)]),
      ],
    };

    const VERSION = "0.2.4";
    const TABS = [
      ["corpus", "语料"],
      ["profile", "指纹"],
      ["check", "体检"],
      ["learn", "学习"],
      ["settings", "设置"],
    ];
    const LAYERS = [
      ["", "全部"],
      ["hard", "硬错误"],
      ["register", "文体"],
      ["author", "作者"],
      ["pattern", "参考"],
    ];
    const LAYER_LABEL = { hard: "硬错误", register: "文体", author: "作者", pattern: "参考" };
    const SEVERITY_LABEL = { error: "错误", warning: "警告", info: "提示" };
    const QUALITY_LABEL = { insufficient: "样本偏少", provisional: "初步", usable: "可用", strong: "充足" };

    const S = {
      page: {
        height: "100%", overflow: "auto", padding: "12px 12px 28px", boxSizing: "border-box",
        fontSize: 13, lineHeight: 1.55, color: "var(--dsw-alias-label-primary,#1f2328)",
        background: "var(--dsw-alias-bg-l1,#fff)",
      },
      header: { display: "flex", alignItems: "center", gap: 8, marginBottom: 4 },
      title: { margin: 0, fontSize: 16, fontWeight: 600 },
      sub: { fontSize: 12, opacity: 0.68, margin: "0 0 10px" },
      row: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" },
      input: {
        width: "100%", boxSizing: "border-box", padding: "6px 8px", borderRadius: 7,
        border: "1px solid var(--dsw-alias-border-l1,#dedede)", background: "var(--dsw-alias-bg-l1,#fff)",
        color: "inherit", fontSize: 12, outline: "none",
      },
      textarea: {
        width: "100%", boxSizing: "border-box", minHeight: 110, padding: "7px 8px", borderRadius: 8,
        border: "1px solid var(--dsw-alias-border-l1,#dedede)", background: "var(--dsw-alias-bg-l1,#fff)",
        color: "inherit", fontSize: 12, lineHeight: 1.6, resize: "vertical", outline: "none",
      },
      button: {
        border: "1px solid var(--dsw-alias-border-l1,#dedede)", background: "var(--dsw-alias-bg-l1,#fff)",
        color: "inherit", borderRadius: 7, padding: "4px 9px", cursor: "pointer", fontSize: 12,
      },
      primary: {
        border: "1px solid transparent", background: "var(--dsw-alias-brand-primary,#2f6f5e)", color: "#fff",
        borderRadius: 7, padding: "5px 11px", cursor: "pointer", fontSize: 12,
      },
      tab: (active) => ({
        border: "1px solid " + (active ? "var(--dsw-alias-brand-primary,#2f6f5e)" : "var(--dsw-alias-border-l1,#dedede)"),
        background: active ? "var(--dsw-alias-brand-primary,#2f6f5e)" : "var(--dsw-alias-bg-l1,#fff)",
        color: active ? "#fff" : "inherit", borderRadius: 999, padding: "3px 10px", cursor: "pointer", fontSize: 12,
      }),
      card: {
        border: "1px solid var(--dsw-alias-border-l1,#e4e4e4)", borderRadius: 10, padding: 10,
        marginBottom: 8, background: "var(--dsw-alias-bg-l2,#fafafa)",
      },
      chip: (tone = "muted") => ({
        display: "inline-block", borderRadius: 999, padding: "1px 7px", fontSize: 11,
        background: tone === "error" ? "#fdecea" : tone === "warning" ? "#fff4e5" : tone === "ok" ? "#e8f5e9" : "var(--dsw-alias-bg-l2,#f0f0f0)",
        color: tone === "error" ? "#a02a1f" : tone === "warning" ? "#8a5300" : tone === "ok" ? "#1f6b3a" : "inherit",
        border: "1px solid rgba(0,0,0,.06)",
      }),
      error: { color: "#a02a1f", background: "#fdecea", borderRadius: 8, padding: "6px 8px", margin: "8px 0", fontSize: 12 },
      notice: { color: "#1f6b3a", background: "#e8f5e9", borderRadius: 8, padding: "6px 8px", margin: "8px 0", fontSize: 12 },
      muted: { fontSize: 11, opacity: 0.66 },
      issue: (selected) => ({
        border: "1px solid " + (selected ? "var(--dsw-alias-brand-primary,#2f6f5e)" : "var(--dsw-alias-border-l1,#e4e4e4)"),
        borderRadius: 9, padding: 9, marginBottom: 7, background: selected ? "rgba(47,111,94,.06)" : "var(--dsw-alias-bg-l1,#fff)",
      }),
    };

    function unwrap(value) {
      if (value && value.ok === false) {
        throw new Error(value.error?.message ?? value.message ?? value.error ?? "调用失败");
      }
      // Typert Remote wraps a successful call as { ok: true, value }.
      if (value && value.ok === true && Object.prototype.hasOwnProperty.call(value, "value")) return value.value;
      return value?.data ?? value;
    }
    function fmt(value) {
      return typeof value === "number" ? (Math.round(value * 100) / 100).toString() : String(value ?? "");
    }
    function time(value) {
      if (!value) return "";
      try { return new Date(value).toLocaleString(); } catch { return String(value); }
    }

    function Panel({ sessionId, remote }) {
      return h(SessionPanel, { key: sessionId, sessionId, remote });
    }

    function SessionPanel({ sessionId, remote }) {
      const [state, setState] = React.useState(null);
      const [tab, setTab] = React.useState("corpus");
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState("");
      const [notice, setNotice] = React.useState("");
      const [selectedWork, setSelectedWork] = React.useState("");
      const [expandedWork, setExpandedWork] = React.useState("");
      const [sources, setSources] = React.useState([]);
      const [profileChoice, setSelectedProfile] = React.useState("@default");
      const profileMode = profileChoice === "@default" ? "default" : profileChoice ? "specified" : "preset";
      const selectedProfile = profileMode === "default" ? state?.activeProfile?.profileId || "" : profileChoice;
      const target = { profileMode, profileId: profileMode === "specified" ? selectedProfile : undefined };
      const [profileDetail, setProfileDetail] = React.useState(null);
      const [profileTick, setProfileTick] = React.useState(0);
      const [versions, setVersions] = React.useState([]);
      const [compareB, setCompareB] = React.useState("");
      const [compareRows, setCompareRows] = React.useState(null);
      const [importJson, setImportJson] = React.useState("");
      const [batchResult, setBatchResult] = React.useState(null);
      const [batchPage, setBatchPage] = React.useState(0);
      const [onlyProblems, setOnlyProblems] = React.useState(false);
      const [pasteText, setPasteText] = React.useState("");
      const [importPath, setImportPath] = React.useState("");
      const [importTitle, setImportTitle] = React.useState("");
      const [checkText, setCheckText] = React.useState("");
      const [checkPath, setCheckPath] = React.useState("");
      const [modeOverride, setModeOverride] = React.useState("");
      const mode = modeOverride || state?.settings?.strictness || "balanced";
      const checkGeneration = React.useRef(0);
      const [report, setReport] = React.useState(null);
      const [issues, setIssues] = React.useState([]);
      const [filter, setFilter] = React.useState("");
      const [selectedIssues, setSelectedIssues] = React.useState([]);
      const [fixedText, setFixedText] = React.useState("");
      const [appliedInfo, setAppliedInfo] = React.useState(null);
      const [changes, setChanges] = React.useState({ values: {}, expected: {} });
      const draft = { ...state?.settings, ...changes.values };
      const refreshVersion = React.useRef(0);

      const call = React.useCallback(async (name, options, noOptions) => {
        if (!remote) throw new Error("标点面板未连接（remote.punctuationPanel 未注册）");
        const value = noOptions ? await remote[name](sessionId) : await remote[name](sessionId, options ?? {});
        return unwrap(value);
      }, [remote, sessionId]);

      const run = React.useCallback(async (fn, options = {}) => {
        setBusy(true); setError("");
        if (options.clearNotice !== false) setNotice("");
        try { return await fn(); }
        catch (err) {
          if (options.generation == null || options.generation === checkGeneration.current) setError(err?.message || String(err));
          return null;
        }
        finally { setBusy(false); }
      }, []);

      const refresh = React.useCallback(async () => {
        const ticket = ++refreshVersion.current;
        const value = await run(() => call("getState", null, true), { clearNotice: false });
        if (!value || ticket !== refreshVersion.current) return;
        setState(value);
        setSelectedProfile((choice) => !choice || value.profiles?.some((p) => p.profileId === choice)
          ? choice : "@default");
        const existing = (current) => value.works?.some((work) => work.workId === current) ? current : "";
        setSelectedWork(existing);
        setExpandedWork(existing);
      }, [call, run]);

      React.useEffect(() => { refresh().catch(() => undefined); }, [refresh]);

      React.useEffect(() => {
        let alive = true;
        setSources([]);
        if (expandedWork) {
          call("listSources", { workId: expandedWork, summaryOnly: true })
            .then((value) => { if (alive) setSources(value.sources ?? []); })
            .catch((err) => { if (alive) setError(err.message); });
        }
        return () => { alive = false; };
      }, [call, expandedWork, state?.works]);

      React.useEffect(() => {
        setProfileDetail(null);
        setVersions([]);
        if (!selectedProfile) return undefined;
        let alive = true;
        (async () => {
          try {
            const value = await call("getProfile", { profileId: selectedProfile });
            if (alive) setProfileDetail(unwrap(value).profile ?? null);
            const history = await call("listProfileVersions", { profileId: selectedProfile });
            if (alive) setVersions(unwrap(history).versions ?? []);
          } catch (err) {
            if (alive) setError(err?.message || String(err));
          }
        })();
        return () => { alive = false; };
      }, [call, selectedProfile, profileTick, state?.profiles?.find((p) => p.profileId === selectedProfile)?.revision]);

      const activeProfile = state?.profiles?.find((item) => item.profileId === selectedProfile) ?? null;

      const resetCheck = React.useCallback(() => {
        checkGeneration.current++;
        setReport(null);
        setBatchResult(null);
        setBatchPage(0);
        setOnlyProblems(false);
        setIssues([]);
        setSelectedIssues([]);
        setFixedText("");
        setAppliedInfo(null);
        setFilter("");
      }, []);

      const policyKey = JSON.stringify([state?.settings?.region, state?.settings?.register, mode,
        state?.settings?.patternPack, state?.settings?.disabledRuleIds, state?.settings?.keepEvidence]);
      React.useEffect(() => {
        resetCheck();
        setCompareRows(null);
        return () => { checkGeneration.current++; };
      }, [resetCheck, selectedProfile, profileMode, activeProfile?.revision, policyKey]);

      function changeInput(setter, value) {
        resetCheck();
        setError("");
        setNotice("");
        setter(value);
      }

      async function importNow() {
        const text = pasteText.trim();
        const path = importPath.trim();
        if (!text && !path) { setError("请粘贴正文或填写工作区文件路径。"); return; }
        const value = await run(() => call("importSource", {
          text: text || undefined,
          path: text ? undefined : path,
          title: importTitle.trim() || undefined,
          workId: selectedWork || undefined,
        }));
        if (!value) return;
        setNotice(`已导入《${value.title}》：${value.chars} 字 / ${value.chapters} 章；${value.warnings?.length ? value.warnings.join("；") : "无警告"}`);
        setPasteText(""); setImportPath(""); setImportTitle("");
        setSelectedWork("");
        await refresh();
      }

      async function removeSource(work, source) {
        if (!window.confirm(`从《${work.title}》移除来源「${source.title}」？该来源的统计和证据会被删除，已有指纹不变。`)) return;
        const value = await run(() => call("deleteSource", { workId: work.workId, sourceId: source.sourceId }));
        if (value) { setNotice("已移除来源。"); await refresh(); }
      }

      async function buildProfile() {
        const value = await run(() => call("buildProfile", { name: importTitle.trim() || "我的标点指纹" }));
        if (!value) return;
        setNotice(`已建立指纹：${value.profile.name}（${value.quality}）`);
        setSelectedProfile(value.profile.profileId);
        await refresh();
      }

      async function deleteWork(work) {
        if (!window.confirm(`删除《${work.title}》及其来源？指纹不会被删除。`)) return;
        const value = await run(() => call("deleteWork", { workId: work.workId }));
        if (value) { setNotice("作品已删除。"); setSelectedWork(""); await refresh(); }
      }

      async function deleteProfile(profile) {
        if (!window.confirm(`删除指纹「${profile.name}」？`)) return;
        const value = await run(() => call("deleteProfile", { profileId: profile.profileId }));
        if (value) { setSelectedProfile("@default"); setProfileDetail(null); await refresh(); }
      }

      async function checkNow(batch = false) {
        const text = checkText.trim() ? checkText : "";
        const path = checkPath.trim();
        if (!text && !path) { setError("请粘贴待检文本或填写文件路径。"); return; }
        resetCheck();
        const generation = checkGeneration.current;
        const value = await run(() => call(batch ? "checkBatch" : "check", {
          text: text || undefined,
          path: text ? undefined : path,
          ...target,
          mode,
        }), { generation });
        if (!value || generation !== checkGeneration.current) return;
        if (batch) {
          setBatchResult(value);
          setNotice(`整本体检完成：${value.chapterCount} 章，共 ${value.totalIssues} 条。`);
          return;
        }
        setReport(value);
        setIssues(value.issues ?? []);
        setNotice(`体检完成：${value.summary.total} 条；${value.truncated ? "已截断，只显示前 " + (value.issues?.length ?? 0) + " 条。" : "未截断。"}`);
        if (text && state.settings.autoApplySafeHardRules && value.issues.some((issue) =>
          issue.layer === "hard" && issue.fixability === "auto" && issue.edits?.length)) {
          await applySelected(true, value);
        }
      }

      async function compareNow() {
        if (!selectedProfile || !compareB) { setError("选两个指纹再对比。"); return; }
        const value = await run(() => call("compareProfiles", { a: selectedProfile, b: compareB }));
        if (value) {
          setCompareRows(value.rows ?? []);
          if (value.warning) setNotice(value.warning);
        }
      }

      async function exportProfileNow() {
        if (!selectedProfile) return;
        const value = await run(() => call("exportProfile", { profileId: selectedProfile }));
        if (!value) return;
        const json = JSON.stringify(value, null, 2);
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(json);
            setNotice(`指纹 JSON 已复制（${Array.from(json).length} 字，不含证据原文）。`);
          } catch { setError("指纹已生成，但剪贴板写入失败。"); }
        } else {
          setError("当前环境不支持剪贴板。");
        }
      }

      async function importProfileNow() {
        if (!importJson.trim()) { setError("先粘贴指纹 JSON。"); return; }
        const value = await run(() => call("importProfile", { payload: importJson.trim() }));
        if (!value) return;
        setNotice(`已导入指纹：${value.profile.name}`);
        setImportJson("");
        setSelectedProfile(value.profile.profileId);
        await refresh();
      }

      async function applySelected(auto, target = report) {
        if (!target) { setError("先做一次体检。"); return; }
        if (!checkText.trim()) { setError("路径体检只报告；应用请在文本框粘贴同一段文本。"); return; }
        const ids = auto ? [] : selectedIssues;
        if (!auto && !ids.length) { setError("先勾选要应用的标点建议。"); return; }
        const generation = checkGeneration.current;
        setFixedText("");
        setAppliedInfo(null);
        const value = await run(() => call("apply", {
          text: checkText,
          reportId: target.reportId,
          issueIds: auto ? undefined : ids,
          auto,
        }), { generation });
        if (!value || generation !== checkGeneration.current) return;
        setFixedText(value.text);
        setAppliedInfo(value);
        setNotice(`已应用 ${value.appliedCount} 条建议，共改 ${value.applied.length} 处。`);
      }

      async function lockRule(issue) {
        const value = await run(() => call("feedback", {
          action: "lock",
          ruleId: issue.ruleId,
          issueId: issue.issueId,
          profileId: report.profileId,
        }));
        if (value) { setNotice(value.warning || `已锁定 ${issue.ruleId}，以后同类建议不再出现。`); await refresh(); setProfileTick((x) => x + 1); }
      }

      async function unlockRule(ruleId) {
        const value = await run(() => call("feedback", { action: "unlock", ruleId, profileId: selectedProfile }));
        if (value) { setNotice(value.warning || `已解锁 ${ruleId}。`); await refresh(); setProfileTick((x) => x + 1); }
      }

      async function restore(revision) {
        const value = await run(() => call("restoreProfile", { profileId: selectedProfile, revision }));
        if (value) { setNotice(`已回滚到版本 ${revision}。`); await refresh(); setProfileTick((x) => x + 1); }
      }

      async function saveSettings() {
        const value = await run(() => call("saveSettings", {
          ...changes.values, expected: changes.expected, confirmRecovery: state.settings.recoveryRequired === true,
        }));
        if (value) {
          resetCheck();
          setModeOverride("");
          setChanges({ values: {}, expected: {} });
          setNotice("设置已保存。");
          await refresh();
        }
      }

      async function clearReportEvidence() {
        if (!window.confirm("永久清除当前工作区已有体检报告中的证据和对话原文？保留统计与标点编辑。此操作不可撤销，不影响书稿、语料和指纹。")) return;
        const value = await run(() => call("clearReportEvidence", { confirmed: true }));
        if (!value) return;
        resetCheck();
        setNotice(`已清理 ${value.updated} 份体检报告，跳过 ${value.skipped} 份异常报告。`);
      }

      async function cleanIndex() {
        const preview = await run(() => call("previewChapterTitles", null, true));
        if (!preview) return;
        if (!preview.titles) {
          setNotice(`没有可清理的章节标题，跳过 ${preview.skipped} 份异常来源。`);
          return;
        }
        if (!window.confirm(`将 ${preview.sources} 份来源中的 ${preview.titles} 个章节标题替换为序号，含正常章名。跳过 ${preview.skipped} 份异常来源。保留书稿、作品、来源、统计、短证据与指纹。此操作不可撤销，确认清理？`)) return;
        const result = await run(() => call("clearChapterTitles", { confirmed: true, previewToken: preview.previewToken }));
        if (result) {
          resetCheck();
          setNotice(`已清理 ${result.updated} 份来源的 ${result.replaced} 个章名，跳过 ${result.skipped} 份异常或已变化来源。`);
        }
      }

      function toggleIssue(issueId) {
        setSelectedIssues((current) => current.includes(issueId) ? current.filter((id) => id !== issueId) : [...current, issueId]);
      }

      function copyFixed() {
        if (!fixedText) return;
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(fixedText).then(() => setNotice("已复制到剪贴板。")).catch(() => setError("复制失败，请手动选择文本。"));
        else setError("当前环境不支持剪贴板，请手动选择。");
      }

      async function exportReportNow() {
        if (!report) return;
        const generation = checkGeneration.current;
        const value = await run(() => call("exportReport", { reportId: report.reportId }), { generation });
        if (!value?.markdown || generation !== checkGeneration.current) return;
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(value.markdown);
            setNotice(`报告已复制（${Array.from(value.markdown).length} 字，不含全文）。`);
          } catch {
            setError("报告已生成，但剪贴板写入失败。");
          }
        } else {
          setError("当前环境不支持剪贴板。");
        }
      }

      const filteredIssues = filter ? issues.filter((issue) => issue.layer === filter) : issues;

      function renderCorpus() {
        return h("div", null,
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 600, marginBottom: 6 } }, "导入语料"),
            h("select", { style: { ...S.input, width: "100%", marginBottom: 6 }, "aria-label": "导入目标",
              value: selectedWork, disabled: busy, onChange: (event) => setSelectedWork(event.target.value) },
              h("option", { value: "" }, "新建作品"),
              (state?.works ?? []).map((work) => h("option", { key: work.workId, value: work.workId }, `追加到《${work.title}》`)),
            ),
            h("textarea", { style: S.textarea, placeholder: "粘贴小说正文（短篇/片段）；默认只存统计与 ≤80 字证据。", value: pasteText, onChange: (event) => setPasteText(event.target.value) }),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("input", { style: { ...S.input, flex: "1 1 180px" }, placeholder: "工作区文件路径（TXT/MD/DOCX/EPUB）", value: importPath, onChange: (event) => setImportPath(event.target.value) }),
              h("input", { style: { ...S.input, flex: "0 0 120px" }, placeholder: "标题（可选）", value: importTitle, onChange: (event) => setImportTitle(event.target.value) }),
              h("button", { style: S.primary, disabled: busy, onClick: importNow }, busy ? "处理中…" : selectedWork ? "追加来源" : "导入"),
            ),
            h("div", { style: { ...S.muted, marginTop: 6 } }, "正文不会落盘；只保存章节索引、统计、hash 和短证据。"),
          ),
          h("div", { style: { fontWeight: 600, margin: "10px 0 6px" } }, `作品（${state?.works?.length ?? 0}）`),
          (state?.works ?? []).map((work) => h("div", { key: work.workId, style: S.card },
            h("div", { style: S.row },
              h("div", { style: { fontWeight: 600, flex: 1 } }, work.title),
              h("span", { style: S.chip() }, `${work.charCount ?? 0} 字`),
              h("span", { style: S.chip() }, `${work.chapterCount ?? 0} 章`),
              h("span", { style: S.chip() }, `${work.sourceIds?.length ?? 0} 个来源`),
            ),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("button", { style: S.button, onClick: () => setExpandedWork(expandedWork === work.workId ? "" : work.workId) },
                expandedWork === work.workId ? "收起来源" : "查看来源"),
              h("button", { style: S.button, onClick: () => buildProfile() }, "用全部语料建指纹"),
              h("button", { style: S.button, onClick: () => deleteWork(work) }, "删除"),
            ),
            expandedWork === work.workId ? sources.filter((source) => work.sourceIds?.includes(source.sourceId)).map((source) =>
              h("div", { key: source.sourceId, style: { ...S.row, marginTop: 6 } },
                h("span", { style: { ...S.muted, flex: 1 } }, `${source.title} · ${source.format} · ${source.chars} 字 · ${source.chapterCount} 章`),
                h("button", { style: S.button, disabled: busy, onClick: () => removeSource(work, source) }, "移除来源"),
              )) : null,
          )),
          !state?.works?.length ? h("div", { style: S.muted }, "还没有语料。先导入一本你喜欢的书，或直接在体检页用预设。") : null,
        );
      }

      function profilePicker() {
        return h("select", { "aria-label": "体检指纹", style: { ...S.input, flex: 1 }, value: profileChoice,
          onChange: (event) => setSelectedProfile(event.target.value) },
          h("option", { value: "@default" }, "使用默认指纹" + (state.activeProfile ? " · " + state.activeProfile.name : "（尚未建立）")),
          h("option", { value: "" }, "仅地域与文体预设"),
          state.profiles.map((p) => h("option", { key: p.profileId, value: p.profileId }, p.name + " · " + (QUALITY_LABEL[p.quality] || p.quality))),
        );
      }

      function renderProfile() {
        const detail = profileDetail;
        return h("div", null,
          h("div", { style: S.row },
            profilePicker(),
            h("button", { style: S.primary, onClick: buildProfile, disabled: busy }, "新建指纹"),
          ),
          h("button", { style: S.button, disabled: busy, onClick: async () => {
            const value = await run(() => call("brief", target));
            if (value) setNotice(value.text);
          } }, "生成写前简报"),
          activeProfile ? h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: S.row },
              h("div", { style: { fontWeight: 600, flex: 1 } }, activeProfile.name),
              h("span", { style: S.chip(activeProfile.quality === "strong" || activeProfile.quality === "usable" ? "ok" : "warning") }, QUALITY_LABEL[activeProfile.quality] || activeProfile.quality),
              h("span", { style: S.chip() }, `${activeProfile.eligibleCodePoints} 字`),
            ),
            h("div", { style: { ...S.muted, marginTop: 4 } }, `revision ${activeProfile.revision} · ${activeProfile.chunkCount} 个章节块 · 更新 ${time(activeProfile.updatedAt)}`),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("button", { style: S.button, onClick: () => deleteProfile(activeProfile) }, "删除指纹"),
              activeProfile.statsVersion === 1 ? h("span", { style: S.muted }, "旧版按符号计数。重新导入并建指纹后可按次数比较。") : null,
            ),
            h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 8 } },
              [["引号", activeProfile.quoteStyle || "未覆盖"], ["省略号", activeProfile.ellipsisForm || "未覆盖"], ["破折号/千字", fmt(activeProfile.dashPerK)], ["分号/千字", fmt(activeProfile.semicolonPerK)], ["对话占比", `${Math.round((activeProfile.dialogueRatio ?? 0) * 100)}%`], ["句长中位", fmt(activeProfile.sentenceLengthMedian)]].map(([label, value]) =>
                h("div", { key: label, style: { ...S.card, marginBottom: 0, padding: 7 } },
                  h("div", { style: S.muted }, label), h("div", { style: { fontWeight: 600 } }, value))),
            ),
            detail?.overrides?.lockedRuleIds?.length ? h("div", { style: { ...S.muted, marginTop: 8 } }, `已锁定规则：${detail.overrides.lockedRuleIds.join("、")}`) : null,
            detail?.evidence?.length ? h("details", { style: { marginTop: 8 } },
              h("summary", { style: { cursor: "pointer", fontSize: 12 } }, `证据片段（${detail.evidence.length}，≤80 字）`),
              detail.evidence.slice(0, 8).map((item, index) => h("div", { key: index, style: { ...S.muted, marginTop: 4 } }, `第 ${item.chapter + 1} 章 · ${item.feature}：${item.quote}`)),
            ) : null,
          ) : h("div", { style: S.muted }, "当前按地域与文体预设检查，不使用指纹。"),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600, marginBottom: 4 } }, "对比与迁移"),
            activeProfile ? h("div", { style: S.row },
              h("select", { style: { ...S.input, flex: 1 }, value: compareB, onChange: (event) => setCompareB(event.target.value) },
                h("option", { value: "" }, "选择另一个指纹"),
                (state?.profiles ?? []).filter((profile) => profile.profileId !== selectedProfile).map((profile) => h("option", { key: profile.profileId, value: profile.profileId }, profile.name)),
              ),
              h("button", { style: S.button, disabled: busy || !compareB, onClick: compareNow }, "对比"),
              h("button", { style: S.button, onClick: exportProfileNow }, "导出 JSON"),
            ) : null,
            compareRows ? h("div", { style: { marginTop: 6 } },
              compareRows.slice(0, 12).map((row) => h("div", { key: row.key, style: { ...S.muted, marginTop: 2 } },
                `${row.key}：${fmt(row.left)} → ${fmt(row.right)}${row.delta !== undefined ? `（${row.delta > 0 ? "+" : ""}${row.delta}）` : ""}`)),
            ) : null,
            h("details", { style: { marginTop: 6 } },
              h("summary", { style: { cursor: "pointer", fontSize: 12 } }, "导入指纹 JSON（只含统计，不含原文）"),
              h("textarea", { style: { ...S.textarea, minHeight: 80, marginTop: 5 }, placeholder: "粘贴导出的指纹 JSON", value: importJson, onChange: (event) => setImportJson(event.target.value) }),
              h("button", { style: { ...S.button, marginTop: 5 }, onClick: importProfileNow, disabled: busy || !importJson.trim() }, "导入"),
            ),
          ),
        );
      }

      function renderIssue(issue) {
        const tone = issue.severity === "error" ? "error" : issue.severity === "warning" ? "warning" : "muted";
        return h("div", { key: issue.issueId, style: S.issue(selectedIssues.includes(issue.issueId)) },
          h("div", { style: S.row },
            h("input", { type: "checkbox", disabled: !issue.edits?.length, checked: selectedIssues.includes(issue.issueId), onChange: () => toggleIssue(issue.issueId) }),
            h("span", { style: S.chip(tone) }, SEVERITY_LABEL[issue.severity] || issue.severity),
            h("span", { style: S.chip() }, LAYER_LABEL[issue.layer] || issue.layer),
            h("span", { style: { ...S.muted, marginLeft: "auto" } }, issue.ruleId),
          ),
          h("div", { style: { marginTop: 4 } }, `${issue.actual || "（空）"} → ${issue.suggestion || "保留"}`),
          h("div", { style: { ...S.muted, marginTop: 2 } }, issue.explanation),
          issue.evidence?.quote ? h("div", { style: { ...S.muted, marginTop: 3, fontStyle: "italic" } }, `“${issue.evidence.quote}”`) : null,
          report?.profileId ? h("div", { style: { ...S.row, marginTop: 5 } },
            issue.layer !== "hard" ? h("button", { style: S.button, onClick: () => lockRule(issue) }, "锁定此类（不再提示）") : null,
            h("button", { style: S.button, onClick: () => { call("feedback", { action: "ignore", ruleId: issue.ruleId, issueId: issue.issueId }).then(refresh).catch(() => undefined); } }, "忽略"),
          ) : null,
        );
      }

      function renderCheck() {
        const result = batchResult ?? report;
        const profile = state.profiles.find((p) => p.profileId === result?.profileId);
        const chapters = (batchResult?.chapters ?? []).filter((chapter) => !onlyProblems || chapter.summary.total);
        const pageSize = 30;
        const first = batchPage * pageSize;
        return h("div", null,
          h("div", { style: S.card },
            h("textarea", { style: S.textarea, placeholder: "粘贴待检文本（建议一章）", value: checkText, onChange: (event) => changeInput(setCheckText, event.target.value) }),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("input", { style: { ...S.input, flex: "1 1 170px" }, placeholder: "或工作区文件路径（只报告）", value: checkPath, onChange: (event) => changeInput(setCheckPath, event.target.value) }),
              h("select", { style: { ...S.input, flex: "0 0 118px" }, value: mode, onChange: (event) => changeInput(setModeOverride, event.target.value) },
                h("option", { value: "conservative" }, "只硬错误"),
                h("option", { value: "balanced" }, "标准"),
                h("option", { value: "strict" }, "严格"),
              ),
              h("button", { style: S.primary, disabled: busy, onClick: () => checkNow() }, busy ? "检查中…" : "开始体检"),
              h("button", { style: S.button, disabled: busy, onClick: () => checkNow(true) }, "整本体检"),
            ),
            h("div", { style: { ...S.row, marginTop: 6 } }, profilePicker()),
            h("div", { style: { ...S.muted, marginTop: 5 } }, `目标 · ${activeProfile?.name ?? "未使用指纹（按地域/文体预设）"}`),
            result ? h("div", { style: S.muted },
              `本次依据 · ${result.profileId ? (profile?.name || result.profileId) + " · revision " + result.profileRevision : "仅地域与文体预设"}`,
              result.coordinates?.basis !== "original" ? h("div", null, result.coordinates?.description) : null,
              result.settingsWarning ? h("div", { style: S.error }, result.settingsWarning) : null,
            ) : null,
          ),
          batchResult ? h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: S.row },
              h("div", { style: { fontWeight: 600, flex: 1 } }, `整本体检：${batchResult.chapterCount} 章`),
              h("span", { style: S.chip() }, `${batchResult.totalIssues} 条`),
            ),
            h("div", { style: S.muted }, `各章报告共列出 ${batchResult.listed} 条，未列出 ${batchResult.omitted} 条。请粘贴单章正文复查和应用。`),
            h("label", { style: S.row },
              h("input", { type: "checkbox", checked: onlyProblems, onChange: (event) => { setOnlyProblems(event.target.checked); setBatchPage(0); } }),
              "仅看有问题的章节"),
            h("div", { style: S.row },
              h("button", { style: S.button, disabled: !batchPage, onClick: () => setBatchPage(batchPage - 1) }, "上一页"),
              h("span", { style: S.muted }, chapters.length ? `${first + 1}–${Math.min(first + pageSize, chapters.length)} / ${chapters.length} 章` : "无匹配章节"),
              h("button", { style: S.button, disabled: first + pageSize >= chapters.length, onClick: () => setBatchPage(batchPage + 1) }, "下一页"),
            ),
            chapters.slice(first, first + pageSize).map((chapter) => h("div", { key: chapter.index, style: { ...S.row, marginTop: 3 } },
              h("span", { style: { ...S.muted, flex: 1 } }, `${chapter.index + 1}. ${chapter.title}`),
              h("span", { style: S.chip(chapter.summary.errors ? "error" : "muted") }, `错误 ${chapter.summary.errors}`),
              h("span", { style: S.chip(chapter.summary.warnings ? "warning" : "muted") }, `警告 ${chapter.summary.warnings}`),
              h("span", { style: S.chip() }, `提示 ${chapter.summary.infos}`),
              chapter.truncated ? h("span", { style: S.muted }, `未列出 ${chapter.omitted} 条`) : null,
            )),
          ) : null,
          report ? h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: S.row },
              h("span", { style: S.chip("error") }, `错误 ${report.summary.errors}`),
              h("span", { style: S.chip("warning") }, `警告 ${report.summary.warnings}`),
              h("span", { style: S.chip() }, `提示 ${report.summary.infos}`),
              h("span", { style: { ...S.muted, marginLeft: "auto" } },
                `列出 ${report.listed} / ${report.summary.total} 条` + (report.truncated ? `，已截断 ${report.omitted} 条` : "")),
            ),
            h("div", { style: { ...S.row, marginTop: 6 } },
              LAYERS.map(([value, label]) => h("button", { key: value || "all", style: S.tab(filter === value), onClick: () => setFilter(value) }, label)),
            ),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("button", { style: S.primary, disabled: busy || !checkText.trim() || !selectedIssues.length, onClick: () => applySelected(false) }, `应用选中（${selectedIssues.length}）`),
              h("button", { style: S.button, disabled: busy || !checkText.trim(), onClick: () => applySelected(true) }, "自动修硬错误"),
              h("button", { style: S.button, disabled: busy, onClick: exportReportNow }, "导出报告"),
            ),
            !checkText.trim() ? h("div", { style: { ...S.muted, marginTop: 5 } }, "路径体检只报告。要应用修改，请粘贴正文后重新体检。") : null,
          ) : null,
          fixedText ? h("div", { style: { ...S.card, marginTop: 8, background: "#eef7f2" } },
            h("div", { style: S.row },
              h("div", { style: { fontWeight: 600, flex: 1 } }, "应用结果"),
              h("span", { style: S.chip(appliedInfo?.invariant?.ok ? "ok" : "error") }, appliedInfo?.invariant?.ok ? "仅标点变更 ✓" : "校验失败"),
            ),
            h("textarea", { style: { ...S.textarea, minHeight: 150, marginTop: 6 }, readOnly: true, value: fixedText }),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("button", { style: S.primary, onClick: copyFixed }, "复制结果"),
              h("button", { style: S.button, onClick: () => { setFixedText(""); setAppliedInfo(null); } }, "关闭"),
            ),
            h("div", { style: { ...S.muted, marginTop: 4 } },
              `已改 ${appliedInfo.applied.length} 处，已应用 ${appliedInfo.appliedCount} 条建议，另有 ${appliedInfo.notApplied} 条未应用。不写书稿文件。`),
            appliedInfo.truncated ? h("div", { style: S.error }, `其中 ${appliedInfo.omitted} 条未列出，请分段重新体检。`) : null,
          ) : null,
          filteredIssues.length ? h("div", { style: { marginTop: 8 } }, filteredIssues.map(renderIssue)) : (report ? h("div", { style: S.muted }, "当前筛选下没有建议。") : null),
        );
      }

      function renderLearn() {
        const locked = profileDetail?.overrides?.lockedRuleIds ?? [];
        return h("div", null,
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 600 } }, "反馈记录"),
            h("div", { style: S.muted }, "采纳/忽略只记录，不自动改指纹；只有“锁定”会改覆盖，且可解锁。"),
            (state?.feedback ?? []).slice(0, 20).map((event, index) => h("div", { key: index, style: { ...S.muted, marginTop: 4 } },
              `${time(event.ts)} · ${event.action} · ${event.ruleId || event.issueId || "—"}`)),
            !state?.feedback?.length ? h("div", { style: S.muted }, "还没有反馈。") : null,
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600 } }, "已锁定规则"),
            locked.length ? locked.map((ruleId) => h("div", { key: ruleId, style: { ...S.row, marginTop: 4 } },
              h("span", { style: S.chip() }, ruleId),
              h("button", { style: S.button, onClick: () => unlockRule(ruleId) }, "解锁"),
            )) : h("div", { style: S.muted }, "没有锁定规则。"),
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600, marginBottom: 4 } }, `指纹版本（${versions.length}）`),
            versions.length ? versions.slice(0, 10).map((revision) => h("div", { key: revision, style: { ...S.row, marginTop: 3 } },
              h("span", { style: S.muted }, `revision ${revision}`),
              h("button", { style: S.button, onClick: () => restore(revision) }, "回滚"),
            )) : h("div", { style: S.muted }, "还没有历史版本；锁定/回滚后会生成快照。"),
          ),
        );
      }

      function renderSettings() {
        const update = (patch) => setChanges((previous) => {
          const values = { ...previous.values };
          const expected = { ...previous.expected };
          for (const [key, value] of Object.entries(patch)) {
            if (JSON.stringify(value) === JSON.stringify(state.settings[key])) {
              delete expected[key];
              delete values[key];
            } else {
              if (!Object.hasOwn(expected, key)) expected[key] = state.settings[key];
              values[key] = value;
            }
          }
          return { values, expected };
        });
        const disabled = new Set(draft.disabledRuleIds ?? []);
        const toggleRule = (ruleId) => {
          const next = new Set(disabled);
          if (next.has(ruleId)) next.delete(ruleId);
          else next.add(ruleId);
          update({ disabledRuleIds: [...next] });
        };
        const ruleToggles = [
          ["R01", "引号体系"], ["R02", "叠用上限"], ["R03", "波浪号"], ["R04", "间隔号"],
          ["A01", "指纹引号"], ["A02", "破折号密度"], ["A03", "对话分号"], ["A04", "指纹叠用"], ["A05", "提示语分布"],
          ["P01", "破折号悬置"], ["P02", "分号串"], ["P03", "结论冒号"],
        ];
        return h("div", null,
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 600, marginBottom: 6 } }, "地域 × 文体"),
            h("div", { style: S.row },
              h("select", { style: { ...S.input, flex: 1 }, value: draft.region, onChange: (event) => update({ region: event.target.value }) },
                h("option", { value: "mainland" }, "大陆简体"),
                h("option", { value: "taiwan" }, "台湾繁体"),
                h("option", { value: "hongkong" }, "香港繁体"),
              ),
              h("select", { style: { ...S.input, flex: 1 }, value: draft.register, onChange: (event) => update({ register: event.target.value }) },
                h("option", { value: "publishing" }, "出版/严肃"),
                h("option", { value: "webnovel" }, "网文/类型"),
                h("option", { value: "lightnovel" }, "轻小说"),
              ),
            ),
            h("div", { style: { ...S.muted, marginTop: 5 } }, "地域决定引号体系；文体决定叠用/波浪号等容忍度。"),
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600, marginBottom: 6 } }, "严格度"),
            h("select", { style: S.input, "aria-label": "默认严格度", value: draft.strictness, onChange: (event) => update({ strictness: event.target.value }) },
              h("option", { value: "conservative" }, "只硬错误"),
              h("option", { value: "balanced" }, "标准（推荐）"),
              h("option", { value: "strict" }, "严格"),
            ),
            h("label", { style: { ...S.row, marginTop: 8 } },
              h("input", { type: "checkbox", checked: draft.patternPack === true, onChange: (event) => update({ patternPack: event.target.checked }) }),
              h("span", null, "启用“模型偏好参考包”（研究参考，不是 AI 判定）"),
            ),
            h("label", { style: { ...S.row, marginTop: 6 } },
              h("input", { type: "checkbox", checked: draft.keepEvidence === true, onChange: (event) => update({ keepEvidence: event.target.checked }) }),
              h("span", null, "保存不超过 80 字的证据片段（仅影响今后生成的数据）"),
            ),
            h("label", { style: { ...S.row, marginTop: 6 } },
              h("input", { type: "checkbox", checked: draft.autoApplySafeHardRules === true, onChange: (event) => update({ autoApplySafeHardRules: event.target.checked }) }),
              h("span", null, "粘贴单章体检后自动预览硬错误修复（不写书稿）"),
            ),
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600, marginBottom: 4 } }, "规则开关（自定义）"),
            h("div", { style: S.muted }, "只影响文体/作者/参考规则；硬错误不可关闭，避免把真错静音。"),
            h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, marginTop: 6 } },
              ruleToggles.map(([ruleId, label]) => h("label", { key: ruleId, style: { ...S.row, gap: 4, fontSize: 11 } },
                h("input", { type: "checkbox", checked: !disabled.has(ruleId), onChange: () => toggleRule(ruleId) }),
                h("span", null, `${ruleId} ${label}`),
              )),
            ),
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600 } }, "数据"),
            h("div", { style: { ...S.muted, marginTop: 4 } }, state?.settings ? `目录：.dsh-novel-punctuation/` : ""),
            h("div", { style: { ...S.muted, marginTop: 4 } }, "删除作品会删来源/证据；指纹需手动删除。所有数据只在本机。"),
            h("button", { style: { ...S.button, marginTop: 6 }, onClick: clearReportEvidence, disabled: busy }, "清除历史体检报告中的原文片段"),
            h("div", { style: { ...S.muted, marginTop: 6 } }, "旧索引可能把段落误当成章名。可预览并将全部来源的章名替换为序号，保留统计。"),
            h("button", { style: { ...S.button, marginTop: 6 }, onClick: cleanIndex, disabled: busy }, "预览并清理章节索引中的标题"),
          ),
          h("div", { style: { ...S.row, marginTop: 8 } },
            h("button", { style: S.primary, onClick: saveSettings, disabled: busy },
              state.settings.recoveryRequired ? "确认恢复并保存设置" : "保存设置"),
            h("button", { style: S.button, onClick: () => setChanges({ values: {}, expected: {} }) }, "还原"),
          ),
        );
      }

      if (!remote) {
        return h("div", { style: S.page },
          h("h2", { style: S.title }, "标点"),
          h("div", { style: S.error }, "面板未连接：remote.punctuationPanel 未注册。请在插件管理器停用/启用本插件，或重开会话。"),
        );
      }

      if (!state) {
        return h("div", { style: S.page }, h("div", { style: S.muted }, busy ? "加载标点面板…" : "没有数据。"));
      }

      return h("div", { style: S.page },
        h("div", { style: S.header },
          h("h2", { style: S.title }, "标点"),
          h("span", { style: S.chip() }, VERSION),
          h("span", { style: { ...S.muted, marginLeft: "auto" } }, activeProfile ? activeProfile.name : "预设模式"),
        ),
        h("div", { style: S.sub }, "从真实语料学标点指纹；写前 brief，写后只改标点、不改字词。"),
        h("div", { style: { ...S.row, marginBottom: 8 } },
          TABS.map(([id, label]) => h("button", { key: id, style: S.tab(tab === id), onClick: () => setTab(id) }, label)),
          h("button", { style: { ...S.button, marginLeft: "auto" }, onClick: () => refresh() }, "刷新"),
        ),
        state.settings.recoveryRequired ? h("div", { style: S.error }, "设置文件损坏或缺失，已暂停保存证据。请在设置页核对后确认恢复。") : null,
        error ? h("div", { style: S.error }, error) : null,
        notice ? h("div", { style: S.notice }, notice) : null,
        tab === "corpus" ? renderCorpus() : null,
        tab === "profile" ? renderProfile() : null,
        tab === "check" ? renderCheck() : null,
        tab === "learn" ? renderLearn() : null,
        tab === "settings" ? renderSettings() : null,
      );
    }

    const TAB_ID = "dsh-novel-punctuation";
    const TAB_KIND = "novel-punctuation";

    function OpenButton({ open }) {
      return h("button", {
        type: "button", onClick: open, title: "打开标点面板",
        style: {
          border: "1px solid var(--dsw-alias-border-l1,#e8e7e0)",
          background: "var(--dsw-alias-bg-l1,#fff)",
          color: "var(--dsw-alias-label-primary,#292f2b)",
          borderRadius: 8, padding: "3px 9px", cursor: "pointer", fontSize: 12,
        },
      }, "标点");
    }

    return {
      inject: ["slots", "remote"],
      async apply(ctx) {
        let remote = null;
        try {
          const dispose = await ctx.remote.$mount(REMOTE);
          remote = ctx.get("remote.punctuationPanel") ?? null;
          if (typeof dispose === "function") ctx.effect(() => () => { try { dispose(); } catch { /* gone */ } });
          if (!remote) console.error("[novel-punctuation] remote.punctuationPanel 未注册");
        } catch (error) { console.error("[novel-punctuation] remote mount 失败", error); }

        const seat = ctx.inject(["sidebarRightTabs", "sidebarRight"], (scoped) => {
          const tabs = scoped.get("sidebarRightTabs");
          const right = scoped.get("sidebarRight");
          if (!tabs || !right) return;
          scoped.effect(() => tabs.register({
            id: TAB_ID, kind: TAB_KIND, priority: "extension", keepMounted: true, title: () => "标点",
            guide: [{ id: TAB_ID, order: 25, title: () => "标点", description: () => "标点指纹、体检与只改标点的修补" }],
          }), "novel-punctuation: tab type");
          scoped.effect(() => scoped.slots.inject("sidebar.right.pane.tab", () => scoped.slots.register(
            { name: "sidebar.right.pane.tab", key: TAB_ID, inject: (sessionId) => ({ sessionId, remote }) }, Panel)), "novel-punctuation: tab body");
          scoped.effect(() => scoped.slots.inject("conversation.session.header.utilities", () => scoped.slots.register(
            { name: "conversation.session.header.utilities", id: "dsh-novel-punctuation-open", order: 39,
              inject: () => ({ open: () => { try { right.openTab(TAB_KIND); } catch (error) { console.error("[novel-punctuation] openTab", error); } } }) }, OpenButton)), "novel-punctuation: header button");
        });
        ctx.effect(() => () => { try { seat?.(); } catch { /* gone */ } });
      },
    };
  },
});
