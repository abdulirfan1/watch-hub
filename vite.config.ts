import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

import { watchCatalog } from "./scripts/watch-catalog-plugin";

export default defineConfig({
  base: '/watch-hub/',
  plugins: [react(), tailwindcss(), watchCatalog()],
});
