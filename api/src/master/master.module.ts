import { Module } from "@nestjs/common";
import { MasterController } from "./master.controller";
import { CatalogService } from "./catalog.service";
import { SettingsService } from "./settings.service";

@Module({ controllers: [MasterController], providers: [CatalogService, SettingsService] })
export class MasterModule {}
