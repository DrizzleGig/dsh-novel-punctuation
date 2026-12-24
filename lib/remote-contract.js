/**
 * Typert remote contract for the punctuation sidebar.
 * Mirrored in client.js — keep both copies in sync.
 */

const scalar = (validate) => ({
  parse(value) {
    validate(value);
    return value;
  },
  safeParse(value) {
    try {
      validate(value);
      return { success: true, data: value };
    } catch (error) {
      return { success: false, error };
    }
  },
});

const sessionIdSchema = scalar((value) => {
  if (typeof value !== "string" || value.length === 0) throw new Error("sessionId must be a non-empty string");
});
const jsonObjectSchema = scalar((value) => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("options must be a JSON object");
});
const resultSchema = scalar((value) => {
  if (value === null || typeof value !== "object") throw new Error("result must be a JSON object");
});

const codec = (typeSymbol, schema) => ({ mode: "strict", typeSymbol, create: () => schema });
const param = (name, schema) => ({ name, wire: name, source: "json", codec: codec(name, schema) });
const invocation = (method, params) => ({
  id: `dsh-novel-punctuation#punctuationPanel/${method}`,
  namespace: "punctuationPanel",
  service: "punctuationPanel",
  method,
  invocation: { kind: "direct" },
  parameters: [param("sessionId", sessionIdSchema), ...params],
  result: codec("PunctuationResult", resultSchema),
});

export const DESCRIPTORS = [
  invocation("status", []),
  invocation("getState", []),
  invocation("listWorks", []),
  invocation("listSources", [param("options", jsonObjectSchema)]),
  invocation("importSource", [param("options", jsonObjectSchema)]),
  invocation("deleteWork", [param("options", jsonObjectSchema)]),
  invocation("deleteSource", [param("options", jsonObjectSchema)]),
  invocation("buildProfile", [param("options", jsonObjectSchema)]),
  invocation("listProfiles", []),
  invocation("getProfile", [param("options", jsonObjectSchema)]),
  invocation("deleteProfile", [param("options", jsonObjectSchema)]),
  invocation("restoreProfile", [param("options", jsonObjectSchema)]),
  invocation("listProfileVersions", [param("options", jsonObjectSchema)]),
  invocation("exportProfile", [param("options", jsonObjectSchema)]),
  invocation("importProfile", [param("options", jsonObjectSchema)]),
  invocation("checkBatch", [param("options", jsonObjectSchema)]),
  invocation("reviewChapter", [param("options", jsonObjectSchema)]),
  invocation("saveSample", [param("options", jsonObjectSchema)]),
  invocation("deleteSample", [param("options", jsonObjectSchema)]),
  invocation("compareDraft", [param("options", jsonObjectSchema)]),
  invocation("brief", [param("options", jsonObjectSchema)]),
  invocation("check", [param("options", jsonObjectSchema)]),
  invocation("apply", [param("options", jsonObjectSchema)]),
  invocation("feedback", [param("options", jsonObjectSchema)]),
  invocation("getSettings", []),
  invocation("saveSettings", [param("options", jsonObjectSchema)]),
  invocation("listFeedback", [param("options", jsonObjectSchema)]),
  invocation("compareProfiles", [param("options", jsonObjectSchema)]),
  invocation("exportReport", [param("options", jsonObjectSchema)]),
  invocation("clearReportEvidence", [param("options", jsonObjectSchema)]),
  invocation("previewChapterTitles", []),
  invocation("clearChapterTitles", [param("options", jsonObjectSchema)]),
];
