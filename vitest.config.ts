import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // ໃຫ້ test ໃຊ້ alias "@/..." ໄດ້ຄືກັບໂຄດແອັບ (tsconfig paths)
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
