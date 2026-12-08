import { Construction } from "lucide-react";
import { APPS, type AppKey } from "@/core/apps";
import { getT } from "@/core/i18n/server";

/** ໜ້າຂອງແອັບທີ່ຍັງບໍ່ໄດ້ສ້າງ — ບອກວ່າຈະສ້າງໃນໄລຍະໃດ */
export async function ComingSoon({ app: key }: { app: AppKey }) {
  const t = await getT();
  const app = APPS.find((a) => a.key === key)!;
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-8 text-center">
      <Construction className="size-10 text-muted-foreground" />
      <h1 className="text-xl font-bold">{t.apps[key]}</h1>
      <p className="text-muted-foreground">{t.launcher.comingSoonPhase.replace("{phase}", String(app.phase))}</p>
    </div>
  );
}
