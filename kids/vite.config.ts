import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base './' so the same bundle works at /kids/ on the web and at the root of the Android WebView.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 1800 },
});
