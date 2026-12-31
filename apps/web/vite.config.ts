import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { readBuildStamp, stampRuntimeFiles } from "./buildVersion";

const stamp = readBuildStamp();

function stampWebRuntime(): Plugin {
  return {
    name: "manager-stamp-web-runtime",
    apply: "build",
    closeBundle() {
      stampRuntimeFiles(resolve(process.cwd(), "dist"), stamp);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), stampWebRuntime()],
  build: {
    rollupOptions: {
      output: {
        // Vendor code changes rarely; keep it in cacheable chunks apart
        // from the app code that ships on every deploy.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@clerk")) return "clerk";
          if (id.includes("convex")) return "convex";
          if (id.includes("lucide-react")) return undefined;
          if (id.includes("react") || id.includes("scheduler")) return "react";
          return "vendor";
        },
      },
    },
  },
  server: { port: 3000 },
  define: {
    __MANAGER_VERSION__: JSON.stringify(stamp.version),
    __MANAGER_SHA__: JSON.stringify(stamp.sha),
    __MANAGER_BUILT_AT__: JSON.stringify(stamp.builtAt),
  },
});
