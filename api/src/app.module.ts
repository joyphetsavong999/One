import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { CoreModule } from "./core/core.module";
import { SessionGuard } from "./core/auth/session.guard";
import { HealthController } from "./core/health.controller";
import { DeliveryModule } from "./delivery/delivery.module";

@Module({
  imports: [CoreModule, DeliveryModule],
  controllers: [HealthController],
  // ທຸກ route ຕ້ອງ login (ຍົກເວັ້ນທີ່ໝາຍ @Public) ແລະກວດສິດແອັບຕາມ @RequireApp
  providers: [{ provide: APP_GUARD, useClass: SessionGuard }],
})
export class AppModule {}
