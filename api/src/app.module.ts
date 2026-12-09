import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { CoreModule } from "./core/core.module";
import { SessionGuard } from "./core/auth/session.guard";
import { HealthController } from "./core/health.controller";
import { DeliveryModule } from "./delivery/delivery.module";
import { HrModule } from "./hr/hr.module";
import { AccountingModule } from "./accounting/accounting.module";
import { AccessModule } from "./access/access.module";
import { MasterModule } from "./master/master.module";
import { PurchasingModule } from "./purchasing/purchasing.module";
import { WarehouseModule } from "./warehouse/warehouse.module";
import { WholesaleModule } from "./wholesale/wholesale.module";
import { SalesModule } from "./sales/sales.module";
import { RetailModule } from "./retail/retail.module";
import { AuthModule } from "./auth/auth.module";
import { ShopModule } from "./shop/shop.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { ExecModule } from "./exec/exec.module";

@Module({
  imports: [CoreModule, DeliveryModule, HrModule, AccountingModule, AccessModule, MasterModule, PurchasingModule, WarehouseModule, WholesaleModule, SalesModule, RetailModule, AuthModule, ShopModule, NotificationsModule, ExecModule],
  controllers: [HealthController],
  // ທຸກ route ຕ້ອງ login (ຍົກເວັ້ນທີ່ໝາຍ @Public) ແລະກວດສິດແອັບຕາມ @RequireApp
  providers: [{ provide: APP_GUARD, useClass: SessionGuard }],
})
export class AppModule {}
