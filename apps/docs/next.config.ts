import { createMDX } from "fumadocs-mdx/next";
import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

// GitHub Pages serves a project site under /<repo>/, and the workflow says
// which. Locally it is the root
const basePath = (process.env.BASE_PATH ?? "/").replace(/\/$/, "");

const config: NextConfig = {
  output: "export",
  // Only out is published: the server's code runs once, to write the pages, so
  // it is neither minified nor traced. CI does not keep the cache
  experimental: {
    serverMinification: false,
    turbopackFileSystemCacheForBuild: false,
  },
  outputFileTracingExcludes: { "*": ["**/*"] },
  basePath,
  // Every page is a folder with an index.html, which any static host serves
  trailingSlash: true,
  images: { unoptimized: true },
  // CI typechecks every pull request, so the build does not check it again
  typescript: { ignoreBuildErrors: true },
  // A second mount would make a second WebGPU device for every example
  reactStrictMode: false,
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_REPOSITORY_URL:
      process.env.REPOSITORY_URL ?? "https://github.com/Romainlg29/aeronautic",
  },
  turbopack: {
    // The workspace, so the library's source is in reach
    root: fileURLToPath(new URL("../..", import.meta.url)),
    // Served from the library's source rather than its build, so the live
    // examples are always the code in the tree
    resolveAlias: {
      "@aeronautic/signatures": "../../packages/signatures/src/index.ts",
      "@aeronautic/core/react": "../../packages/core/src/react/index.tsx",
      "@aeronautic/core": "../../packages/core/src/index.ts",
      "@aeronautic/flight-model/react":
        "../../packages/flight-model/src/react/index.tsx",
      "@aeronautic/flight-model/worker":
        "../../packages/flight-model/src/worker.ts",
      "@aeronautic/flight-model": "../../packages/flight-model/src/index.ts",
      "@aeronautic/controls/react":
        "../../packages/controls/src/react/index.tsx",
      "@aeronautic/controls": "../../packages/controls/src/index.ts",
      "@aeronautic/afterburner/nodes":
        "../../packages/afterburner/src/nodes/index.ts",
      "@aeronautic/afterburner/react":
        "../../packages/afterburner/src/react/index.tsx",
      "@aeronautic/afterburner/physics":
        "../../packages/afterburner/src/physics.ts",
      "@aeronautic/afterburner": "../../packages/afterburner/src/index.ts",
      "@aeronautic/wing-vapor/nodes":
        "../../packages/wing-vapor/src/nodes/index.ts",
      "@aeronautic/wing-vapor/react":
        "../../packages/wing-vapor/src/react/index.tsx",
      "@aeronautic/wing-vapor/physics":
        "../../packages/wing-vapor/src/physics.ts",
      "@aeronautic/wing-vapor": "../../packages/wing-vapor/src/index.ts",
      "@aeronautic/contrails/react":
        "../../packages/contrails/src/react/index.tsx",
      "@aeronautic/contrails/physics":
        "../../packages/contrails/src/physics.ts",
      "@aeronautic/contrails": "../../packages/contrails/src/index.ts",
      "@aeronautic/hud/react": "../../packages/hud/src/react/index.tsx",
      "@aeronautic/hud/physics": "../../packages/hud/src/physics.ts",
      "@aeronautic/hud": "../../packages/hud/src/index.ts",
      "@aeronautic/lights/react": "../../packages/lights/src/react/index.tsx",
      "@aeronautic/lights/physics": "../../packages/lights/src/physics.ts",
      "@aeronautic/lights": "../../packages/lights/src/index.ts",
      "@aeronautic/damage/react": "../../packages/damage/src/react/index.tsx",
      "@aeronautic/damage": "../../packages/damage/src/index.ts",
      "@aeronautic/gunfire/react": "../../packages/gunfire/src/react/index.tsx",
      "@aeronautic/gunfire": "../../packages/gunfire/src/index.ts",
      "@aeronautic/countermeasures/react":
        "../../packages/countermeasures/src/react/index.tsx",
      "@aeronautic/countermeasures/physics":
        "../../packages/countermeasures/src/physics.ts",
      "@aeronautic/countermeasures":
        "../../packages/countermeasures/src/index.ts",
      "@aeronautic/engine-sound/react":
        "../../packages/engine-sound/src/react/index.tsx",
      "@aeronautic/engine-sound/physics":
        "../../packages/engine-sound/src/physics.ts",
      "@aeronautic/engine-sound": "../../packages/engine-sound/src/index.ts",
      "@aeronautic/rotor/react": "../../packages/rotor/src/react/index.tsx",
      "@aeronautic/rotor/physics": "../../packages/rotor/src/physics.ts",
      "@aeronautic/rotor": "../../packages/rotor/src/index.ts",
      "@aeronautic/tires/react": "../../packages/tires/src/react/index.tsx",
      "@aeronautic/tires/physics": "../../packages/tires/src/physics.ts",
      "@aeronautic/tires": "../../packages/tires/src/index.ts",
    },
  },
};

export default createMDX()(config);
