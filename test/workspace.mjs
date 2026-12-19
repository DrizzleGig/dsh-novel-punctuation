import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { tools } from "../index.js";
import { PunctuationService } from "../lib/service.mjs";
import { PunctuationStore } from "../lib/store.mjs";

export async function workspace(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "punct024-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = new PunctuationStore(dir);
  await store.init();
  const service = new PunctuationService({ store });
  const call = (name, args) => tools.find((tool) => tool.name === "punctuation_" + name)
    .execute({ dir, ...args }, { cwd: dir });
  return { dir, store, service, call };
}
