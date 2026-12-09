import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  // schema ແຍກຕາມ domain: prisma/schema/*.prisma (base.prisma = generator + datasource)
  schema: "prisma/schema",
  datasource: {
    // ใช้ direct connection (port 5432) สำหรับ migrate/studio
    url: env("DIRECT_URL"),
  },
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed/index.ts",
  },
});
