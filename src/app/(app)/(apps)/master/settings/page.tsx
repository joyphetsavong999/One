import { settingsPage } from "@/modules/master/queries";
import { getT } from "@/core/i18n/server";
import { SettingsClient } from "@/modules/master/components/settings-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.settings} — ${t.appName}` };
}

// STAFF ຖືກກັນຢູ່ proxy.ts ແລ້ວ
export default async function SettingsPage() {
  const t = await getT();
  // api ບໍ່ສົ່ງ base64 ກ້ອນໃຫຍ່ — ຝັ່ງ client ໃຊ້ /api/logo, /api/qr ສະແດງແທນ
  const { settings, hasLogo, hasQr } = await settingsPage();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.setting.title}</h1>
      <SettingsClient
        settings={settings}
        hasLogo={hasLogo}
        hasQr={hasQr}
      />
    </div>
  );
}
