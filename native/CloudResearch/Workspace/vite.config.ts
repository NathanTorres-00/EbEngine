import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { host: "127.0.0.1", port: 5190, strictPort: false },
  build: { outDir: "dist", chunkSizeWarningLimit: 1200, sourcemap: false },
});
