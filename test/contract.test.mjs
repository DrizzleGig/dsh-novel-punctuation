import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DESCRIPTORS } from "../lib/remote-contract.js";
import { PACKAGE_VERSION } from "../lib/schema.mjs";
import { tools } from "../index.js";

const root = path.dirname(fileURLToPath(new URL("../package.json", import.meta.url)));

test("package, lockfile, service and panel advertise the same version", async () => {
  const read = (file) => fs.readFile(path.join(root, file), "utf8");
  const { version } = JSON.parse(await read("package.json"));
  const lock = JSON.parse(await read("package-lock.json"));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[""].version, version);
  assert.equal(PACKAGE_VERSION, version);
  assert.equal((await read("client.js")).match(/const VERSION = "([^"]+)"/)?.[1], version);
});

test("Host tool names are the six promised tools", () => {
  const names = tools.map((tool) => tool.name).sort();
  assert.deepEqual(names, [
    "punctuation_apply",
    "punctuation_brief",
    "punctuation_check",
    "punctuation_feedback",
    "punctuation_import",
    "punctuation_profile",
  ]);
});

test("remote contract, remote methods and client mirror agree", async () => {
  const methods = DESCRIPTORS.map((descriptor) => descriptor.method);
  const remoteSource = await fs.readFile(path.join(root, "lib", "remote.js"), "utf8");
  const clientSource = await fs.readFile(path.join(root, "client.js"), "utf8");
  for (const method of methods) {
    assert.match(remoteSource, new RegExp(`async\\s+${method}\\s*\\(`), `remote.js missing ${method}`);
    assert.ok(clientSource.includes(`invoke("${method}"`), `client.js missing ${method}`);
  }
  assert.equal(new Set(methods).size, methods.length, "duplicate contract method");
});
