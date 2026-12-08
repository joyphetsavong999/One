"use client";

import { Check, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LANGS, LANG_LABEL } from "@/core/i18n/config";
import { useLang, useSetLang } from "@/core/i18n/client";

export function LangSwitcher() {
  const lang = useLang();
  const setLang = useSetLang();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          <Globe className="size-4" />
          <span className="hidden sm:inline">{LANG_LABEL[lang]}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LANGS.map((l) => (
          <DropdownMenuItem key={l} onClick={() => setLang(l)}>
            <Check className={l === lang ? "size-4" : "size-4 opacity-0"} />
            {LANG_LABEL[l]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
