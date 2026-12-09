import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: path.resolve(here, "../professional"),
  base: "./",
  server: { host: "127.0.0.1", port: 1420, strictPort: true },
  build: { outDir: path.resolve(here, "dist"), emptyOutDir: true, target: "es2022" }
});