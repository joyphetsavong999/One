import {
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
import { t } from "@/lib/i18n/lo";
import type { AppRole } from "@/types/next-auth";

export type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: AppRole[]; // ไม่ระบุ = ทุก role
  mobile?: boolean; // แสดงใน bottom nav มือถือ
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: t.menu.dashboard, icon: LayoutDashboard, mobile: true },
  { href: "/pos", label: t.menu.pos, icon: ShoppingCart, mobile: true },
  { href: "/products", label: t.menu.products, icon: Package, mobile: true },
  { href: "/stock", label: t.menu.stock, icon: Warehouse, mobile: true },
  { href: "/purchases", label: t.menu.purchases, icon: Truck, roles: ["OWNER", "ADMIN"] },
  { href: "/sales", label: t.menu.sales, icon: FileText },
  { href: "/quotes", label: t.menu.quotes, icon: FilePen },
  { href: "/debtors", label: t.menu.debtors, icon: Wallet },
  { href: "/customers", label: t.menu.customers, icon: Users },
  { href: "/suppliers", label: t.menu.suppliers, icon: ClipboardList, roles: ["OWNER", "ADMIN"] },
  { href: "/expenses", label: t.menu.expenses, icon: Receipt, roles: ["OWNER", "ADMIN"] },
  { href: "/reports", label: t.menu.reports, icon: ChartColumn, roles: ["OWNER", "ADMIN"] },
  { href: "/users", label: t.menu.users, icon: UserCog, roles: ["OWNER"] },
  { href: "/settings", label: t.menu.settings, icon: Settings, roles: ["OWNER", "ADMIN"] },
];

export function navItemsForRole(role: AppRole): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
