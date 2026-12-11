import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 개발 서버는 /api 요청을 FastAPI(기본 127.0.0.1:8000)로 넘긴다. 브라우저는 같은 출처로만 요청하므로 CORS 설정이 필요 없다.
const apiTarget = process.env.TINT_API_URL ?? "http://127.0.0.1:8000";
// /ondevice는 기기 안 엔진 브리지(`tint ondevice serve`, 127.0.0.1:8001)로 넘긴다. 셀카 사진은 이 경로로만 가고 API 서버로는 가지 않는다.
const ondeviceTarget = process.env.TINT_ONDEVICE_URL ?? "http://127.0.0.1:8001";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": { target: apiTarget, changeOrigin: true, rewrite: (path) => path.replace(/^\/api/, "") },
      "/ondevice": { target: ondeviceTarget, changeOrigin: true },
    },
  },
});
