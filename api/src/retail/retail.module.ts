import { Module } from "@nestjs/common";
import { SalesModule } from "../sales/sales.module";
import { RetailController } from "./retail.controller";
import { ShiftsService } from "./shifts.service";
import { HeldService } from "./held.service";
import { DebtorsService } from "./debtors.service";

@Module({ imports: [SalesModule], controllers: [RetailController], providers: [ShiftsService, HeldService, DebtorsService] })
export class RetailModule {}
