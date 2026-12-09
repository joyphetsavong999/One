"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** ປຸ່ມພິມໜ້າປັດຈຸບັນ (ໃຊ້ CSS print ຂອງ browser) */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="outline" size="sm" onClick={() => window.print()} className="print:hidden">
      <Printer className="size-4" />
      {label}
    </Button>
  );
}
