import {
  Archive,
  ChartColumn,
  ClipboardList,
  FilePen,
  FileText,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  UserCog,
  Warehouse,
  Wallet,
} from "lucide-react";
import type { Dict } from "@/core/i18n/lo";
import type { AppRole } from "@/types/next-auth";

export type MenuKey = keyof Dict["menu"];

export type NavItem = {
  href: string;
  labelKey: MenuKey; // ແປຜ່ານ t.menu[labelKey] ຕອນ render — ຮອງຮັບຫຼາຍພາສາ
  icon: typeof LayoutDashboard;
  roles?: AppRole[]; // ไม่ระบุ = ทุก role
  mobile?: boolean; // แสดงใน bottom nav มือถือ
};

export type NavGroup = {
  labelKey: MenuKey;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: "groupMain",
    items: [
      { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboard, mobile: true },
      { href: "/pos", labelKey: "pos", icon: ShoppingCart, mobile: true },
      { href: "/sales", labelKey: "sales", icon: FileText },
      { href: "/quotes", labelKey: "quotes", icon: FilePen },
      { href: "/documents", labelKey: "documents", icon: Archive },
      { href: "/debtors", labelKey: "debtors", icon: Wallet },
    ],
  },
  {
    labelKey: "groupStock",
    items: [
      { href: "/products", labelKey: "products", icon: Package, mobile: true },
      { href: "/stock", labelKey: "stock", icon: Warehouse, mobile: true },
      { href: "/purchases", labelKey: "purchases", icon: Truck, roles: ["OWNER", "ADMIN"] },
    ],
  },
  {
    labelKey: "groupPartners",
    items: [
      { href: "/customers", labelKey: "customers", icon: Users },
      { href: "/suppliers", labelKey: "suppliers", icon: ClipboardList, roles: ["OWNER", "ADMIN"] },
    ],
  },
  {
    labelKey: "groupSystem",
    items: [
      { href: "/expenses", labelKey: "expenses", icon: Receipt, roles: ["OWNER", "ADMIN"] },
      { href: "/reports", labelKey: "reports", icon: ChartColumn, roles: ["OWNER", "ADMIN"] },
      { href: "/users", labelKey: "users", icon: UserCog, roles: ["OWNER"] },
      { href: "/settings", labelKey: "settings", icon: Settings, roles: ["OWNER", "ADMIN"] },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

function roleCanSee(item: NavItem, role: AppRole) {
  return !item.roles || item.roles.includes(role);
}

export function navItemsForRole(role: AppRole): NavItem[] {
  return NAV_ITEMS.filter((item) => roleCanSee(item, role));
}

/** ກຸ່ມເມນູສຳລັບ sidebar — ຕັດກຸ່ມທີ່ບໍ່ມີລາຍການອອກ */
export function navGroupsForRole(role: AppRole): NavGroup[] {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => roleCanSee(item, role)),
  })).filter((g) => g.items.length > 0);
}
