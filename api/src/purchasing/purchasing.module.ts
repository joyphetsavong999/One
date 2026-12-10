import { Module } from "@nestjs/common";
import { PurchasingController } from "./purchasing.controller";
import { PurchasesService } from "./purchases.service";
import { RequestsService } from "./requests.service";

@Module({ controllers: [PurchasingController], providers: [PurchasesService, RequestsService] })
export class PurchasingModule {}
