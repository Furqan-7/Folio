import { defineConfig } from "tsup";

// Bundles the workspace packages (they ship TypeScript source) into one file per app.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node22",
  platform: "node",
  noExternal: [/^@folio\//],
  clean: true,
  sourcemap: true,
});
