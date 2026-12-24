window.__ModuleLoader__.load({
  id: "dsh-novel-punctuation",
  factory(require) {
    const React = require("react");
    // DSH may mount a slot inside a form. No panel action should submit it.
    const h = (tag, props, ...children) => React.createElement(tag,
      tag === "button" ? { type: "button", ...props } : props, ...children);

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
        invoke("reviewChapter", [param("options", obj)]),
        invoke("saveSample", [param("options", obj)]),
        invoke("deleteSample", [param("options", obj)]),
        invoke("compareDraft", [param("options", obj)]),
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

    const VERSION = "0.3.0";
    const DRAFT_HINT = "收起右栏可保留输入，关闭标签会清空。";
    const SAMPLE_KINDS = { book: "整段（分对白和叙述）", role: "角色对白", dialogue: "对白", narration: "叙述", thought: "心理描写" };
    const METRICS = {
      commaPerK: "逗号", periodPerK: "句号", enumerationPerK: "顿号", semicolonPerK: "分号",
      colonPerK: "冒号", questionPerK: "问号", exclaimPerK: "叹号", ellipsisPerK: "省略号",
      dashPerK: "破折号", quoteOpenPerK: "开引号", parenPerK: "左括号", bookPerK: "左书名号",
      halfwidthPerK: "半角标点", semicolonDialoguePerK: "对话分号", semicolonNarrationPerK: "叙述分号",
      punctEntropy: "标点多样性", sentenceLengthMedian: "句长中位数", sentenceLengthCV: "句长变异系数",
      commaClauseMedian: "分句长度中位数", commaClauseMad: "分句长度离散度", paragraphLengthMedian: "段长中位数",
      oneLineParagraphRatio: "单句段占比", dialogueCharRatio: "对话字数占比", dialogueTurnRatio: "对话轮次与段落比",
      quoteStyle: "引号类型", ellipsisForm: "省略号形态", dashForm: "破折号形态", stacking: "叠用",
      colonType: "冒号类型", tagPosition: "提示语位置", tagPunct: "提示语标点", insideQuoteFinal: "引语末尾", markBigrams: "常见标点组合",
    };
    const TABS = [
      ["check", "体检"],
      ["corpus", "语料"],
      ["profile", "指纹"],
      ["contrast", "对照"],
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

    const accent = "var(--np-accent)";
    const line = "1px solid var(--np-line)";
    const surface = "var(--dsw-alias-bg-l1,#fff)";
    const field = {
      width: "100%", minWidth: 0, padding: "7px 9px", borderRadius: 8, border: line,
      background: surface, color: "inherit", fontSize: 13, lineHeight: 1.55,
    };
    const button = {
      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, minHeight: 32,
      border: line, background: surface, color: "inherit", borderRadius: 8, padding: "5px 10px",
      fontSize: 12, fontWeight: 500, lineHeight: 1.5,
    };
    const S = {
      page: {
        height: "100%", minHeight: 0, minWidth: 0, display: "flex", flexDirection: "column",
        fontSize: 13, lineHeight: 1.55, color: "var(--dsw-alias-label-primary,#202c2b)", background: surface,
      },
      header: { display: "flex", alignItems: "center", gap: 8, padding: "12px 12px 8px" },
      title: { margin: 0, fontSize: 16, fontWeight: 650, flexShrink: 0 },
      row: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" },
      input: field,
      textarea: { ...field, display: "block", minHeight: 116, lineHeight: 1.75, resize: "vertical", fontSize: 14 },
      button,
      primary: { ...button, background: "#186956", color: "#fff", borderColor: "transparent", fontWeight: 600 },
      quiet: { ...button, background: "transparent", borderColor: "transparent", padding: "4px 6px", color: accent },
      tab: (active) => ({ ...button, background: active ? "var(--np-soft)" : "transparent",
        borderColor: "transparent", fontWeight: active ? 650 : 400, color: active ? accent : "inherit", padding: "4px 6px" }),
      card: { border: line, borderRadius: 12, padding: 12, marginBottom: 10, background: surface },
      chip: (tone = "muted") => ({
        display: "inline-block", borderRadius: 5, padding: "2px 6px", fontSize: 11, fontWeight: 500,
        background: tone === "error" ? "#fbe9e7" : tone === "warning" ? "#fff1d6" : tone === "ok" ? "#ddf3e9" : "var(--np-subtle)",
        color: tone === "error" ? "#9d342b" : tone === "warning" ? "#844607" : tone === "ok" ? "#145943" : "inherit",
      }),
      error: { color: "#91281e", background: "#fdecea", padding: "7px 12px", fontSize: 12 },
      notice: { color: accent, background: "var(--np-soft)", padding: "7px 12px", fontSize: 12 },
      muted: { fontSize: 12, color: "var(--np-muted)" },
      issue: (selected) => ({
        border: selected ? "1px solid " + accent : line, borderRadius: 10, padding: 10,
        marginBottom: 8, background: selected ? "var(--np-soft)" : surface,
      }),
    };

    const panelCss = `
      .np-panel {
        --np-muted:color-mix(in srgb,currentColor 73%,var(--dsw-alias-bg-l1,#fff));
        --np-accent:color-mix(in srgb,#199779 55%,currentColor);
        --np-soft:color-mix(in srgb,#199779 10%,var(--dsw-alias-bg-l1,#fff));
        --np-subtle:color-mix(in srgb,currentColor 5%,var(--dsw-alias-bg-l1,#fff));
        --np-line:color-mix(in srgb,currentColor 15%,var(--dsw-alias-bg-l1,#fff));
        overflow-wrap:anywhere; font-variant-numeric:tabular-nums;
      }
      .np-panel,.np-panel * {box-sizing:border-box}
      .np-panel :where(div,span,input,select,button,label) {min-width:0;max-width:100%}
      .np-panel :is(input,textarea,button,select) {font-family:inherit}
      .np-panel :is(button,select,summary,input[type=checkbox]),.np-panel label:has(input:enabled) {cursor:pointer}
      .np-panel :is(button,input,select):disabled {cursor:not-allowed;opacity:.51}
      .np-panel input[type=checkbox] {width:16px;height:16px;margin:0;accent-color:#186956;flex-shrink:0}
      .np-panel label {min-height:30px}
      .np-panel label>span {flex:1}
      .np-panel button:enabled:hover {box-shadow:inset 0 0 0 40px #719d8e25}
      .np-panel button:enabled:active {transform:translateY(1px)}
      .np-panel :focus-visible {outline:2px solid #329a80;outline-offset:2px}
      .np-panel [role=tab] {display:flex;align-items:center;justify-content:center;border:none;
        background:transparent;color:inherit;font-size:13px;line-height:20px;padding:7px 0;border-bottom:2px solid transparent}
      .np-panel [role=tab][aria-selected=true] {border-color:var(--np-accent);color:var(--np-accent);font-weight:650}
      .np-panel summary {padding:5px 0;color:var(--np-accent)}
      .np-panel :is(textarea,input,select) {user-select:text}
      .np-panel .np-scroll {min-height:0;overflow:auto;overscroll-behavior:contain;padding:12px 12px 24px;scroll-padding:12px}
      .np-panel .np-actions {display:grid;grid-template-columns:1.4fr 1fr;gap:7px;margin-top:10px}
      .np-panel .np-actions button {font-size:13px!important;min-height:36px!important;padding-inline:4px!important}
      .np-panel .np-tools {position:sticky;bottom:-24px;background:var(--dsw-alias-bg-l1,#fff);
        padding:9px 0 12px;border-top:1px solid var(--np-line);margin-bottom:-24px;z-index:1}
      .np-panel .np-log {max-height:22%;overflow:auto;flex-shrink:0}
      .np-panel .np-scroll:has(.np-tools) {scroll-padding-bottom:116px}
    `;

    function mark(size) {
      return h("svg", { viewBox: "0 0 32 32", width: size, height: size, "aria-hidden": true, style: { flexShrink: 0 } },
        h("rect", { width: 32, height: 32, rx: 9, fill: "#186956" }),
        h("path", { fill: "#fff", d: "M10 8a5 5 0 0 1 5 5c0 4-3 8-8 11l-1.4-2c2-1.4 4-3 4.6-4.3A4.9 4.9 0 1 1 10 8" }),
        h("circle", { cx: 20, cy: 21, r: 1.8, fill: "#fff" }),
        h("circle", { cx: 25, cy: 21, r: 1.8, fill: "#fff" }),
        h("circle", { cx: 20, cy: 15, r: 1.8, fill: "#f8be65" }));
    }

    function icon(d) {
      return h("svg", { viewBox: "0 0 24 24", width: 16, height: 16, "aria-hidden": true,
        fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
        h("path", { d }));
    }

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
    function metricValue(key, value) {
      if (key === "quoteStyle") return ({ curly: "弯引号", corner: "直角引号", "curly-single": "单弯引号",
        "corner-double": "双直角引号", "ascii-double": "半角双引号" })[value] || value || "—";
      if (key === "tagPosition") return ({ before: "前置", middle: "中间", after: "后置" })[value] || value || "—";
      if (key.endsWith("Ratio") && typeof value === "number") return fmt(value * 100) + "%";
      return fmt(value) || "—";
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
      const [tab, setTab] = React.useState("check");
      const scroll = React.useRef(null);
      const draftArea = React.useRef(null);
      const resultBox = React.useRef(null);
      const previewBox = React.useRef(null);
      const [brief, setBrief] = React.useState("");
      const [ignored, setIgnored] = React.useState([]);
      const [checkFile, setCheckFile] = React.useState(false);
      const [importFile, setImportFile] = React.useState(false);
      const [profileName, setProfileName] = React.useState("");
      const [sampleId, setSampleId] = React.useState("");
      const [sampleKind, setSampleKind] = React.useState("book");
      const [sampleName, setSampleName] = React.useState("");
      const [reference, setReference] = React.useState("");
      const [addition, setAddition] = React.useState("");
      const [continuation, setContinuation] = React.useState("");
      const [contrast, setContrast] = React.useState(null);
      const sample = state?.samples?.find((s) => s.id === sampleId);
      const continuationArea = React.useRef(null);
      const contrastResults = React.useRef(null);
      const [pending, setPending] = React.useState(0);
      const busy = pending > 0;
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
      const [chapterReview, setChapterReview] = React.useState(null);
      const reviews = React.useRef(new Map());
      const listScroll = React.useRef(0);
      const [previewGroup, setPreviewGroup] = React.useState([]);
      const [batchPage, setBatchPage] = React.useState(0);
      const [onlyProblems, setOnlyProblems] = React.useState(false);
      const [pasteText, setPasteText] = React.useState("");
      const [importPath, setImportPath] = React.useState("");
      const [importTitle, setImportTitle] = React.useState("");
      const [checkText, setCheckText] = React.useState("");
      const [checkPath, setCheckPath] = React.useState("");
      const reviewText = chapterReview?.text ?? checkText;
      const fileOnly = checkFile && !chapterReview;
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
        setPending((n) => n + 1); setError("");
        if (options.clearNotice !== false) setNotice("");
        try { return await fn(); }
        catch (err) {
          if (options.generation == null || options.generation === checkGeneration.current) setError(err?.message || String(err));
          return null;
        }
        finally { setPending((n) => n - 1); }
      }, []);

      const refresh = React.useCallback(async () => {
        const ticket = ++refreshVersion.current;
        const value = await run(() => call("getState", null, true), { clearNotice: false });
        if (!value || ticket !== refreshVersion.current) return;
        setState(value);
        setSampleId((id) => value.samples?.some((item) => item.id === id) ? id : "");
        setCompareB((id) => value.profiles?.some((p) => p.profileId === id) ? id : "");
        setCompareRows(null);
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
        setChapterReview(null);
        setPreviewGroup([]);
        reviews.current.clear();
        setIgnored([]);
        setBatchPage(0);
        setOnlyProblems(false);
        setIssues([]);
        setSelectedIssues([]);
        setFixedText("");
        setAppliedInfo(null);
        setFilter("");
      }, []);

      const policyKey = JSON.stringify([state?.settings?.region, state?.settings?.register, mode,
        state?.settings?.patternPack, state?.settings?.disabledRuleIds, state?.settings?.keepEvidence,
        state?.settings?.evidenceMaxCodePoints]);
      React.useEffect(() => {
        resetCheck();
        setBrief("");
        setCompareRows(null);
        setCompareB("");
        return () => { checkGeneration.current++; };
      }, [resetCheck, selectedProfile, profileMode, activeProfile?.revision, policyKey]);

      function switchTab(next) {
        if (next !== tab) {
          setTab(next);
          setError("");
          setNotice("");
        }
        if (scroll.current) scroll.current.scrollTop = 0;
      }

      function changeComparison(setter, value) {
        setContrast(null);
        setNotice("");
        setError("");
        setter(value);
      }

      React.useEffect(() => {
        setContrast(null);
        setAddition("");
      }, [sampleId, sample?.revision]);

      function sendToComparison(field) {
        const el = draftArea.current;
        if (!el || fileOnly) return;
        // Textarea selections use LF even for TXT files with CRLF. Keep raw chapter offsets for apply.
        const part = el.selectionEnd > el.selectionStart ? el.value.slice(el.selectionStart, el.selectionEnd) : el.value;
        if (!part.trim()) { setError("请先选择有文字的段落。"); return; }
        const previous = field === "reference" ? reference : continuation;
        if (previous && previous !== part && !window.confirm("替换对照页已有的" + (field === "reference" ? "定稿" : "续写") + "输入？")) return;
        if (field === "reference") { setSampleId(""); setReference(part); }
        else setContinuation(part);
        setContrast(null);
        switchTab("contrast");
        setNotice((part === el.value ? "已带入全文" : "已带入选区") + "，请核对样本类型。");
      }

      async function learnSample() {
        const value = await run(() => call("saveSample", sample
          ? { id: sample.id, revision: sample.revision, kind: sample.kind, text: addition }
          : { name: sampleName.trim(), kind: sampleKind, text: reference }));
        if (!value) return;
        setSampleId(value.id);
        setSampleName("");
        setAddition("");
        setContrast(null);
        setNotice(`已学习「${value.name}」 · ${value.chars} 字，共 ${value.revision} 份。`);
        await refresh();
      }

      async function removeSample() {
        if (!sample || !window.confirm(`删除「${sample.name}」的 ${sample.revision} 份样本统计？此操作不可撤销，原稿和作品指纹不变。`)) return;
        const result = await run(() => call("deleteSample", { id: sample.id, revision: sample.revision, confirmed: true }));
        if (result) { setSampleId(""); setContrast(null); setNotice("已删除样本。"); await refresh(); }
      }

      async function compareDraft() {
        setContrast(null);
        const result = await run(() => call("compareDraft", sample
          ? { id: sample.id, revision: sample.revision, text: continuation }
          : { reference, kind: sampleKind, text: continuation }));
        if (result) setContrast(result);
      }

      React.useEffect(() => {
        if (contrast) contrastResults.current?.scrollIntoView?.({ block: "start" });
      }, [contrast]);

      function changeInput(setter, value) {
        resetCheck();
        setError("");
        setNotice("");
        setter(value);
      }

      async function importNow() {
        const text = importFile ? "" : pasteText.trim();
        const path = importFile ? importPath.trim() : "";
        if (!text && !path) { setError("请粘贴正文或填写工作区文件路径。"); return; }
        const value = await run(() => call("importSource", {
          text: text || undefined,
          path: text ? undefined : path,
          title: importTitle.trim() || undefined,
          workId: selectedWork || undefined,
        }));
        if (!value) return;
        setNotice(`已导入《${value.title}》：${value.chars} 字 / ${value.chapters} 章；${value.warnings?.length ? value.warnings.join("；") : "无警告"}`);
        if (importFile) setImportPath(""); else setPasteText("");
        setImportTitle("");
        setSelectedWork("");
        await refresh();
      }

      async function removeSource(work, source) {
        if (!window.confirm(`从《${work.title}》移除来源「${source.title}」？该来源的统计和证据会被删除，已有指纹不变。`)) return;
        const value = await run(() => call("deleteSource", { workId: work.workId, sourceId: source.sourceId }));
        if (value) { setNotice("已移除来源。"); await refresh(); }
      }

      async function buildProfile(work) {
        if (work && !work.sourceIds?.length) { setError("这本作品还没有来源。"); return; }
        const value = await run(() => call("buildProfile", {
          name: work ? work.title : profileName.trim() || "我的标点指纹",
          sourceIds: work?.sourceIds,
        }));
        if (!value) return;
        switchTab("profile");
        if (!work) setProfileName("");
        setNotice(`已建立指纹「${value.profile.name}」 · ${QUALITY_LABEL[value.quality] || value.quality}`);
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
        const text = checkFile || !checkText.trim() ? "" : checkText;
        const path = checkFile ? checkPath.trim() : "";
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
        if (!selectedProfile || !compareB || compareB === selectedProfile) { setError("选两个指纹再对比。"); return; }
        setCompareRows(null);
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

      function chapterSource(row) {
        return { reportId: row.reportId, index: row.index, ...(checkFile ? { path: checkPath.trim() } : { text: checkText }) };
      }

      async function openChapter(row) {
        const generation = checkGeneration.current;
        listScroll.current = scroll.current?.scrollTop ?? 0;
        const value = await run(() => call("reviewChapter", chapterSource(row)), { generation });
        if (!value || generation !== checkGeneration.current) return;
        const previous = reviews.current.get(row.reportId);
        invalidatePreview();
        setChapterReview({ row, text: value.text });
        setReport(value.report);
        setIssues(value.report.issues);
        setSelectedIssues(previous?.selected ?? []);
        setIgnored(previous?.ignored ?? []);
        setFilter("");
        if (scroll.current) scroll.current.scrollTop = 0;
      }

      function backToBook() {
        reviews.current.set(report.reportId, { selected: selectedIssues, ignored });
        invalidatePreview();
        setChapterReview(null);
        setReport(null);
        setIssues([]);
        setSelectedIssues([]);
        setIgnored([]);
        setFilter("");
      }

      async function applySelected(auto, target = report, nextIds) {
        if (!target) { setError("先做一次体检。"); return; }
        if (fileOnly || !reviewText.trim()) { setError("请先载入本章或粘贴正文。"); return; }
        // An explicit skip must survive a subsequent automatic preview.
        const ids = auto ? target.issues.filter(canAutoFix).map((issue) => issue.issueId) : nextIds ?? selectedIssues;
        if (nextIds && !ids.length) {
          setSelectedIssues([]);
          setFixedText(reviewText);
          setAppliedInfo({ applied: [], appliedCount: 0, notApplied: target.summary.total,
            truncated: target.truncated, omitted: target.omitted, invariant: { ok: true } });
          setError(""); setNotice("");
          return;
        }
        if (!ids.length) { setError("暂无可预览的标点建议。"); return; }
        const generation = checkGeneration.current;
        const value = await run(() => call("apply", {
          text: reviewText,
          chapterPath: checkFile && chapterReview ? checkPath.trim() : undefined,
          reportId: target.reportId,
          issueIds: auto && !ignored.length ? undefined : ids,
          auto: auto && !ignored.length,
        }), { generation });
        if (generation !== checkGeneration.current) return;
        if (!value) { discardPreview(); return; }
        if (!nextIds) setPreviewGroup(value.appliedIssueIds);
        setSelectedIssues(value.appliedIssueIds);
        setFixedText(value.text);
        setAppliedInfo(value);
        setNotice("");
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

      // Drop unverified output without clearing the validation error or the author's selections.
      function discardPreview() {
        checkGeneration.current++;
        setPreviewGroup([]);
        setFixedText("");
        setAppliedInfo(null);
      }

      function invalidatePreview() {
        discardPreview();
        setNotice("");
        setError("");
      }

      function toggleIssue(issueId) {
        invalidatePreview();
        setSelectedIssues((current) => current.includes(issueId) ? current.filter((id) => id !== issueId) : [...current, issueId]);
      }

      async function ignoreOnce(issue) {
        const generation = checkGeneration.current;
        const value = await run(() => call("feedback", { action: "ignore", profileId: report.profileId,
          ruleId: issue.ruleId, issueId: issue.issueId }), { generation });
        if (!value || generation !== checkGeneration.current) return;
        invalidatePreview();
        setIgnored((ids) => [...ids, issue.issueId]);
        setSelectedIssues((ids) => ids.filter((id) => id !== issue.issueId));
        setNotice("本次预览将跳过这条建议，原报告保留。");
        await refresh();
      }

      function canAutoFix(issue) {
        return issue.layer === "hard" && issue.fixability === "auto" && issue.edits?.length && !ignored.includes(issue.issueId);
      }

      async function copyText(text, what) {
        if (!text) return;
        setNotice("");
        setError("");
        try {
          await navigator.clipboard.writeText(text);
          setNotice(what + "已复制。");
        } catch {
          setError("无法访问剪贴板，请手动选中并复制。");
        }
      }

      async function copyPreview() {
        if (checkFile && chapterReview) {
          const generation = checkGeneration.current;
          const valid = await run(() => call("reviewChapter", chapterSource(chapterReview.row)), { generation });
          if (generation !== checkGeneration.current) return;
          if (!valid) { discardPreview(); return; }
        }
        return copyText(fixedText, "结果");
      }

      function locate({ startUtf16, endUtf16 }, el = draftArea.current) {
        if (!el || (fileOnly && el === draftArea.current)) return;
        el.focus({ preventScroll: true });
        const offset = (index) => el === draftArea.current && chapterReview && reviewText.includes("\r")
          ? reviewText.slice(0, index).replace(/\r\n/g, "\n").length : index;
        el.setSelectionRange(offset(startUtf16), offset(endUtf16));
        el.scrollIntoView?.({ block: "center" });
      }

      React.useEffect(() => {
        if (fixedText) {
          if (!previewBox.current?.querySelector("details[open]")) previewBox.current?.scrollIntoView?.({ block: "nearest" });
        }
        else if (batchResult && !chapterReview && reviews.current.size && scroll.current) {
          scroll.current.scrollTop = listScroll.current;
        } else if (!chapterReview && (report || batchResult)) resultBox.current?.scrollIntoView?.({ block: "nearest" });
      }, [fixedText, report, batchResult, chapterReview]);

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

      const filteredIssues = issues.filter((issue) => filter === "ignored" ? ignored.includes(issue.issueId)
        : !ignored.includes(issue.issueId) && (!filter || issue.layer === filter));

      function sourcePicker(file, change) {
        return h("div", { style: { ...S.row, gap: 2, marginBottom: 8 }, role: "group", "aria-label": "输入来源" },
          ["粘贴正文", "工作区文件"].map((label, i) => h("button", { key: label, style: S.tab(file === !!i),
            "aria-pressed": file === !!i, onClick: () => { if (file !== !!i) change(!!i); } }, label)));
      }

      function renderCorpus() {
        return h("div", null,
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 600, marginBottom: 6 } }, "导入语料"),
            h("select", { style: { ...S.input, width: "100%", marginBottom: 6 }, "aria-label": "导入目标",
              value: selectedWork, disabled: busy, onChange: (event) => setSelectedWork(event.target.value) },
              h("option", { value: "" }, "新建作品"),
              (state?.works ?? []).map((work) => h("option", { key: work.workId, value: work.workId }, `追加到《${work.title}》`)),
            ),
            sourcePicker(importFile, (value) => { setImportFile(value); setNotice(""); setError(""); }),
            importFile ? h("input", { style: S.input, disabled: busy, "aria-label": "语料文件路径",
              placeholder: "工作区路径（TXT / MD / DOCX / EPUB）", value: importPath, onChange: (event) => setImportPath(event.target.value) })
            : h("textarea", { style: S.textarea, disabled: busy, "aria-label": "语料正文",
              placeholder: "粘贴能代表你写法的片段", value: pasteText, onChange: (event) => setPasteText(event.target.value) }),
            h("div", { style: { ...S.row, marginTop: 8 } },
              h("input", { style: { ...S.input, flex: 1 }, disabled: busy, "aria-label": "语料标题", placeholder: "标题（可选）", value: importTitle, onChange: (event) => setImportTitle(event.target.value) }),
              h("button", { style: S.primary, disabled: busy || !(importFile ? importPath : pasteText).trim(), onClick: importNow },
                selectedWork ? "追加来源" : "导入"),
            ),
            h("div", { style: { ...S.muted, marginTop: 8 } }, state.settings.keepEvidence
              ? "本地保存统计、索引和每条最多 80 字的证据。" : "证据已关闭。仅保存统计、摘要哈希和章节序号。",
              pasteText ? DRAFT_HINT : null),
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
              h("button", { style: S.button, disabled: busy || !work.sourceIds?.length, onClick: () => buildProfile(work) }, "仅用本书建指纹"),
              h("button", { style: { ...S.quiet, marginLeft: "auto", color: "inherit" }, disabled: busy, onClick: () => deleteWork(work) }, "删除"),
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
        return h("select", { "aria-label": "体检指纹", style: { ...S.input, flex: 1 }, value: profileChoice, disabled: busy,
          onChange: (event) => changeInput(setSelectedProfile, event.target.value) },
          h("option", { value: "@default" }, state.activeProfile ? "默认 · " + state.activeProfile.name : "默认 · 地域与文体预设"),
          h("option", { value: "" }, "仅地域与文体预设"),
          state.profiles.map((p) => h("option", { key: p.profileId, value: p.profileId }, p.name + " · " + (QUALITY_LABEL[p.quality] || p.quality))),
        );
      }

      function renderProfile() {
        const detail = profileDetail;
        return h("div", null,
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 650, marginBottom: 8 } }, "写前简报"),
            profilePicker(),
            h("div", { style: { ...S.row, marginTop: 8 } },
              h("button", { style: S.primary, disabled: busy, onClick: async () => {
                const value = await run(() => call("brief", target));
                if (value) setBrief(value.text);
              } }, "生成写前简报"),
              brief ? h("button", { style: S.button, onClick: () => copyText(brief, "简报") }, "复制简报") : null,
              h("button", { style: S.quiet, onClick: () => switchTab("check") }, "去体检")),
            brief ? h("div", { style: { whiteSpace: "pre-wrap", userSelect: "text", marginTop: 10, lineHeight: 1.75 } }, brief)
              : h("div", { style: { ...S.muted, marginTop: 6 } }, "可复制给写作助手，包含标点偏好和样本说明。")),
          state.works.length ? h("details", { style: S.card },
            h("summary", null, "合并全部作品建立指纹"),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("input", { style: { ...S.input, flex: 1 }, disabled: busy, "aria-label": "新指纹名",
                placeholder: "指纹名（可选）", value: profileName, onChange: (e) => setProfileName(e.target.value) }),
              h("button", { style: S.button, disabled: busy, onClick: () => buildProfile() }, "用全部语料建指纹")))
          : h("button", { style: S.quiet, onClick: () => switchTab("corpus") }, "导入语料，学习自己的写法"),
          activeProfile ? h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: S.row },
              h("div", { style: { fontWeight: 600, flex: 1 } }, activeProfile.name),
              h("span", { style: S.chip(activeProfile.quality === "strong" || activeProfile.quality === "usable" ? "ok" : "warning") }, QUALITY_LABEL[activeProfile.quality] || activeProfile.quality),
              h("span", { style: S.chip() }, `${activeProfile.eligibleCodePoints} 字`),
            ),
            h("div", { style: { ...S.muted, marginTop: 4 } }, `版本 ${activeProfile.revision} · ${activeProfile.chunkCount} 个章节块 · 更新 ${time(activeProfile.updatedAt)}`),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("button", { style: S.button, disabled: busy, onClick: () => deleteProfile(activeProfile) }, "删除指纹"),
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
              h("select", { style: { ...S.input, flex: 1 }, "aria-label": "对比指纹", disabled: busy, value: compareB, onChange: (event) => {
                setCompareB(event.target.value); setCompareRows(null); setNotice("");
              } },
                h("option", { value: "" }, "选择另一个指纹"),
                (state?.profiles ?? []).filter((profile) => profile.profileId !== selectedProfile).map((profile) => h("option", { key: profile.profileId, value: profile.profileId }, profile.name)),
              ),
              h("button", { style: S.button, disabled: busy || !compareB, onClick: compareNow }, "对比"),
              h("button", { style: S.button, disabled: busy, onClick: exportProfileNow }, "导出 JSON"),
            ) : null,
            activeProfile && compareB && compareRows ? h("div", { style: { marginTop: 8 } },
              h("div", { style: S.muted }, `${activeProfile.name} → ${state.profiles.find((p) => p.profileId === compareB)?.name || "对比指纹"}`),
              compareRows.map((row) => h("div", { key: row.key, style: { ...S.row, padding: "5px 0", borderBottom: line } },
                h("span", { style: S.muted }, (METRICS[row.key] || row.key) + (row.key.endsWith("PerK") ? " / 千字" : "")),
                h("span", { style: { marginLeft: "auto", color: row.left !== row.right ? accent : "inherit" } },
                  metricValue(row.key, row.left), " → ", metricValue(row.key, row.right)))),
            ) : null,
            h("details", { style: { marginTop: 6 } },
              h("summary", { style: { cursor: "pointer", fontSize: 12 } }, "导入指纹 JSON（只含统计，不含原文）"),
              h("textarea", { style: { ...S.textarea, minHeight: 80, marginTop: 5 }, disabled: busy, "aria-label": "指纹 JSON", placeholder: "粘贴导出的指纹 JSON", value: importJson, onChange: (event) => setImportJson(event.target.value) }),
              h("button", { style: { ...S.button, marginTop: 5 }, onClick: importProfileNow, disabled: busy || !importJson.trim() }, "导入"),
            ),
          ),
        );
      }

      function evidenceText(issue) {
        const quote = issue.evidence.quote;
        if (fileOnly) return quote;
        // Highlight only the exact supplied evidence. Never reconstruct a disabled or shortened quote.
        const start = Math.max(0, issue.startUtf16 - 18);
        const at = issue.startUtf16 - start;
        const end = Math.min(quote.length, issue.endUtf16 - start);
        if (at >= end || !reviewText.startsWith(quote, start)) return quote;
        return h(React.Fragment, null, quote.slice(0, at),
          h("mark", { style: { color: "#712e14", background: "#ffdb9d", borderRadius: 3, padding: "0 2px" } },
            quote.slice(at, end)), quote.slice(end));
      }

      function renderIssue(issue) {
        const tone = issue.severity === "error" ? "error" : issue.severity === "warning" ? "warning" : "muted";
        const checked = selectedIssues.includes(issue.issueId);
        const skipped = ignored.includes(issue.issueId);
        const editable = !fileOnly && !!issue.edits?.length && !skipped;
        return h("div", { key: issue.issueId, style: S.issue(checked) },
          h(editable ? "label" : "div", { style: { display: "block" } },
            h("div", { style: S.row },
              editable ? h("input", { type: "checkbox", "aria-label": "选择建议 " + issue.issueId,
                disabled: busy, checked, onChange: () => toggleIssue(issue.issueId) }) : null,
              h("span", { style: S.chip(tone) }, SEVERITY_LABEL[issue.severity] || issue.severity),
              h("span", { style: S.muted }, LAYER_LABEL[issue.layer] || issue.layer),
              h("span", { style: { ...S.muted, marginLeft: "auto" }, title: "按体检文本的 UTF-16 位置计数，从 1 开始" },
                "位置 " + (issue.startUtf16 + 1) + " · " + issue.ruleId),
            ),
            h("div", { style: { marginTop: 5, fontSize: 15, fontWeight: 600 } },
              issue.actual || "（空）", " → ", h("span", { style: { color: accent } }, issue.suggestion || "保留")),
            h("div", { style: { ...S.muted, marginTop: 3 } }, issue.explanation)),
          issue.evidence?.quote ? h("div", { style: { marginTop: 6, userSelect: "text", paddingLeft: 8, borderLeft: "2px solid var(--np-line)" } }, evidenceText(issue)) : null,
          h("div", { style: { ...S.row, marginTop: 4 } },
            !fileOnly ? h("button", { style: S.quiet, onClick: () => locate(issue) }, "定位原文") : null,
            skipped ? h("button", { style: S.quiet, disabled: busy, onClick: () => {
              invalidatePreview();
              setIgnored(ignored.filter((id) => id !== issue.issueId));
              if (ignored.length === 1) setFilter("");
              setNotice("已恢复显示，之前的反馈记录保留。");
            } }, "恢复显示")
            : h("button", { style: S.quiet, disabled: busy, onClick: () => ignoreOnce(issue) }, "本次忽略"),
            !skipped && report.profileId && issue.layer !== "hard" ? h("button", {
              style: S.button, disabled: busy, onClick: () => lockRule(issue),
            }, "锁定此类（不再提示）") : null),
        );
      }

      function renderChanges() {
        function context(edit, after) {
          const { startUtf16: start, endUtf16: end } = edit;
          const left = Array.from(reviewText.slice(Math.max(0, start - 24), start)).slice(-9).join("");
          const right = Array.from(reviewText.slice(end, end + 24)).slice(0, 9).join("");
          return h("div", { style: { marginTop: 4, whiteSpace: "pre-wrap", userSelect: "text" } },
            h("span", { style: S.muted }, after ? "改后　" : "原文　"), left,
            h("mark", { style: { color: after ? "#145943" : "#91281e", background: after ? "#c6efde" : "#fde0dd",
              padding: "0 3px", borderRadius: 3 } }, (after ? edit.after : edit.expectedBefore) || "∅"), right);
        }
        return h("details", { style: { marginTop: 6 } },
          h("summary", null, `前后对照与撤销（${previewGroup.length}）`),
          issues.filter((issue) => previewGroup.includes(issue.issueId)).map((issue) => {
            const active = selectedIssues.includes(issue.issueId);
            const next = active ? selectedIssues.filter((id) => id !== issue.issueId) : [...selectedIssues, issue.issueId];
            return h("div", { key: issue.issueId, style: { borderTop: line, padding: "8px 0" } },
              h("div", { style: S.row },
                h("span", { style: { ...S.muted, flex: 1 } }, `位置 ${issue.startUtf16 + 1} · ${active ? "已应用" : "已撤销"}`),
                h("button", { style: S.button, disabled: busy, onClick: () => applySelected(false, report, next) },
                  active ? "撤销此条" : "恢复此条")),
              issue.edits.map((edit) => h("div", { key: edit.editId }, context(edit, false),
                active ? context(edit, true) : null)));
          }));
      }

      function renderComparisonGroup(group) {
        const { baseChars, draftChars, rows, label, sparse } = group;
        const highlights = rows.filter((row) => row.notable).slice(0, 3);
        function rowView(row) {
          return h("div", { key: row.key, style: { borderTop: line, padding: "9px 0" } },
            h("div", { style: S.row }, h("strong", { style: { flex: 1 } }, row.label),
              h("span", null, `${row.base} → ${row.current}`),
              h("span", { style: S.chip(row.notable ? "warning" : "muted") }, (row.delta > 0 ? "+" : "") + row.delta)),
            h("div", { style: S.muted }, `次数 ${row.before} → ${row.after}`, row.notable ? " · " + row.hint : ""),
            row.marks.length ? h("div", { style: S.row }, h("span", { style: S.muted }, "续写位置"),
              row.marks.map((pos) => h("button", { key: pos.startUtf16, style: S.quiet,
                title: "在续写中定位" + row.label, onClick: () => locate(pos, continuationArea.current) },
              String(pos.startUtf16 + 1)))) : null);
        }
        return h("div", { key: group.key, style: S.card },
          h("div", { style: S.row }, h("strong", null, label), h("span", { style: S.muted }, `定稿 ${baseChars} 字 → 续写 ${draftChars} 字`)),
          !baseChars || !draftChars ? h("div", { style: S.muted }, "缺少可比较的段落，暂不判断。")
          : h(React.Fragment, null,
            sparse ? h("div", { style: S.muted }, "一侧不足 100 字，仅展示数据，不判断偏离。")
              : !highlights.length ? h("div", { style: S.muted }, "没有达到提示条件的差异。") : null,
            highlights.map(rowView),
            h("details", null, h("summary", null, "其余标点与位置"),
              rows.filter((row) => !highlights.includes(row)).map(rowView))));
      }

      function renderContrast() {
        const kind = sample?.kind ?? sampleKind;
        const help = {
          role: "每次只放同一角色的台词。含中文引号时只统计引语，无引号时按所选纯台词统计。请手动确认说话人。",
          dialogue: "有中文引号时只取引语。纯对白可直接粘贴。",
          narration: "只统计中文引号外的叙述，请单独选出心理描写。",
          thought: "请只放作者确认的心理描写，包括内心独白。不会自动猜测人物或段落。",
          book: "自动分开中文引语和引号外的文字。心理描写、指定角色请另选范围。",
        }[kind];
        return h("div", null,
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 650, marginBottom: 8 } }, "人工定稿"),
            h("select", { style: S.input, "aria-label": "对照基准", disabled: busy, value: sampleId,
              onChange: (e) => changeComparison(setSampleId, e.target.value) },
              h("option", { value: "" }, "本次输入定稿"),
              (state.samples ?? []).map((s) => h("option", { key: s.id, value: s.id }, s.name + " · " + SAMPLE_KINDS[s.kind]))),
            !sample ? h("select", { style: { ...S.input, marginTop: 7 }, "aria-label": "样本类型", disabled: busy,
              value: kind, onChange: (e) => changeComparison(setSampleKind, e.target.value) },
              Object.entries(SAMPLE_KINDS).map(([id, label]) => h("option", { value: id, key: id }, label))) : null,
            h("div", { style: { ...S.muted, margin: "7px 0" } }, help),
            sample ? h(React.Fragment, null,
              h("div", null, `${sample.chars} 字 · ${sample.revision} 份 · 跳过 ${sample.skipped} 个不确定段落`),
              h("details", { key: sample.id }, h("summary", null, "查看标点习惯与简报"),
                h("div", { style: { whiteSpace: "pre-wrap", userSelect: "text" } }, sample.brief),
                h("button", { style: S.button, onClick: () => copyText(sample.brief, "样本简报") }, "复制样本简报")),
              h("details", { key: "edit-" + sample.id }, h("summary", null, "追加或删除样本"),
                h("textarea", { style: S.textarea, "aria-label": "追加样本正文", placeholder: "同一类型的新片段", value: addition,
                  disabled: busy, onChange: (e) => setAddition(e.target.value) }),
                h("div", { style: { ...S.row, marginTop: 6 } },
                  h("button", { style: S.button, disabled: busy || !addition.trim(), onClick: learnSample }, "追加学习"),
                  h("button", { style: S.quiet, disabled: busy, onClick: removeSample }, "删除样本"))))
            : h(React.Fragment, null,
              h("textarea", { style: S.textarea, disabled: busy, value: reference, "aria-label": "人工定稿",
                placeholder: "粘贴已定稿的章节或选段", onChange: (e) => changeComparison(setReference, e.target.value) }),
              h("details", null, h("summary", null, "保存为独立样本"),
                h("div", { style: S.muted }, "仅存名称、统计和去重摘要。不会更改作品指纹。"),
                h("div", { style: { ...S.row, marginTop: 6 } },
                  h("input", { style: { ...S.input, flex: 1 }, "aria-label": "样本名称", placeholder: kind === "role" ? "书名 · 角色名" : "书名 · 场景",
                    disabled: busy, value: sampleName, onChange: (e) => setSampleName(e.target.value) }),
                  h("button", { style: S.button, disabled: busy || !sampleName.trim() || !reference.trim(), onClick: learnSample }, "保存样本"))))),
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 650, marginBottom: 8 } }, "AI 续写"),
            h("textarea", { style: S.textarea, ref: continuationArea, disabled: busy, value: continuation, "aria-label": "AI 续写",
              placeholder: "粘贴相同类型的续写片段", onChange: (e) => changeComparison(setContinuation, e.target.value) }),
            h("div", { style: { ...S.muted, margin: "7px 0" } }, "本地计算，临时对照不存稿、不写报告。"),
            h("button", { style: { ...S.primary, width: "100%" }, onClick: compareDraft,
              disabled: busy || !continuation.trim() || (!sample && !reference.trim()) }, "对照标点习惯")),
          contrast ? h("div", { ref: contrastResults },
            h("div", { style: { ...S.muted, marginBottom: 8 } },
              `${contrast.referenceName} → AI 续写 · 每千字次数。定稿与续写分别跳过 ${contrast.skipped.join("、")} 个不确定段落。`,
              h("details", null, h("summary", null, "如何看差异"),
                "两边各满 100 字，某侧至少 3 次，每千字相差至少 1 次且达到定稿频率的 40% 才提示。各组优先展示差异最大的三项。位置最多显示前五处。仅供创作参考。")),
            contrast.groups.map(renderComparisonGroup)) : null);
      }

      function renderCheck() {
        const result = batchResult ?? report;
        const profile = state.profiles.find((p) => p.profileId === result?.profileId);
        const chapters = (batchResult?.chapters ?? []).filter((chapter) => !onlyProblems || chapter.summary.total);
        const pageSize = 30;
        const first = batchPage * pageSize;
        const hasInput = (checkFile ? checkPath : checkText).trim().length > 0;
        const hiddenCount = selectedIssues.filter((id) => !filteredIssues.some((issue) => issue.issueId === id)).length;
        return h("div", null,
          chapterReview ? h("div", { style: S.card },
            h("div", { style: { ...S.row, marginBottom: 8 } },
              h("button", { style: S.button, disabled: busy, onClick: backToBook }, "返回整本"),
              h("strong", { style: { flex: 1 } }, chapterReview.row.title)),
            h("textarea", { style: S.textarea, readOnly: true, ref: draftArea, "aria-label": "本章原文", value: reviewText }),
            h("div", { style: S.muted }, "只预览本章。返回后保留勾选和忽略，原稿不变。",
              checkFile ? batchResult.coordinates.description : "")) :
          h("div", { style: S.card },
            h("div", { style: S.row },
              sourcePicker(checkFile, (v) => changeInput(setCheckFile, v)),
              !checkFile && !checkText ? h("button", { style: { ...S.quiet, marginLeft: "auto", marginBottom: 8 },
                onClick: () => changeInput(setCheckText, "雨停了,巷子里还在滴水。\n她收起伞:“你也在等那班车吗?”") }, "填入示例") : null),
            checkFile ? h("input", { style: S.input, "aria-label": "体检文件路径", placeholder: "工作区文件路径（TXT / MD / DOCX / EPUB）",
              value: checkPath, onChange: (event) => changeInput(setCheckPath, event.target.value) })
            : h("textarea", { ref: draftArea, style: S.textarea, "aria-label": "待检正文", placeholder: "粘贴一章或一段草稿，检查标点和对话格式",
              value: checkText, onChange: (event) => changeInput(setCheckText, event.target.value) }),
            h("div", { style: { ...S.muted, margin: "6px 0 10px" } },
              checkFile ? "只读文件，生成报告。不会改写原文件。" : (hasInput ? DRAFT_HINT : "仅生成预览，原文保留。") +
                (state.settings.keepEvidence ? "报告保留短证据。" : "证据已关闭。")),
            h("div", { style: S.row },
              h("select", { style: { ...S.input, width: "auto" }, "aria-label": "体检严格度", value: mode,
                onChange: (event) => changeInput(setModeOverride, event.target.value) },
                h("option", { value: "conservative" }, "只硬错误"),
                h("option", { value: "balanced" }, "标准"),
                h("option", { value: "strict" }, "严格")),
              profilePicker()),
            h("div", { className: "np-actions" },
              h("button", { style: S.primary, disabled: busy || !hasInput, onClick: () => checkNow() },
                icon("M9.5 17a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15M15 15l6 6M6 9.5l2.5 2.5 4-4"), "开始体检"),
              h("button", { style: S.button, disabled: busy || !hasInput, onClick: () => checkNow(true) }, "整本体检")),
            result ? h("div", { style: { ...S.muted, marginTop: 8 } },
              result.profileId ? "依据 · " + (profile?.name || result.profileId) + " · 版本 " + result.profileRevision : "未使用指纹 · 按地域与文体预设检查",
              result.coordinates?.basis !== "original" ? h("div", null, result.coordinates?.description) : null,
              result.settingsWarning ? h("div", { style: S.error }, result.settingsWarning) : null,
              result.warnings?.length ? h("div", null, result.warnings.join("；")) : null) : null,
          ),
          !fileOnly && reviewText.trim() ? h("div", { style: { ...S.row, marginBottom: 8 } },
            h("span", { style: S.muted }, "选区或全文"),
            h("button", { style: S.quiet, disabled: busy, onClick: () => sendToComparison("reference") }, "作为定稿"),
            h("button", { style: S.quiet, disabled: busy, onClick: () => sendToComparison("draft") }, "作为续写")) : null,
          !result && !hasInput ? h("div", { style: { marginTop: 16 } },
            h("div", { style: { fontWeight: 650, marginBottom: 6 } }, "写下一章之前"),
            h("div", { style: { ...S.card, background: "var(--np-soft)", borderColor: "transparent" } },
              h("div", null, activeProfile ? "把这本书的引号、停顿和对话习惯整理成简报，给 AI 续写时参考。"
                : "可以直接使用文体预设，也可以从自己的旧章节学习标点习惯。"),
              h("div", { style: { ...S.row, marginTop: 8 } },
                h("button", { style: S.button, onClick: () => switchTab("profile") },
                  icon("M6 3h9l4 4v14H5V3h1M14 3v5h5M9 12h6M9 16h5"), "查看写前简报"),
                h("button", { style: S.quiet, onClick: () => switchTab("corpus") }, "导入旧章节")))) : null,
          batchResult && !chapterReview ? h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { ref: resultBox, style: S.row },
              h("div", { style: { fontWeight: 600, flex: 1 } }, `整本体检：${batchResult.chapterCount} 章`),
              h("span", { style: S.chip() }, `${batchResult.totalIssues} 条`),
            ),
            h("div", { style: S.muted }, `各章报告共列出 ${batchResult.listed} 条，未列出 ${batchResult.omitted} 条。复核时载入本章，不改原稿。`),
            h("label", { style: S.row },
              h("input", { type: "checkbox", checked: onlyProblems, onChange: (event) => { setOnlyProblems(event.target.checked); setBatchPage(0); } }),
              "仅看有问题的章节"),
            h("div", { style: S.row },
              h("button", { style: S.button, disabled: !batchPage, onClick: () => setBatchPage(batchPage - 1) }, "上一页"),
              h("span", { style: S.muted }, chapters.length ? `${first + 1}–${Math.min(first + pageSize, chapters.length)} / ${chapters.length} 章` : "无匹配章节"),
              h("button", { style: S.button, disabled: first + pageSize >= chapters.length, onClick: () => setBatchPage(batchPage + 1) }, "下一页"),
            ),
            chapters.slice(first, first + pageSize).map((chapter) => h("div", { key: chapter.index,
              style: { ...S.row, marginTop: 6, paddingTop: 7, borderTop: line } },
              h("strong", { style: { width: "100%" } }, `${chapter.index + 1}. ${chapter.title}`,
                reviews.current.has(chapter.reportId) ? h("span", { style: S.muted }, " · 已看") : null),
              h("span", { style: S.chip(chapter.summary.errors ? "error" : "muted") }, `错误 ${chapter.summary.errors}`),
              h("span", { style: S.chip(chapter.summary.warnings ? "warning" : "muted") }, `警告 ${chapter.summary.warnings}`),
              h("span", { style: S.chip() }, `提示 ${chapter.summary.infos}`),
              !checkFile ? h("button", { style: S.quiet, onClick: () => locate(chapter) }, "定位本章") : null,
              h("button", { style: { ...S.button, marginLeft: "auto" }, disabled: busy,
                onClick: () => openChapter(chapter) }, "复核本章"),
              chapter.truncated ? h("span", { style: S.muted }, `未列出 ${chapter.omitted} 条`) : null,
            )),
          ) : null,
          report ? h("div", { ref: resultBox, style: { ...S.card, marginTop: 8 } },
            h("div", { style: S.row },
              h("span", { style: S.chip(report.summary.errors ? "error" : "muted") }, `错误 ${report.summary.errors}`),
              h("span", { style: S.chip(report.summary.warnings ? "warning" : "muted") }, `警告 ${report.summary.warnings}`),
              h("span", { style: S.chip() }, `提示 ${report.summary.infos}`),
              h("span", { style: { ...S.muted, marginLeft: "auto" } },
                `列出 ${report.listed} / ${report.summary.total} 条` + (report.truncated ? `，已截断 ${report.omitted} 条` : "")),
            ),
            h("div", { style: { ...S.row, gap: 2, marginTop: 6 } },
              [...LAYERS, ...(ignored.length ? [["ignored", "已忽略 " + ignored.length]] : [])].map(([value, label]) =>
                h("button", { key: value || "all", style: S.tab(filter === value), "aria-pressed": filter === value,
                  onClick: () => setFilter(value) }, label)),
              h("button", { style: { ...S.quiet, marginLeft: "auto" }, disabled: busy, onClick: exportReportNow }, "导出报告")),
            report.summary.total === 0 ? h("div", { style: S.notice }, "未发现需要提示的标点问题。") : null,
          ) : null,
          fixedText ? h("div", { ref: previewBox, style: { ...S.card, background: "var(--np-soft)" } },
            h("div", { style: S.row },
              h("div", { style: { fontWeight: 650, flex: 1 } }, "修改预览"),
              h("span", { style: S.chip(appliedInfo.invariant?.ok ? "ok" : "error") },
                !appliedInfo.invariant?.ok ? "校验失败" : appliedInfo.appliedCount ? "仅标点变更" : "已恢复原文")),
            h("textarea", { style: { ...S.textarea, marginTop: 6 }, readOnly: true, "aria-label": "修改预览", value: fixedText }),
            h("div", { style: { ...S.row, marginTop: 6 } },
              h("button", { style: S.primary, disabled: busy || !appliedInfo.appliedCount || !appliedInfo.invariant?.ok, onClick: copyPreview }, "复制结果"),
              h("button", { style: S.button, disabled: busy, onClick: invalidatePreview }, "关闭")),
            h("div", { style: { ...S.muted, marginTop: 4 } },
              `已改 ${appliedInfo.applied.length} 处，已应用 ${appliedInfo.appliedCount} 条建议，另有 ${appliedInfo.notApplied} 条未应用。不写书稿文件。`),
            appliedInfo.truncated ? h("div", { style: S.error }, `其中 ${appliedInfo.omitted} 条未列出，请分段重新体检。`) : null,
            renderChanges(),
          ) : null,
          filteredIssues.length ? filteredIssues.map(renderIssue) : report?.summary.total ?
            h("div", { style: S.muted }, "当前筛选下没有建议。") : null,
          report && !fileOnly && issues.some((i) => i.edits?.length) ? h("div", { className: "np-tools" },
            chapterReview ? h("button", { style: S.quiet, disabled: busy, onClick: backToBook }, "返回章节列表") : null,
            hiddenCount ? h("div", { style: S.muted }, `含当前筛选外的 ${hiddenCount} 条勾选`) : null,
            h("div", { style: S.row },
              h("button", { style: { ...S.primary, flex: 1 }, disabled: busy || !selectedIssues.length, onClick: () => applySelected(false) },
                `预览选中（${selectedIssues.length}）`),
              h("button", { style: S.button, disabled: busy || !issues.some(canAutoFix), onClick: () => applySelected(true) }, "自动修硬错误"),
              selectedIssues.length ? h("button", { style: S.quiet, disabled: busy, onClick: () => {
                invalidatePreview(); setSelectedIssues([]);
              } }, "清空勾选") : null)) : null,
        );
      }

      function renderLearn() {
        const locked = profileDetail?.overrides?.lockedRuleIds ?? [];
        return h("div", null,
          h("div", { style: { ...S.row, marginBottom: 8 } }, profilePicker()),
          h("div", { style: S.card },
            h("div", { style: { fontWeight: 600 } }, "工作区反馈"),
            h("div", { style: S.muted }, "采纳/忽略只记录，不自动改指纹；只有“锁定”会改覆盖，且可解锁。"),
            (state?.feedback ?? []).slice(0, 20).map((event, index) => h("div", { key: index, style: { ...S.muted, marginTop: 4 } },
              `${time(event.ts)} · ${({ ignore: "忽略", lock: "锁定", unlock: "解锁", accept: "采纳" })[event.action] ?? event.action} · ${event.ruleId || event.issueId || "—"}`)),
            !state?.feedback?.length ? h("div", { style: S.muted }, "还没有反馈。") : null,
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600 } }, "已锁定规则"),
            locked.length ? locked.map((ruleId) => h("div", { key: ruleId, style: { ...S.row, marginTop: 4 } },
              h("span", { style: S.chip() }, ruleId),
              h("button", { style: S.button, disabled: busy, onClick: () => unlockRule(ruleId) }, "解锁"),
            )) : h("div", { style: S.muted }, "没有锁定规则。"),
          ),
          h("div", { style: { ...S.card, marginTop: 8 } },
            h("div", { style: { fontWeight: 600, marginBottom: 4 } }, `指纹版本（${versions.length}）`),
            versions.length ? versions.slice(0, 10).map((revision) => h("div", { key: revision, style: { ...S.row, marginTop: 3 } },
              h("span", { style: S.muted }, `revision ${revision}`),
              h("button", { style: S.button, disabled: busy, onClick: () => restore(revision) }, "回滚"),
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
              h("select", { style: { ...S.input, flex: 1 }, "aria-label": "地域", value: draft.region, onChange: (event) => update({ region: event.target.value }) },
                h("option", { value: "mainland" }, "大陆简体"),
                h("option", { value: "taiwan" }, "台湾繁体"),
                h("option", { value: "hongkong" }, "香港繁体"),
              ),
              h("select", { style: { ...S.input, flex: 1 }, "aria-label": "文体", value: draft.register, onChange: (event) => update({ register: event.target.value }) },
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
          h("div", { className: "np-tools", style: S.row },
            h("button", { style: S.primary, onClick: saveSettings, disabled: busy },
              state.settings.recoveryRequired ? "确认恢复并保存设置" : "保存设置"),
            h("button", { style: S.button, disabled: busy, onClick: () => setChanges({ values: {}, expected: {} }) }, "还原"),
          ),
        );
      }

      const css = h("style", null, panelCss);
      if (!remote || !state) {
        return h("div", { className: "np-panel", style: S.page }, css,
          h("div", { style: S.header }, mark(24), h("h2", { style: S.title }, "标点")),
          !remote ? h("div", { style: S.error, role: "alert" }, "面板尚未连接。请在插件管理器重新启用标点，或重开会话。")
          : error ? h("div", { style: S.error, role: "alert" }, error,
            h("button", { style: { ...S.button, marginLeft: 8 }, disabled: busy, onClick: refresh }, "重试"))
          : h("div", { style: S.notice, role: "status" }, "加载标点面板…"));
      }

      function moveTab(event, index) {
        const count = TABS.length;
        const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count,
          Home: 0, End: count - 1 }[event.key];
        if (next == null) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.parentNode.children[next].focus();
        switchTab(TABS[next][0]);
      }

      return h("div", { className: "np-panel", style: S.page }, css,
        h("div", { style: S.header },
          mark(24), h("h2", { style: S.title, title: "标点 " + VERSION }, "标点"),
          h("span", { style: { ...S.muted, marginLeft: "auto", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
            title: tab === "contrast" ? sample?.name : activeProfile?.name },
            tab === "contrast" ? sample?.name || "本次定稿" : activeProfile?.name || "地域与文体预设"),
          h("button", { style: { ...S.quiet, flexShrink: 0 }, title: "刷新", disabled: busy, onClick: refresh },
            icon("M21 11a9 9 0 1 0-2.5 7M21 4v7h-7"), "刷新")),
        h("div", { role: "tablist", "aria-label": "标点工具", style: {
          display: "grid", gridTemplateColumns: `repeat(${TABS.length},minmax(0,1fr))`, padding: "0 10px", borderBottom: line,
        } }, TABS.map(([id, label], index) => h("button", { key: id, role: "tab", tabIndex: tab === id ? 0 : -1,
          "aria-selected": tab === id, onClick: () => switchTab(id), onKeyDown: (event) => moveTab(event, index) }, label))),
        h("div", { className: "np-log" },
          state.settings.recoveryRequired ? h("div", { style: S.error }, "设置文件损坏或缺失，已暂停保存证据。请在设置页核对后确认恢复。") : null,
          error ? h("div", { style: S.error, role: "alert" }, error) :
          notice || busy ? h("div", { style: S.notice, role: "status" }, busy ? "处理中…" : notice) : null),
        h("div", { className: "np-scroll", ref: scroll, role: "tabpanel", "aria-label": TABS.find(([id]) => id === tab)[1] },
          h("div", { key: tab },
            tab === "corpus" ? renderCorpus() : null,
            tab === "profile" ? renderProfile() : null,
            tab === "contrast" ? renderContrast() : null,
            tab === "check" ? renderCheck() : null,
            tab === "learn" ? renderLearn() : null,
            tab === "settings" ? h("fieldset", { disabled: busy, style: { minWidth: 0, padding: 0, border: "none", margin: 0 } }, renderSettings()) : null)),
      );
    }

    const TAB_ID = "dsh-novel-punctuation";
    const TAB_KIND = "novel-punctuation";

    function OpenButton({ open }) {
      const [failed, setFailed] = React.useState(false);
      async function launch() {
        try { await open(); setFailed(false); }
        catch (error) { setFailed(true); console.error("[novel-punctuation] openTab", error); }
      }
      return h(React.Fragment, null,
        h("style", null, ".np-open:hover{box-shadow:inset 0 0 0 40px #719d8e25}.np-open:focus-visible{outline:2px solid #329a80;outline-offset:2px}"),
        h("button", {
          className: "np-open", onClick: launch, "aria-label": failed ? "重新打开标点面板" : "打开标点面板",
          title: failed ? "无法打开标点面板，点击重试" : "打开标点面板",
          style: { ...button, flexShrink: 0, minHeight: 30, padding: "4px 8px", cursor: "pointer", whiteSpace: "nowrap",
            border: "1px solid var(--dsw-alias-border-l1,#d7e3dd)", background: "var(--dsw-alias-bg-l1,#fff)",
            WebkitAppRegion: "no-drag", color: "var(--dsw-alias-label-primary,#202c2b)" },
        }, mark(18), failed ? "标点 · 重试" : "标点"));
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
              inject: () => ({ open: () => right.openTab(TAB_KIND) }) }, OpenButton)), "novel-punctuation: header button");
        });
        ctx.effect(() => () => { try { seat?.(); } catch { /* gone */ } });
      },
    };
  },
});
