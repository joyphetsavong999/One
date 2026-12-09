import { Module } from "@nestjs/common";
import { SalesModule } from "../sales/sales.module";
import { RetailController } from "./retail.controller";
import { ShiftsService } from "./shifts.service";

@Module({ imports: [SalesModule], controllers: [RetailController], providers: [ShiftsService] })
export class RetailModule {}
