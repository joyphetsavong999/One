import { Module } from "@nestjs/common";
import { WholesaleController } from "./wholesale.controller";
import { OrdersService } from "./orders.service";
import { QuotesService } from "./quotes.service";

@Module({ controllers: [WholesaleController], providers: [QuotesService, OrdersService] })
export class WholesaleModule {}
