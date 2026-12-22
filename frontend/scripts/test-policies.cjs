// Start servers directly with isolated stdio and stop them after Playwright exits.
const { spawn, spawnSync } = require("node:child_process");
const path = require("node:path");
const net = require("node:net");
const children = [];
const real = process.argv.includes("--real");
function start(command, args, env) {
  const child = spawn(command, args, { cwd: process.cwd(), env: { ...process.env, ...env }, stdio: "ignore", windowsHide: true });
  children.push(child);
  return child;
}
async function waitFor(url, child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null || child.signalCode) throw new Error(`Server exited before becoming ready: ${url}`);
    try { if ((await fetch(url)).ok) return; } catch { /* starting */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error(`Server did not become ready: ${url}`);
}
async function available(port) {
  return new Promise(resolve => { const server = net.createServer(); server.once("error", () => resolve(false)); server.listen(port, "127.0.0.1", () => server.close(() => resolve(true))); });
}
function stop(child) {
  if (!child.pid || child.exitCode !== null) return;
  child.kill("SIGTERM");
  child.unref();
}
(async () => {
  let status = 1;
  try {
    for (const port of real ? [3100, 8100] : [3100]) if (!await available(port)) throw new Error(`Port ${port} is in use; refusing to reuse an unrelated server.`);
    if (real) {
      const python = path.resolve("../.venv/Scripts/python.exe");
      const backend = start(python, ["../tests/ads_qa_server.py"]);
      await waitFor("http://127.0.0.1:8100/health", backend);
    }
    const server = start(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3100"], { KLK_NEXT_DIST_DIR: ".next-policies-test" });
    await waitFor("http://127.0.0.1:3100/rules", server);
    const result = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", "--config", real ? "playwright.policies-real.config.ts" : "playwright.policies.config.ts"], { stdio: "inherit", env: process.env });
    status = result.status ?? 1;
    console.log(`Playwright exit code: ${status}`);
  } catch (error) { console.error(error.message); }
  finally { for (const child of children.reverse()) stop(child); }
  process.exitCode = status;
})();
