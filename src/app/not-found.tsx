import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getT } from "@/core/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <SearchX className="size-10 text-muted-foreground" />
      <h1 className="text-xl font-bold">{t.notFoundTitle}</h1>
      <Button asChild>
        <Link href="/dashboard">{t.backHome}</Link>
      </Button>
    </div>
  );
}
