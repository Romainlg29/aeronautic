import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { packageSources } from "./sources.ts";

// GitHub Pages serves it under /<repository>/playground/
const base = process.env.PLAYGROUND_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [react()],
  // The docs' fighter
  publicDir: "../docs/public",
  resolve: {
    alias: [
      ...packageSources(),
      {
        find: /^@\//,
        replacement: fileURLToPath(new URL("../docs/", import.meta.url)),
      },
    ],
    dedupe: ["three", "react", "react-dom", "@react-three/fiber"],
  },
  // The docs' examples read these from Next
  define: {
    "process.env.NEXT_PUBLIC_BASE_PATH": JSON.stringify(
      base.replace(/\/$/, ""),
    ),
    "process.env.NEXT_PUBLIC_SITE_ORIGIN": "undefined",
    "process.env.NEXT_PUBLIC_REPOSITORY_URL": "undefined",
  },
  worker: { format: "es" },
  build: { target: "esnext", chunkSizeWarningLimit: 4000 },
});
