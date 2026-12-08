import { getSettings } from "@/core/settings";
import { getT } from "@/core/i18n/server";
import { SettingsClient } from "@/modules/master/components/settings-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.settings} — ${t.appName}` };
}

// STAFF ຖືກກັນຢູ່ proxy.ts ແລ້ວ
export default async function SettingsPage() {
  const t = await getT();
  const settings = await getSettings();
  // ບໍ່ສົ່ງ base64 ກ້ອນໃຫຍ່ລົງ client — ຝັ່ງ client ໃຊ້ /api/logo, /api/qr ສະແດງແທນ
  const { shop_logo, payment_qr, ...rest } = settings;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.setting.title}</h1>
      <SettingsClient
        settings={{ ...rest, shop_logo: "", payment_qr: "" }}
        hasLogo={!!shop_logo}
        hasQr={!!payment_qr}
      />
    </div>
  );
}
