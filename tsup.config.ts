import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  dts: true,               // emit index.d.ts
  format: ["cjs", "esm"],  // emit CJS + ESM
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: "es2019",
  minify: false,           // set to true if you want smaller bundles
  splitting: false         // library entry is small; keep single-file outputs
});
