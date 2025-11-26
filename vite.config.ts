import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { youwareVitePlugin } from "@youware/vite-plugin-react";
import wasm from "vite-plugin-wasm";
import topLevelAwait from "vite-plugin-top-level-await";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    youwareVitePlugin(), 
    react(),
    wasm(),
    topLevelAwait()
  ],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  build: {
    sourcemap: true,
  },
  worker: {
    format: 'es'
  },
  resolve: {
    alias: {
      fs: './src/mocks/empty.js',
      path: './src/mocks/empty.js',
      crypto: './src/mocks/empty.js',
    }
  },
  base: './'
});
