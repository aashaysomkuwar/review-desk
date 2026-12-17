import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { cp, readFile, mkdir } from "node:fs/promises";
// Explicitly select public sources. Never package environment or deployment files.
const files = [
  "README.md",
  ".env.example",
  ".gitignore",
  "next.config.mjs",
  "tsconfig.json",
  "package.json",
  "package-lock.json",
  "app/layout.tsx",
  "app/page.tsx",
  "app/styles.css",
  "app/api/[...path]/route.ts",
  "lib/api.ts",
  "lib/store.ts",
  "lib/workflow.ts",
  "lib/extract.ts",
  "drizzle/0001_sessions.sql",
  "tests/api.test.ts",
  "worker/build.mjs",
  "worker/server.ts",
  "worker/browser.tsx",
];
const source = execFileSync("zip", ["-q", "-X", "-", ...files]).toString(
  "base64",
);
const demo = await readFile("demo/walkthrough.mp4", "base64").catch(() => "");
const client = await build({
  entryPoints: ["worker/browser.tsx"],
  bundle: true,
  minify: true,
  write: false,
  platform: "browser",
  jsx: "automatic",
});
const script = client.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = await readFile("app/styles.css", "utf8");
const html =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"><title>Review Desk</title><style>' +
  css +
  '</style></head><body><div id="desk"></div><script>' +
  script +
  "</script></body></html>";
await build({
  entryPoints: ["worker/server.ts"],
  outfile: "dist/server/index.js",
  format: "esm",
  platform: "browser",
  target: "es2022",
  bundle: true,
  minify: true,
  banner: {
    js:
      "const HTML=" +
      JSON.stringify(html) +
      ", SOURCE=" +
      JSON.stringify(source) +
      ", DEMO=" +
      JSON.stringify(demo) +
      ";",
  },
});
await mkdir("dist/.openai", { recursive: true });
await cp(".openai/hosting.json", "dist/.openai/hosting.json");
await cp("drizzle", "dist/drizzle", { recursive: true });
