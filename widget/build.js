const esbuild = require("esbuild");
const path = require("path");

esbuild
  .build({
    entryPoints: [path.join(__dirname, "src", "index.ts")],
    bundle: true,
    minify: true,
    outfile: path.join(__dirname, "..", "public", "widget.js"),
    format: "iife",
    target: ["es2017"],
    platform: "browser",
  })
  .then(() => {
    console.log("Widget built successfully → public/widget.js");
  })
  .catch((err) => {
    console.error("Widget build failed:", err);
    process.exit(1);
  });
