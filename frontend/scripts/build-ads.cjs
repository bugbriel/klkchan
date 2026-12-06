const { spawnSync } = require("node:child_process");
const result = spawnSync(process.execPath, [require.resolve("next/dist/bin/next"), "build"], {
  stdio: "inherit",
  env: { ...process.env, KLK_NEXT_DIST_DIR: ".next-ads-test", NEXT_PUBLIC_API_URL: "http://localhost:8100" },
});
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
