// Draws each scene of the playground in Chromium and compares it with its picture in tests/references.
//   node tests/pictures.mjs [--update] [scene…]: `--update` writes the pictures instead.
// WebGPU on SwiftShader, a CPU rasteriser: it checks what is drawn, never how fast.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { compareInPage } from "./compare.mjs";

// The pre-installed Playwright resolves through require (NODE_PATH), not import
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = new URL("../", import.meta.url);
const REFERENCES = new URL("references/", import.meta.url);
const RESULTS = new URL("../test-results/", import.meta.url);
const ALL = [
  "jets",
  "rockets",
  "half-resolution",
  "plume-light",
  "wing-vapor",
  "solved-vapor",
  "sea-spray",
  "contrails",
  "missile-smoke",
  "lights",
  "countermeasures",
  "gunfire",
  "bullet-impacts",
  "controls",
  "explosions",
  "damage",
  "damage-on-skin",
  "aircraft-explosion",
  "together",
  "rotor-dust",
  "rotor-spray",
  "propellers",
  "landing",
  "wet-landing",
  "hud",
];

const ARGUMENTS = [
  "--enable-unsafe-webgpu",
  "--enable-unsafe-swiftshader",
  "--use-angle=swiftshader",
  "--enable-features=Vulkan",
  "--use-vulkan=swiftshader",
  "--use-webgpu-adapter=swiftshader",
];

/** The share of pixels that may differ, and by how much of 255. */
const ALLOWED = { share: 0.002, level: 6 };
const TIMEOUT_MILLISECONDS = 180_000;

const options = process.argv.slice(2);
const isUpdate = options.includes("--update");
const named = options.filter((option) => !option.startsWith("--"));
const scenes = named.length > 0 ? named : ALL;

/** Draws a scene, and gives back its picture and what the console said. */
const draw = async (browser, origin, scene) => {
  const page = await browser.newPage({
    viewport: { width: 640, height: 360 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  // A module that fails to load draws nothing: no use waiting for it
  const thrown = new Promise((resolve) => {
    page.on("pageerror", (error) => {
      errors.push(error.message);
      resolve();
    });
  });

  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.goto(`${origin}?scene=${scene}`);

  const drawn = page
    .waitForSelector("html[data-scene=drawn]", {
      state: "attached",
      timeout: TIMEOUT_MILLISECONDS,
    })
    .catch(() => errors.push("The scene was never drawn"));

  await Promise.race([drawn, thrown]);

  const picture = await page.screenshot();

  return { page, picture, errors };
};

/** Says what is wrong with a scene's picture, or nothing. */
const check = async ({ page, picture, errors }, scene) => {
  if (errors.length > 0) return errors.join("\n");

  const reference = readFileSync(new URL(`${scene}.png`, REFERENCES));
  const { share, greatest } = await page.evaluate(compareInPage, {
    before: reference.toString("base64"),
    after: picture.toString("base64"),
    level: ALLOWED.level,
  });

  console.log(
    `  ${(share * 100).toFixed(2)} % of pixels changed, by ${greatest} of 255 at most`,
  );

  return share > ALLOWED.share ? "The picture changed" : undefined;
};

const server = await createServer({
  root: fileURLToPath(ROOT),
  server: { port: 5199, strictPort: false },
  logLevel: "warn",
});

await server.listen();

const origin = server.resolvedUrls?.local[0];
const browser = await chromium.launch({ args: ARGUMENTS });
const failed = [];

mkdirSync(RESULTS, { recursive: true });
mkdirSync(REFERENCES, { recursive: true });

for (const scene of scenes) {
  console.log(scene);

  const drawn = await draw(browser, origin, scene);

  writeFileSync(new URL(`${scene}.png`, RESULTS), drawn.picture);

  const problem = isUpdate
    ? drawn.errors.join("\n") || undefined
    : await check(drawn, scene);

  if (problem) {
    failed.push(scene);
    console.error(`  ${problem}`);
  } else if (isUpdate) {
    writeFileSync(new URL(`${scene}.png`, REFERENCES), drawn.picture);
  }

  await drawn.page.close();
}

await browser.close();
await server.close();

if (failed.length > 0) {
  console.error(
    `\n${failed.join(", ")}: see test-results/. If the change is meant, look at it, then run with --update`,
  );
  process.exitCode = 1;
}
