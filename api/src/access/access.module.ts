import { Module } from "@nestjs/common";
import { AccessController } from "./access.controller";
import { RolesService } from "./roles.service";
import { UsersService } from "./users.service";

@Module({ controllers: [AccessController], providers: [UsersService, RolesService] })
export class AccessModule {}
