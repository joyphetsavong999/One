"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { format } from "date-fns";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { appForPath } from "@/core/apps";
import { useT } from "@/core/i18n/client";
import type { Dict } from "@/core/i18n/lo";
import { markAllNotificationsRead, markNotificationRead } from "@/core/notifications-actions";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  type: string;
  title: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

const POLL_MS = 60_000;

function message(t: Dict, item: Item): string {
  if (item.type === "stock.low") return t.notify.stockLow.replace("{name}", item.title);
  if (item.type === "login.failed") return t.notify.loginFailed.replace("{name}", item.title);
  if (item.type === "shift.diff") return t.notify.shiftDiff.replace("{name}", item.title);
  if (item.type === "po.pending") return t.notify.poPending.replace("{name}", item.title);
  if (item.type === "po.toReceive") return t.notify.poToReceive.replace("{name}", item.title);
  if (item.type === "pr.new") return t.notify.prNew.replace("{name}", item.title);
  if (item.type === "trip.assigned") return t.notify.tripAssigned.replace("{name}", item.title);
  if (item.type === "trip.done") return t.notify.tripDone.replace("{name}", item.title);
  if (item.type === "stop.failed") return t.notify.stopFailed.replace("{name}", item.title);
  if (item.type === "leave.request") return t.notify.leaveRequest.replace("{name}", item.title);
  if (item.type === "leave.decided") return t.notify.leaveDecided.replace("{name}", item.title);
  if (item.type === "return.scrap") return t.notify.returnScrap.replace("{name}", item.title);
  if (item.type === "stock.oversell") return t.notify.stockOversell.replace("{name}", item.title);
  return item.title;
}

/** ກະດິ່ງແຈ້ງເຕືອນ: ສະແດງສະເພາະແຈ້ງເຕືອນຂອງແອັບປັດຈຸບັນ, ອັບເດດທຸກ 60 ວິນາທີ */
export function NotificationBell() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const app = appForPath(pathname);
  const appKey = app?.key;
  const [data, setData] = useState<{ unread: number; items: Item[] }>({ unread: 0, items: [] });
  const [, startTransition] = useTransition();

  // ດຶງຂໍ້ມູນ (ບໍ່ setState ຢູ່ນີ້ — ກັນ setState ໃນ effect ແບບ synchronous)
  const fetchData = useCallback(async (): Promise<{ unread: number; items: Item[] } | null> => {
    if (!appKey) return null;
    try {
      const res = await fetch(`/api/notifications?app=${appKey}`, { cache: "no-store" });
      return res.ok ? await res.json() : null;
    } catch {
      return null; // ອອບໄລນ໌ຊົ່ວຄາວ — ລອງໃໝ່ຮອບໜ້າ
    }
  }, [appKey]);

  const load = useCallback(async () => {
    const d = await fetchData();
    if (d) setData(d);
  }, [fetchData]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const d = await fetchData();
      if (d && !cancelled) setData(d);
    };
    run();
    const timer = setInterval(run, POLL_MS);
    window.addEventListener("focus", run);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", run);
    };
  }, [fetchData]);

  if (!appKey) return null;
  const label =
    data.unread > 0 ? t.notify.bellUnread.replace("{n}", String(data.unread)) : t.notify.bell;

  return (
    <DropdownMenu onOpenChange={(open) => open && load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="relative size-10" aria-label={label} title={t.notify.bell}>
          <Bell className="size-5" />
          {data.unread > 0 && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold text-white"
            >
              {data.unread > 99 ? "99+" : data.unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <span>{t.notify.bell}</span>
          {data.unread > 0 && (
            <button
              type="button"
              className="min-h-8 rounded px-1 text-xs font-medium text-primary hover:underline"
              onClick={(e) => {
                e.preventDefault();
                startTransition(async () => {
                  await markAllNotificationsRead(appKey);
                  await load();
                });
              }}
            >
              {t.notify.markAllRead}
            </button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {data.items.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">{t.notify.empty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {data.items.map((item) => (
              <DropdownMenuItem
                key={item.id}
                className={cn("flex items-start gap-2 py-2", !item.readAt && "bg-primary/5")}
                onSelect={() =>
                  startTransition(async () => {
                    if (!item.readAt) await markNotificationRead(item.id);
                    if (item.link) router.push(item.link);
                    await load();
                  })
                }
              >
                <span
                  aria-hidden
                  className={cn("mt-1.5 size-2 shrink-0 rounded-full", item.readAt ? "bg-transparent" : "bg-primary")}
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm leading-snug whitespace-normal">{message(t, item)}</span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
