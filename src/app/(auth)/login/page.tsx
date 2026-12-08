import { Warehouse } from "lucide-react";
import { LoginForm } from "./login-form";
import { ShopLogo } from "@/components/shared/shop-logo";
import { getT } from "@/core/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.login} — ${t.appName}` };
}

export default async function LoginPage() {
  const t = await getT();
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <ShopLogo
            className="size-16 rounded-2xl border bg-white object-contain p-1"
            fallback={
              <div className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Warehouse className="size-7" />
              </div>
            }
          />
          <h1 className="text-2xl font-bold">{t.loginTitle}</h1>
          <p className="text-sm text-muted-foreground">{t.appName}</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
