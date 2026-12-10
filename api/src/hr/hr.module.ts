import { Module } from "@nestjs/common";
import { HrController } from "./hr.controller";
import { AttendanceService } from "./attendance.service";
import { EmployeesService } from "./employees.service";
import { LeaveService } from "./leave.service";
import { PayrollService } from "./payroll.service";

@Module({ controllers: [HrController], providers: [EmployeesService, AttendanceService, LeaveService, PayrollService] })
export class HrModule {}
