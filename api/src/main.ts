import "reflect-metadata";
import path from "node:path";
import { config } from "dotenv";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";

// .env ໃຊ້ຮ່ວມກັບ web (root ຂອງ repo) — ຄ່າທີ່ຕັ້ງໃນ environment ແລ້ວບໍ່ຖືກທັບ
config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ["error", "warn", "log"] });
  // ສຳເນົາເອກະສານພິມ (HTML) ໃຫຍ່ສຸດ ~3MB — server action ຂອງ Next ຮັບໄດ້ 4MB
  app.useBodyParser("json", { limit: "5mb" });
  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 4000);
  // ຟັງແຕ່ໃນເຄື່ອງ: ມີແຕ່ Next (BFF) ທີ່ເອີ້ນ API — ບໍ່ເປີດສູ່ LAN/ອິນເຕີເນັດ
  const host = process.env.API_HOST ?? "127.0.0.1";
  await app.listen(port, host);
}
void bootstrap();
