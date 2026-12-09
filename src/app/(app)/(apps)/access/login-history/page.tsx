import Link from "next/link";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getT } from "@/core/i18n/server";
import { listLoginLogs } from "@/modules/access/queries";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.loginHistory} — ${t.appName}` };
}

export default async function LoginHistoryPage({ searchParams }: { searchParams: Promise<{ failed?: string }> }) {
  const onlyFailed = (await searchParams).failed === "1";
  const [t, logs] = await Promise.all([getT(), listLoginLogs(onlyFailed)]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{t.menu.loginHistory}</h1>
        <div className="flex gap-2">
          <Button asChild size="sm" variant={onlyFailed ? "outline" : "default"}>
            <Link href="/access/login-history">{t.all}</Link>
          </Button>
          <Button asChild size="sm" variant={onlyFailed ? "default" : "outline"}>
            <Link href="/access/login-history?failed=1">{t.access.onlyFailed}</Link>
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t.access.latest200}</p>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.access.time}</TableHead>
              <TableHead>{t.access.codeTried}</TableHead>
              <TableHead>{t.access.employee}</TableHead>
              <TableHead>{t.access.result}</TableHead>
              <TableHead>{t.access.ip}</TableHead>
              <TableHead>{t.access.device}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-xs">{format(l.createdAt, "dd/MM/yyyy HH:mm:ss")}</TableCell>
                <TableCell className="font-mono text-xs">{l.codeTried}</TableCell>
                <TableCell>
                  {l.user ? `${l.user.employee?.code ? l.user.employee.code + " · " : ""}${l.user.name}` : "—"}
                </TableCell>
                <TableCell>
                  {l.success ? (
                    <Badge variant="outline">{t.access.success}</Badge>
                  ) : (
                    <Badge variant="destructive">{t.access.failed}</Badge>
                  )}
                </TableCell>
                <TableCell className="font-mono text-xs">{l.ip ?? "—"}</TableCell>
                <TableCell className="max-w-64 truncate text-xs text-muted-foreground" title={l.userAgent ?? ""}>
                  {l.userAgent ?? "—"}
                </TableCell>
              </TableRow>
            ))}
            {logs.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {t.noData}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
