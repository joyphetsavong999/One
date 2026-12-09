import { Module } from "@nestjs/common";
import { AccountingController } from "./accounting.controller";
import { ExpensesService } from "./expenses.service";
import { LedgerService } from "./ledger.service";

@Module({ controllers: [AccountingController], providers: [ExpensesService, LedgerService] })
export class AccountingModule {}
