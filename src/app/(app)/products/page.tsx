import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { serialize } from "@/lib/serialize";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SimpleNameCrud } from "@/components/crud/simple-name-crud";
import { saveCategory, deleteCategory, saveUnit, deleteUnit } from "@/actions/master";
import { getT } from "@/lib/i18n/server";
import { ProductsClient } from "./products-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.products} — ${t.appName}` };
}

export default async function ProductsPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    session?.user.role === "OWNER" || session?.user.role === "ADMIN";

  const [products, categories, units] = await Promise.all([
    prisma.product.findMany({
      include: {
        category: { select: { name: true } },
        baseUnit: { select: { name: true } },
        units: { include: { unit: { select: { name: true } } } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
    prisma.unit.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t.menu.products}</h1>
      <Tabs defaultValue="products">
        <TabsList>
          <TabsTrigger value="products">{t.product.title}</TabsTrigger>
          {canManage && (
            <>
              <TabsTrigger value="categories">{t.category.title}</TabsTrigger>
              <TabsTrigger value="units">{t.unit.title}</TabsTrigger>
            </>
          )}
        </TabsList>
        <TabsContent value="products">
          <ProductsClient
            products={serialize(products)}
            categories={categories}
            units={units}
            canManage={canManage}
          />
        </TabsContent>
        {canManage && (
          <>
            <TabsContent value="categories">
              <SimpleNameCrud
                items={categories}
                nameLabel={t.category.name}
                onSave={saveCategory}
                onDelete={deleteCategory}
              />
            </TabsContent>
            <TabsContent value="units">
              <SimpleNameCrud
                items={units}
                nameLabel={t.unit.name}
                onSave={saveUnit}
                onDelete={deleteUnit}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
