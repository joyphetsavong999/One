"use client";

import { Eye } from "lucide-react";
import { useT } from "@/core/i18n/client";

export function ReadOnlyNote() {
  const t = useT();
  return (
    <p className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
      <Eye className="size-4 shrink-0" />
      {t.access.readOnly}
    </p>
  );
}
