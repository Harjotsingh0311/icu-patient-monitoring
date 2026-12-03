import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const projectRoot = new URL("../", import.meta.url);

function inspectProxySetting(value) {
  const env = { ...process.env };
  delete env.TRUST_PROXY_HOPS;
  if (value !== undefined) env.TRUST_PROXY_HOPS = value;
  return spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    'import { config } from "./src/config.js"; import { createApp } from "./src/app.js"; const app = createApp(); console.log(JSON.stringify({ configured: config.trustProxyHops, express: app.get("trust proxy") }));',
  ], { cwd: projectRoot, env, encoding: "utf8" });
}

test("proxy trust stays disabled locally and only enables a validated hop count", () => {
  const local = inspectProxySetting(undefined);
  assert.equal(local.status, 0, local.stderr);
  assert.deepEqual(JSON.parse(local.stdout.trim()), { configured: 0, express: false });

  const render = inspectProxySetting("1");
  assert.equal(render.status, 0, render.stderr);
  assert.deepEqual(JSON.parse(render.stdout.trim()), { configured: 1, express: 1 });

  const invalid = inspectProxySetting("true");
  assert.notEqual(invalid.status, 0);
});
