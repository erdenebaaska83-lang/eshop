import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import ref from "./scripts/ref-images.json" with { type: "json" };

// Local-only reference media (`npm run ref:images`, gitignored, no licence for production): when a file is on disk,
// serve it in place of its /placeholder/*.svg. On Netlify and in CI the folder never exists, so nothing changes there.
const REF_DIR = join(process.cwd(), "public", "ref-local");
const hasRef = (file: string) => existsSync(join(REF_DIR, file));
const refRewrites = Object.entries(ref.placeholders)
  .filter(([, file]) => hasRef(file))
  .map(([name, file]) => ({ source: `/placeholder/${name}.svg`, destination: `/ref-local/${file}` }));

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Product images uploaded from the admin editor are served by ImageKit.
  images: { remotePatterns: [new URL("https://ik.imagekit.io/**")] },
  env: {
    NEXT_PUBLIC_REF_HERO_VIDEO: hasRef(ref.heroVideo) ? `/ref-local/${ref.heroVideo}` : "",
    // Netlify sets CONTEXT (production | deploy-preview | branch-deploy) only at build time; bake it in so the
    // server can still tell production apart at runtime (src/lib/env.ts refuses mock payments there).
    DEPLOY_CONTEXT: process.env.CONTEXT ?? "",
  },
  async rewrites() {
    return { beforeFiles: refRewrites, afterFiles: [], fallback: [] };
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
