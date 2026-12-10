import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@one/domain/generated/prisma/client";

/** PrismaClient ຂອງ api (ຖານຂໍ້ມູນດຽວກັບ web) — ສົ່ງເຂົ້າຟັງຊັນ domain ເປັນ db/tx */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
