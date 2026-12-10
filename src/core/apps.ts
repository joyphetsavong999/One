// App registry: 11 ແອັບຂອງລະບົບ + ເມນູ (ມີໄອຄອນທຸກລາຍການ) ຂອງແຕ່ລະແອັບ.
// ແຕ່ລະເມນູກຳນົດລະດັບສິດຂັ້ນຕ່ຳໃນແອັບນັ້ນ (VIEW/EDIT/MANAGE). ສິດຈິງມາຈາກ core/access/permissions.ts
import {
  Archive,
  PackageMinus,
  FileSpreadsheet,
  Lock,
  HandCoins,
  Banknote,
  ListTree,
  NotebookPen,
  TriangleAlert,
  ListChecks,
  Scale,
  PackageCheck,
  Lightbulb,
  Building2,
  CalendarDays,
  BookOpen,
  Boxes,
  ChartColumn,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Database,
  FilePen,
  FileText,
  History,
  IdCard,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogIn,
  type LucideIcon,
  Package,
  Receipt,
  Route,
  Settings,
  SlidersHorizontal,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Truck,
  UserCog,
  Users,
  Wallet,
  Warehouse,
  ScanBarcode,
} from "lucide-react";
import type { Dict } from "@/core/i18n/lo";
import { canApp, canPriceCheck, type Access, type AccessLevel } from "@/core/access/permissions";

import type { AppKey } from "@one/domain/apps";
export type { AppKey };

export type MenuKey = keyof Dict["menu"];

export type NavItem = {
  href: string;
  labelKey: MenuKey; // ແປຜ່ານ t.menu[labelKey] ຕອນ render
  icon: LucideIcon;
  level?: AccessLevel; // ລະດັບຂັ້ນຕ່ຳໃນແອັບນີ້ (ບໍ່ລະບຸ = VIEW)
  mobile?: boolean; // ສະແດງໃນ bottom nav ມືຖື
  exact?: boolean; // active ສະເພາະ URL ກົງກັນ (ໃຊ້ກັບໜ້າ root ຂອງແອັບ)
  /** ກົດສິດພິເສດ ແທນການກວດລະດັບ (ເຊັ່ນ ກວດລາຄາ: ສິດຂາຍ ຫຼືສິດ retail.priceCheck) */
  allow?: (access: Access) => boolean;
};

export type AppDef = {
  key: AppKey;
  href: string; // root ຂອງແອັບ
  icon: LucideIcon;
  /** ສີພື້ນໄອຄອນໃນ launcher (ສີຮອງ). ສີຫຼັກຂອງລະບົບຍັງແມ່ນ --primary */
  color: string;
  phase: number; // ໄລຍະທີ່ສ້າງແອັບນີ້ (ສະແດງ "ກຳລັງພັດທະນາ" ຖ້າຍັງບໍ່ພ້ອມ)
  ready: boolean;
  /** ທຸກຄົນທີ່ login ເປີດໄດ້ (ບໍ່ຕ້ອງໃຫ້ສິດ) — ໃຊ້ກັບຄູ່ມື */
  everyone?: boolean;
  items: NavItem[];
};

export const APPS: AppDef[] = [
  {
    key: "retail",
    href: "/retail",
    icon: ShoppingCart,
    color: "#2D67E4",
    phase: 1,
    ready: true,
    items: [
      { href: "/retail/pos", labelKey: "pos", icon: ShoppingCart, level: "EDIT", mobile: true },
      { href: "/retail/sales", labelKey: "sales", icon: FileText, mobile: true },
      { href: "/retail/documents", labelKey: "documents", icon: Archive },
      { href: "/retail/shifts", labelKey: "shifts", icon: Clock, mobile: true },
      { href: "/retail/price-check", labelKey: "priceCheck", icon: ScanBarcode, mobile: true, allow: canPriceCheck },
      { href: "/retail/returns", labelKey: "returns", icon: PackageMinus },
      { href: "/retail/debtors", labelKey: "debtors", icon: Wallet },
      { href: "/retail/report", labelKey: "dailyReport", icon: ChartColumn },
    ],
  },
  {
    key: "wholesale",
    href: "/wholesale",
    icon: Boxes,
    color: "#8A5A12",
    phase: 1,
    ready: true,
    items: [
      { href: "/wholesale/quotes", labelKey: "quotes", icon: FilePen, mobile: true },
      { href: "/wholesale/orders", labelKey: "orders", icon: ClipboardCheck, mobile: true },
      { href: "/wholesale/debtors", labelKey: "debtors", icon: Wallet, mobile: true },
    ],
  },
  {
    key: "purchasing",
    href: "/purchasing",
    icon: ShoppingBag,
    color: "#6B5B1F",
    phase: 1,
    ready: true,
    items: [
      { href: "/purchasing/purchases", labelKey: "purchases", icon: Truck, mobile: true },
      { href: "/purchasing/requests", labelKey: "requests", icon: ClipboardList, mobile: true },
      { href: "/purchasing/reorder", labelKey: "reorder", icon: Lightbulb, mobile: true },
      { href: "/purchasing/prices", labelKey: "prices", icon: Scale },
      { href: "/purchasing/suppliers", labelKey: "suppliers", icon: Building2, mobile: true },
    ],
  },
  {
    key: "warehouse",
    href: "/warehouse",
    icon: Warehouse,
    color: "#2F6B5E",
    phase: 1,
    ready: true,
    items: [
      { href: "/warehouse/stock", labelKey: "stock", icon: Warehouse, mobile: true },
      { href: "/warehouse/receiving", labelKey: "receiving", icon: PackageCheck, mobile: true },
      { href: "/warehouse/counts", labelKey: "counts", icon: ListChecks, mobile: true },
      { href: "/warehouse/picking", labelKey: "picking", icon: ClipboardCheck },
      { href: "/warehouse/alerts", labelKey: "alerts", icon: TriangleAlert, mobile: true },
    ],
  },
  {
    key: "delivery",
    href: "/delivery",
    icon: Route,
    color: "#1F5F8B",
    phase: 3,
    ready: true,
    items: [
      { href: "/delivery", labelKey: "deliveryBoard", icon: ClipboardList, mobile: true, exact: true },
      { href: "/delivery/trips", labelKey: "trips", icon: Route, mobile: true },
      { href: "/delivery/driver", labelKey: "driverApp", icon: Smartphone, level: "EDIT", mobile: true },
      { href: "/delivery/vehicles", labelKey: "vehicles", icon: Truck },
    ],
  },
  {
    key: "accounting",
    href: "/accounting",
    icon: Landmark,
    color: "#5B4B8A",
    phase: 2,
    ready: true,
    items: [
      { href: "/accounting/journal", labelKey: "journal", icon: NotebookPen, mobile: true },
      { href: "/accounting/accounts", labelKey: "accounts", icon: ListTree },
      { href: "/accounting/cash", labelKey: "cashbank", icon: Banknote, mobile: true },
      { href: "/accounting/payables", labelKey: "payables", icon: HandCoins },
      { href: "/accounting/expenses", labelKey: "expenses", icon: Receipt, mobile: true },
      { href: "/accounting/statements", labelKey: "statements", icon: FileSpreadsheet, mobile: true },
      { href: "/accounting/periods", labelKey: "periods", icon: Lock, level: "MANAGE" },
    ],
  },
  {
    key: "hr",
    href: "/hr",
    icon: IdCard,
    color: "#8A3B5B",
    phase: 4,
    ready: true,
    items: [
      { href: "/hr/attendance", labelKey: "attendance", icon: Clock, mobile: true },
      { href: "/hr/leave", labelKey: "leave", icon: CalendarDays, mobile: true },
      { href: "/hr/employees", labelKey: "employees", icon: Users, mobile: true },
      { href: "/hr/departments", labelKey: "departments", icon: Building2 },
      { href: "/hr/payroll", labelKey: "payroll", icon: Wallet, level: "MANAGE", mobile: true },
    ],
  },
  {
    key: "exec",
    href: "/exec",
    icon: ChartColumn,
    color: "#3F4B8C",
    phase: 5,
    ready: true,
    items: [
      { href: "/exec", labelKey: "dashboard", icon: LayoutDashboard, mobile: true, exact: true },
      { href: "/exec/reports", labelKey: "reports", icon: ChartColumn, level: "MANAGE", mobile: true },
    ],
  },
  {
    key: "master",
    href: "/master",
    icon: Database,
    color: "#4A5158",
    phase: 0,
    ready: true,
    items: [
      { href: "/master/products", labelKey: "products", icon: Package, mobile: true },
      { href: "/master/customers", labelKey: "customers", icon: Users, mobile: true },
      { href: "/master/settings", labelKey: "settings", icon: Settings, level: "MANAGE" },
    ],
  },
  {
    key: "access",
    href: "/access",
    icon: ShieldCheck,
    color: "#7A2E1F",
    phase: 0,
    ready: true,
    // ທຸກຄົນທີ່ມີສິດ VIEW ເບິ່ງໄດ້ · ແກ້ໄຂໄດ້ສະເພາະເຈົ້າຂອງຮ້ານ (requireOwner ໃນ actions)
    items: [
      { href: "/access/roles", labelKey: "accessRoles", icon: ShieldCheck, mobile: true },
      { href: "/access/users", labelKey: "users", icon: UserCog, mobile: true },
      { href: "/access/user-access", labelKey: "userAccess", icon: SlidersHorizontal, mobile: true },
      { href: "/access/passwords", labelKey: "passwords", icon: KeyRound, level: "MANAGE" },
      { href: "/access/login-history", labelKey: "loginHistory", icon: LogIn, mobile: true },
      { href: "/access/audit", labelKey: "auditLog", icon: History },
    ],
  },
  {
    key: "manual",
    href: "/manual",
    icon: BookOpen,
    color: "#2E6A8A",
    phase: 5,
    ready: true,
    everyone: true,
    items: [{ href: "/manual", labelKey: "manual", icon: BookOpen, mobile: true }],
  },
];

function canSee(app: AppDef, item: NavItem, access: Access) {
  if (item.allow) return item.allow(access);
  if (app.everyone && (item.level ?? "VIEW") === "VIEW") return true;
  return canApp(access, app.key, item.level ?? "VIEW");
}

/** ເມນູຂອງແອັບທີ່ຜູ້ໃຊ້ເຫັນ */
export function appItemsFor(app: AppDef, access: Access): NavItem[] {
  return app.items.filter((item) => canSee(app, item, access));
}

/** ແອັບທີ່ຜູ້ໃຊ້ເຂົ້າໄດ້ (ມີຢ່າງໜ້ອຍ 1 ເມນູ) — ໃຊ້ໃນ launcher */
export function appsFor(access: Access): AppDef[] {
  return APPS.filter((app) => appItemsFor(app, access).length > 0);
}

/** ຫາແອັບຈາກ URL (ເຊັ່ນ /retail/pos → retail) */
export function appForPath(pathname: string): AppDef | undefined {
  return APPS.find((a) => pathname === a.href || pathname.startsWith(a.href + "/"));
}

/** ໜ້າທຳອິດຂອງແອັບທີ່ຜູ້ໃຊ້ເຂົ້າໄດ້ */
export function appEntryHref(app: AppDef, access: Access): string | undefined {
  return appItemsFor(app, access)[0]?.href;
}

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

/** ຜູ້ໃຊ້ເຂົ້າ URL ນີ້ໄດ້ບໍ່ — ໃຊ້ໃນ proxy */
export function canAccessPath(pathname: string, access: Access): boolean {
  const app = appForPath(pathname);
  if (!app) return true; // ບໍ່ແມ່ນໜ້າຂອງແອັບ (launcher, print, api…)
  const item = app.items
    .filter((i) => isActive(i, pathname))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (item) return canSee(app, item, access);
  // root ຂອງແອັບ (/retail) → ເຂົ້າໄດ້ຖ້າມີຢ່າງໜ້ອຍ 1 ເມນູ (proxy ຈະສົ່ງໄປເມນູທຳອິດ)
  if (pathname === app.href) return appItemsFor(app, access).length > 0;
  return false;
}
