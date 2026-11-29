import { defineConfig } from "vite";

// base 設為相對路徑，之後放到 GitHub Pages 子路徑也能正常載入。
export default defineConfig({
  base: "./",
});
