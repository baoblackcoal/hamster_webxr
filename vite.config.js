import { defineConfig } from "vite";
import { gardenDev } from "./tools/garden-dev.mjs";

// vison.html 保留早期的入口，浏览器会自动进入 /vision。
function handRoute(server) {
  server.middlewares.use((request, _response, next) => {
    const [path, query] = (request.url || "").split("?");
    if (path === "/hand")
      request.url = "/hand/index.html" + (query ? "?" + query : "");
    next();
  });
}

export default defineConfig({
  plugins: [
    {
      name: "garden-dev",
      configureServer: gardenDev,
      configurePreviewServer: gardenDev,
    },
    {
      name: "hand-route",
      configureServer: handRoute,
      configurePreviewServer: handRoute,
    },
  ],
  build: {
    rollupOptions: {
      input: [
        "index.html",
        "vision.html",
        "vison.html",
        "vision_mr.html",
        "hand/index.html",
      ],
    },
  },
});
