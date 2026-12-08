"use client";

import { useTransition } from "react";
import { Globe, LogOut, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout } from "@/core/auth/actions";
import { LANGS, LANG_LABEL, isLang } from "@/core/i18n/config";
import { useLang, useSetLang, useT } from "@/core/i18n/client";
import type { AppRole } from "@/types/next-auth";

/**
 * ໄອຄອນຜູ້ໃຊ້ໃນ header: ກົດແລ້ວເປີດເມນູ
 * ຊື່ + ຊື່ຜູ້ໃຊ້ + ສິດ → ພາສາ (dropdown) → ອອກຈາກລະບົບ.
 * ບໍ່ມີ "ປ່ຽນລະຫັດຜ່ານ" — ປ່ຽນໄດ້ແຕ່ໃນແອັບຈັດການສິດເທົ່ານັ້ນ.
 */
export function UserMenu({
  name,
  username,
  role,
}: {
  name: string;
  username: string;
  role: AppRole;
}) {
  const t = useT();
  const lang = useLang();
  const setLang = useSetLang();
  const [pending, startTransition] = useTransition();
  const roleLabel: Record<AppRole, string> = {
    OWNER: t.user.roleOwner,
    ADMIN: t.user.roleAdmin,
    STAFF: t.user.roleStaff,
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon-lg"
          className="size-10 rounded-full"
          aria-label={`${t.shell.userMenu}: ${name}`}
          title={name}
        >
          <UserRound className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex items-center gap-3 py-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
            <UserRound className="size-5" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{name}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">
              {username} · {roleLabel[role]}
            </span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="min-h-10">
            <Globe className="size-4" />
            <span>{t.shell.language}</span>
            <span className="ml-auto text-xs text-muted-foreground">{LANG_LABEL[lang]}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={lang}
              onValueChange={(v) => {
                if (isLang(v)) setLang(v);
              }}
            >
              {LANGS.map((l) => (
                <DropdownMenuRadioItem key={l} value={l} className="min-h-10">
                  {LANG_LABEL[l]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="min-h-10"
          disabled={pending}
          onSelect={() => startTransition(() => logout())}
        >
          <LogOut className="size-4" />
          {t.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
