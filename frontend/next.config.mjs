import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

// Deploys (Vercel): proxy the API and uploads so the browser stays same-origin.
// Set BACKEND_URL together with NEXT_PUBLIC_API_URL="". Both are read at build time.
const backend = process.env.BACKEND_URL?.replace(/\/+$/, "");

/** @type {import("next").NextConfig} */
const nextConfig = {
  // Identifica cada despliegue para que las pestañas abiertas sepan que hay uno nuevo.
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || "dev" },
  // Keep browser QA output separate from a developer's running Next server.
  distDir: process.env.KLK_NEXT_DIST_DIR || ".next",
  async rewrites() {
    if (!backend) return [];
    return ["api", "media"].map(p => ({ source: `/${p}/:path*`, destination: `${backend}/${p}/:path*` }));
  },
  webpack(config) {
    config.resolve.alias["@"] = path.join(root, "src");
    return config;
  },
};
export default nextConfig;
