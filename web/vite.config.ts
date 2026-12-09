import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 개발 서버는 /api 요청을 FastAPI(기본 127.0.0.1:8000)로 넘긴다. 브라우저는 같은 출처로만 요청하므로 CORS 설정이 필요 없다.
const apiTarget = process.env.TINT_API_URL ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, "") },
    },
  },
});
