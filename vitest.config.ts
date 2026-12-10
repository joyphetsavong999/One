import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // ໃຫ້ test ໃຊ້ alias "@/..." ໄດ້ຄືກັບໂຄດແອັບ (tsconfig paths)
    alias: [
      { find: /^@\/generated\/prisma/, replacement: fileURLToPath(new URL("./packages/domain/src/generated/prisma", import.meta.url)) },
      { find: /^@one\/domain/, replacement: fileURLToPath(new URL("./packages/domain/src", import.meta.url)) },
      { find: /^@\//, replacement: fileURLToPath(new URL("./src/", import.meta.url)) },
    ],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "packages/*/src/**/*.test.ts"],
  },
});
