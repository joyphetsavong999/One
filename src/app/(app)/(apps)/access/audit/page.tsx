import { format } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getT } from "@/core/i18n/server";
import { listAuditLogs } from "@/modules/access/queries";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.auditLog} — ${t.appName}` };
}

export default async function AuditPage() {
  const [t, logs] = await Promise.all([getT(), listAuditLogs()]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.auditLog}</h1>
      <p className="text-xs text-muted-foreground">{t.access.latest200}</p>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.access.time}</TableHead>
              <TableHead>{t.access.actor}</TableHead>
              <TableHead>{t.access.action}</TableHead>
              <TableHead>{t.access.target}</TableHead>
              <TableHead>{t.access.detail}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-xs">{format(l.createdAt, "dd/MM/yyyy HH:mm:ss")}</TableCell>
                <TableCell>{l.actor ?? t.access.system}</TableCell>
                <TableCell className="font-mono text-xs">{l.action}</TableCell>
                <TableCell>{l.target ?? "—"}</TableCell>
                <TableCell className="max-w-96 truncate font-mono text-xs text-muted-foreground" title={l.detail ? JSON.stringify(l.detail) : ""}>
                  {l.detail ? JSON.stringify(l.detail) : "—"}
                </TableCell>
              </TableRow>
            ))}
            {logs.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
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
