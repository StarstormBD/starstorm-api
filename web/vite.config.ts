import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // The app always calls /api on its own address. nginx does the same in Docker.
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        rewrite: (path) => path.replace(/^\/api/, ""),
        // When the API stops, this proxy would leave the live stream open but silent, and the app would
        // never know to reconnect. Close the browser's side too.
        configure: (proxy) => {
          proxy.on("proxyRes", (answer, _request, response) => {
            answer.on("close", () => {
              if (!answer.complete) response.destroy();
            });
          });
        },
      },
    },
  },
});
