// Node 20 on Windows does not expand wildcards. Keep the optional UI smoke separate.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const files = readdirSync(new URL("./", import.meta.url))
  .filter((file) => file.endsWith(".test.mjs")).sort().map((file) => "test/" + file);
if (!files.length) throw new Error("No test files found");
const child = spawnSync(process.execPath, ["--test", ...process.argv.slice(2), ...files], { cwd, stdio: "inherit" });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
