import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { API_ORIGIN = "http://localhost:8787" } = loadEnv(mode, ".", "API_");
  const proxy = { target: API_ORIGIN, changeOrigin: true };

  return {
    plugins: [react()],
    server: { proxy: { "/rpc": proxy, "/api": proxy } },
  };
});
