// App registry: 11 ແອັບຂອງລະບົບ + ເມນູ (ມີໄອຄອນທຸກລາຍການ) ຂອງແຕ່ລະແອັບ.
// ແທນ nav.ts ເກົ່າ. ຕອນນີ້ກັ່ນຕອງຕາມ role (OWNER/ADMIN/STAFF) ໃຫ້ສິດເທົ່າເກົ່າ;
// ໄລຍະ 0b-4 ຈະປ່ຽນເປັນສິດລາຍແອັບ (UserAppAccess / ກຸ່ມສິດ).
import {
  Archive,
  BookOpen,
  Boxes,
  ChartColumn,
  ClipboardList,
  Contact,
  Database,
  FilePen,
  FileText,
  IdCard,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  Package,
  Receipt,
  Route,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserCog,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import type { Dict } from "@/core/i18n/lo";
import type { AppRole } from "@/types/next-auth";

export type AppKey =
  | "exec"
  | "retail"
  | "wholesale"
  | "purchasing"
  | "warehouse"
  | "delivery"
  | "accounting"
  | "hr"
  | "master"
  | "access"
  | "manual";

export type MenuKey = keyof Dict["menu"];

export type NavItem = {
  href: string;
  labelKey: MenuKey; // ແປຜ່ານ t.menu[labelKey] ຕອນ render
  icon: LucideIcon;
  roles?: AppRole[]; // ບໍ່ລະບຸ = ທຸກ role
  mobile?: boolean; // ສະແດງໃນ bottom nav ມືຖື
  exact?: boolean; // active ສະເພາະ URL ກົງກັນ (ໃຊ້ກັບໜ້າ root ຂອງແອັບ)
};

export type AppDef = {
  key: AppKey;
  href: string; // root ຂອງແອັບ
  icon: LucideIcon;
  /** ສີພື້ນໄອຄອນໃນ launcher (ສີຮອງ). ສີຫຼັກຂອງລະບົບຍັງແມ່ນ --primary */
  color: string;
  phase: number; // ໄລຍະທີ່ສ້າງແອັບນີ້ (ສະແດງ "ກຳລັງພັດທະນາ" ຖ້າຍັງບໍ່ພ້ອມ)
  ready: boolean;
  items: NavItem[];
};

const MGR: AppRole[] = ["OWNER", "ADMIN"];

export const APPS: AppDef[] = [
  {
    key: "retail",
    href: "/retail",
    icon: ShoppingCart,
    color: "#2D67E4",
    phase: 1,
    ready: true,
    items: [
      { href: "/retail/pos", labelKey: "pos", icon: ShoppingCart, mobile: true },
      { href: "/retail/sales", labelKey: "sales", icon: FileText, mobile: true },
      { href: "/retail/documents", labelKey: "documents", icon: Archive },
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
      { href: "/purchasing/purchases", labelKey: "purchases", icon: Truck, roles: MGR, mobile: true },
      { href: "/purchasing/suppliers", labelKey: "suppliers", icon: ClipboardList, roles: MGR, mobile: true },
    ],
  },
  {
    key: "warehouse",
    href: "/warehouse",
    icon: Warehouse,
    color: "#2F6B5E",
    phase: 1,
    ready: true,
    items: [{ href: "/warehouse/stock", labelKey: "stock", icon: Warehouse, mobile: true }],
  },
  {
    key: "delivery",
    href: "/delivery",
    icon: Route,
    color: "#1F5F8B",
    phase: 3,
    ready: false,
    items: [{ href: "/delivery", labelKey: "comingSoon", icon: Route, roles: MGR, exact: true }],
  },
  {
    key: "accounting",
    href: "/accounting",
    icon: Landmark,
    color: "#5B4B8A",
    phase: 2,
    ready: true,
    items: [{ href: "/accounting/expenses", labelKey: "expenses", icon: Receipt, roles: MGR, mobile: true }],
  },
  {
    key: "hr",
    href: "/hr",
    icon: IdCard,
    color: "#8A3B5B",
    phase: 4,
    ready: false,
    items: [{ href: "/hr", labelKey: "comingSoon", icon: IdCard, roles: MGR, exact: true }],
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
      { href: "/exec/reports", labelKey: "reports", icon: ChartColumn, roles: MGR, mobile: true },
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
      { href: "/master/settings", labelKey: "settings", icon: Settings, roles: MGR },
    ],
  },
  {
    key: "access",
    href: "/access",
    icon: ShieldCheck,
    color: "#7A2E1F",
    phase: 0,
    ready: true,
    items: [{ href: "/access/users", labelKey: "users", icon: UserCog, roles: ["OWNER"], mobile: true }],
  },
  {
    key: "manual",
    href: "/manual",
    icon: BookOpen,
    color: "#2E6A8A",
    phase: 5,
    ready: false,
    items: [{ href: "/manual", labelKey: "comingSoon", icon: Contact, exact: true }],
  },
];

function roleCanSee(item: NavItem, role: AppRole) {
  return !item.roles || item.roles.includes(role);
}

/** ເມນູຂອງແອັບທີ່ role ນີ້ເຫັນ */
export function appItemsForRole(app: AppDef, role: AppRole): NavItem[] {
  return app.items.filter((item) => roleCanSee(item, role));
}

/** ແອັບທີ່ role ນີ້ເຂົ້າໄດ້ (ມີຢ່າງໜ້ອຍ 1 ເມນູ) — ໃຊ້ໃນ launcher */
export function appsForRole(role: AppRole): AppDef[] {
  return APPS.filter((app) => appItemsForRole(app, role).length > 0);
}

/** ຫາແອັບຈາກ URL (ເຊັ່ນ /retail/pos → retail) */
export function appForPath(pathname: string): AppDef | undefined {
  return APPS.find((a) => pathname === a.href || pathname.startsWith(a.href + "/"));
}

/** ໜ້າທຳອິດຂອງແອັບທີ່ role ນີ້ເຂົ້າໄດ້ */
export function appEntryHref(app: AppDef, role: AppRole): string | undefined {
  return appItemsForRole(app, role)[0]?.href;
}

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(item.href + "/");
}

/** URL ໃດທີ່ role ນີ້ເຂົ້າບໍ່ໄດ້ — ໃຊ້ໃນ proxy (edge-safe: ບໍ່ import prisma) */
export function canAccessPath(pathname: string, role: AppRole): boolean {
  const app = appForPath(pathname);
  if (!app) return true; // ບໍ່ແມ່ນໜ້າຂອງແອັບ (launcher, print, api…)
  const items = app.items
    .filter((i) => isActive(i, pathname) || (i.exact && pathname === app.href))
    .sort((a, b) => b.href.length - a.href.length);
  const item = items[0];
  if (item) return roleCanSee(item, role);
  // root ຂອງແອັບ (/retail) → ເຂົ້າໄດ້ຖ້າມີຢ່າງໜ້ອຍ 1 ເມນູ (ຈະ redirect ໄປເມນູທຳອິດ)
  if (pathname === app.href) return appItemsForRole(app, role).length > 0;
  return false;
}
