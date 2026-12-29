import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
      server: "src/server.ts",
      cloudflare: "src/cloudflare.ts",
    },
    format: ["esm"],
    dts: true,
    clean: true,
    sourcemap: true,
    target: "es2022",
    platform: "neutral",
    treeshake: true,
    outExtensions: () => ({ js: ".mjs", dts: ".d.mts" }),
  },
  {
    entry: {
      bp: "src/global.ts",
    },
    format: ["iife"],
    dts: false,
    clean: false,
    minify: true,
    sourcemap: false,
    target: "es2020",
    platform: "browser",
    treeshake: true,
    outputOptions: {
      entryFileNames: "bp.min.js",
    },
  },
]);
