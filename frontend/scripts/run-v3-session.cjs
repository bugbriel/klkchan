const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
for (const pass of [1, 2]) {
  for (const project of ["chromium", "firefox", "webkit", "mobile-chromium"]) {
    const name = `v3-session-pass${pass}-${project}`;
    const fd = fs.openSync(`qa-artifacts/${name}.log`, "wx");
    console.log(`START ${name}`);
    const result = spawnSync(process.execPath, ["node_modules/@playwright/test/cli.js", "test", "-c", "playwright.v3-session.config.ts", `--project=${project}`, "--reporter=line"], {
      env: { ...process.env, KLK_SESSION_OUTPUT: `qa-artifacts/${name}-results`, KLK_COMMENT_EVIDENCE_DIR: `qa-artifacts/${name}-comments` },
      stdio: ["ignore", fd, fd],
    });
    fs.closeSync(fd);
    fs.writeFileSync(`qa-artifacts/${name}.status.json`, JSON.stringify({ status: result.status, error: result.error?.message ?? null }) + "\n", { flag: "wx" });
    console.log(`END ${name}: ${result.status ?? result.error?.message}`);
  }
}
