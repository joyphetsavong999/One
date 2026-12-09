import { Module } from "@nestjs/common";
import { DeliveryController } from "./delivery.controller";
import { TripsService } from "./trips.service";
import { VehiclesService } from "./vehicles.service";

@Module({ controllers: [DeliveryController], providers: [TripsService, VehiclesService] })
export class DeliveryModule {}
