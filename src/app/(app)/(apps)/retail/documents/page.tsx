import Link from "next/link";
import { format } from "date-fns";
import { FileText, FilePen } from "lucide-react";
import { prisma } from "@/core/db/prisma";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getT } from "@/core/i18n/server";
import { DOC_CONFIG, isDocType } from "@/modules/sales/lib/print";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.documents} — ${t.appName}` };
}

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const t = await getT();
  const { kind } = await searchParams;
  const filter: "SALE" | "QUOTE" | null =
    kind === "SALE" ? "SALE" : kind === "QUOTE" ? "QUOTE" : null;

  const docs = await prisma.printedDoc.findMany({
    where:
      filter === "SALE"
        ? { saleId: { not: null } }
        : filter === "QUOTE"
          ? { quoteId: { not: null } }
          : {},
    select: {
      id: true,
      docType: true,
      createdAt: true,
      sale: { select: { code: true } },
      quote: { select: { code: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });

  const tabs: { label: string; value: string | null }[] = [
    { label: t.all, value: null },
    { label: t.menu.sales, value: "SALE" },
    { label: t.menu.quotes, value: "QUOTE" },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.documents}</h1>

      <div className="flex gap-1">
        {tabs.map((tab) => (
          <Button
            key={tab.value ?? "all"}
            asChild
            size="sm"
            variant={filter === tab.value ? "default" : "outline"}
          >
            <Link href={tab.value ? `/retail/documents?kind=${tab.value}` : "/retail/documents"}>
              {tab.label}
            </Link>
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t.printed.printedAt}</TableHead>
                <TableHead>{t.sale.code}</TableHead>
                <TableHead>{t.printed.docType}</TableHead>
                <TableHead>{t.printed.printedBy}</TableHead>
                <TableHead className="text-right">{t.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {docs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    {t.printed.empty}
                  </TableCell>
                </TableRow>
              )}
              {docs.map((d) => {
                const code = d.sale?.code ?? d.quote?.code ?? "—";
                const typeLabel = isDocType(d.docType)
                  ? DOC_CONFIG[d.docType].title
                  : d.docType;
                return (
                  <TableRow key={d.id}>
                    <TableCell className="whitespace-nowrap text-sm">
                      {format(d.createdAt, "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{code}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="gap-1">
                        {d.quote ? (
                          <FilePen className="size-3" />
                        ) : (
                          <FileText className="size-3" />
                        )}
                        {typeLabel}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {d.user.name}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/archive/${d.id}`} target="_blank">
                          {t.printed.viewDoc}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
