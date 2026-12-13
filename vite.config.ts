import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: { assetsInlineLimit: 64000 },
  server: { host: "0.0.0.0", port: 3000 },
});
