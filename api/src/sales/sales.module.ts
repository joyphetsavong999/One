import { Module } from "@nestjs/common";
import { SalesController } from "./sales.controller";
import { PrintedDocsService } from "./printed-docs.service";
import { SalesService } from "./sales.service";

@Module({ controllers: [SalesController], providers: [SalesService, PrintedDocsService], exports: [SalesService] })
export class SalesModule {}
