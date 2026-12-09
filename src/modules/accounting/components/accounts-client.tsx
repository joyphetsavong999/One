"use client";

import { useState } from "react";
import { Lock, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useT } from "@/core/i18n/client";
import { AccountForm } from "@/modules/accounting/components/ledger-forms";

type Acc = { id: string; code: string; name: string; type: string; parentId: string | null; isSystem: boolean; isActive: boolean };

export function AccountsClient({ accounts, canManage }: { accounts: Acc[]; canManage: boolean }) {
  const t = useT();
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      {canManage && (
        <div className="rounded-xl border bg-card p-3">
          <AccountForm accounts={accounts} />
        </div>
      )}
      <div className="divide-y rounded-xl border bg-card">
        {accounts.map((a) =>
          editing === a.id ? (
            <div key={a.id} className="p-3">
              <AccountForm accounts={accounts} editing={a} onDone={() => setEditing(null)} />
            </div>
          ) : (
            <div key={a.id} className={`flex items-center gap-3 px-3 py-2 text-sm ${a.parentId ? "pl-8" : "bg-muted/40 font-semibold"}`}>
              <span className="w-14 font-mono">{a.code}</span>
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              <Badge variant="outline">{t.acc[a.type as "ASSET"]}</Badge>
              {a.isSystem && <Lock className="size-3.5 text-muted-foreground" aria-label={t.acc.system} />}
              {canManage && (
                <Button variant="ghost" size="icon" aria-label={t.edit} onClick={() => setEditing(a.id)}>
                  <Pencil className="size-4" />
                </Button>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
}
