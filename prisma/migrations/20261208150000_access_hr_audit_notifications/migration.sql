-- CreateEnum
CREATE TYPE "AppKey" AS ENUM ('exec', 'retail', 'wholesale', 'purchasing', 'warehouse', 'delivery', 'accounting', 'hr', 'master', 'access', 'manual');

-- CreateEnum
CREATE TYPE "AccessLevel" AS ENUM ('VIEW', 'EDIT', 'MANAGE');

-- CreateEnum
CREATE TYPE "EmployeeStatus" AS ENUM ('ACTIVE', 'RESIGNED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "employeeId" TEXT,
ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "access_roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "access_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_role_apps" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "app" "AppKey" NOT NULL,
    "level" "AccessLevel" NOT NULL,

    CONSTRAINT "access_role_apps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_role_permissions" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,

    CONSTRAINT "access_role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_access_roles" (
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,

    CONSTRAINT "user_access_roles_pkey" PRIMARY KEY ("userId","roleId")
);

-- CreateTable
CREATE TABLE "user_app_access" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "app" "AppKey" NOT NULL,
    "level" "AccessLevel" NOT NULL,

    CONSTRAINT "user_app_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_permissions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "allow" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "user_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "codeTried" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "departmentId" TEXT,
    "position" TEXT,
    "phone" TEXT,
    "status" "EmployeeStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "app" "AppKey" NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "access_roles_name_key" ON "access_roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "access_role_apps_roleId_app_key" ON "access_role_apps"("roleId", "app");

-- CreateIndex
CREATE UNIQUE INDEX "access_role_permissions_roleId_permission_key" ON "access_role_permissions"("roleId", "permission");

-- CreateIndex
CREATE UNIQUE INDEX "user_app_access_userId_app_key" ON "user_app_access"("userId", "app");

-- CreateIndex
CREATE UNIQUE INDEX "user_permissions_userId_permission_key" ON "user_permissions"("userId", "permission");

-- CreateIndex
CREATE INDEX "login_logs_createdAt_idx" ON "login_logs"("createdAt");

-- CreateIndex
CREATE INDEX "login_logs_userId_createdAt_idx" ON "login_logs"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "departments_name_key" ON "departments"("name");

-- CreateIndex
CREATE UNIQUE INDEX "employees_code_key" ON "employees"("code");

-- CreateIndex
CREATE INDEX "audit_logs_createdAt_idx" ON "audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_refType_refId_idx" ON "audit_logs"("refType", "refId");

-- CreateIndex
CREATE INDEX "notifications_userId_app_readAt_idx" ON "notifications"("userId", "app", "readAt");

-- CreateIndex
CREATE INDEX "notifications_createdAt_idx" ON "notifications"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "users_employeeId_key" ON "users"("employeeId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_role_apps" ADD CONSTRAINT "access_role_apps_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "access_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_role_permissions" ADD CONSTRAINT "access_role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "access_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_access_roles" ADD CONSTRAINT "user_access_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_access_roles" ADD CONSTRAINT "user_access_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "access_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_app_access" ADD CONSTRAINT "user_app_access_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_logs" ADD CONSTRAINT "login_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ════════════════════════════════════════════════════════════════════
-- Data migration: ຍ້າຍຂໍ້ມູນເດີມເຂົ້າໂຄງສ້າງສິດໃໝ່ (ສິດເທົ່າເກົ່າທຸກຄົນ)
-- ════════════════════════════════════════════════════════════════════

-- 1) ພະນັກງານ: user ທຸກຄົນໄດ້ລະຫັດພະນັກງານ. OWNER ຄົນທຳອິດ = E-000, ຈາກນັ້ນຕາມວັນທີສ້າງ
WITH ordered AS (
  SELECT id, name, "createdAt",
         row_number() OVER (ORDER BY (role = 'OWNER') DESC, "createdAt", id) - 1 AS n
  FROM "users"
)
INSERT INTO "employees" ("id", "code", "name", "status", "createdAt", "updatedAt")
SELECT 'emp_' || id,
       'E-' || CASE WHEN n < 1000 THEN lpad(n::text, 3, '0') ELSE n::text END,
       name, 'ACTIVE', "createdAt", CURRENT_TIMESTAMP
FROM ordered;

UPDATE "users" SET "employeeId" = 'emp_' || id;

-- 2) ກຸ່ມສິດ ຈາກ role ເດີມ (OWNER ບໍ່ຕ້ອງມີກຸ່ມ — ເຂົ້າໄດ້ທຸກແອັບສະເໝີ)
INSERT INTO "access_roles" ("id", "name", "note", "createdAt", "updatedAt") VALUES
  ('role_manager',     'ຜູ້ຈັດການ',     'ສ້າງອັດຕະໂນມັດຈາກສິດ ADMIN ເດີມ', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('role_sales_staff', 'ພະນັກງານຂາຍ', 'ສ້າງອັດຕະໂນມັດຈາກສິດ STAFF ເດີມ', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ADMIN ເດີມ: ຈັດການໄດ້ທຸກແອັບ ຍົກເວັ້ນ "ຈັດການສິດ" (OWNER ເທົ່ານັ້ນ)
INSERT INTO "access_role_apps" ("id", "roleId", "app", "level") VALUES
  ('rra_mgr_exec',       'role_manager', 'exec',       'MANAGE'),
  ('rra_mgr_retail',     'role_manager', 'retail',     'MANAGE'),
  ('rra_mgr_wholesale',  'role_manager', 'wholesale',  'MANAGE'),
  ('rra_mgr_purchasing', 'role_manager', 'purchasing', 'MANAGE'),
  ('rra_mgr_warehouse',  'role_manager', 'warehouse',  'MANAGE'),
  ('rra_mgr_delivery',   'role_manager', 'delivery',   'MANAGE'),
  ('rra_mgr_accounting', 'role_manager', 'accounting', 'MANAGE'),
  ('rra_mgr_hr',         'role_manager', 'hr',         'MANAGE'),
  ('rra_mgr_master',     'role_manager', 'master',     'MANAGE'),
  ('rra_mgr_manual',     'role_manager', 'manual',     'VIEW');

-- STAFF ເດີມ: ຂາຍ/ໃບສະເໜີ/ຮັບຊຳລະ (EDIT), ເບິ່ງສະຕັອກ + ພາບລວມ (VIEW), ເພີ່ມ/ແກ້ລູກຄ້າ (EDIT)
INSERT INTO "access_role_apps" ("id", "roleId", "app", "level") VALUES
  ('rra_staff_retail',    'role_sales_staff', 'retail',    'EDIT'),
  ('rra_staff_wholesale', 'role_sales_staff', 'wholesale', 'EDIT'),
  ('rra_staff_warehouse', 'role_sales_staff', 'warehouse', 'VIEW'),
  ('rra_staff_exec',      'role_sales_staff', 'exec',      'VIEW'),
  ('rra_staff_master',    'role_sales_staff', 'master',    'EDIT'),
  ('rra_staff_manual',    'role_sales_staff', 'manual',    'VIEW');

INSERT INTO "user_access_roles" ("userId", "roleId")
SELECT id, 'role_manager' FROM "users" WHERE role = 'ADMIN';

INSERT INTO "user_access_roles" ("userId", "roleId")
SELECT id, 'role_sales_staff' FROM "users" WHERE role = 'STAFF';
