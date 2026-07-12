import { getSettings } from "@/lib/settings";
import { t } from "@/lib/i18n/lo";
import { SettingsClient } from "./settings-client";

export const metadata = { title: `${t.menu.settings} — ${t.appName}` };

// STAFF ຖືກກັນຢູ່ proxy.ts ແລ້ວ
export default async function SettingsPage() {
  const settings = await getSettings();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.setting.title}</h1>
      <SettingsClient settings={settings} />
    </div>
  );
}
