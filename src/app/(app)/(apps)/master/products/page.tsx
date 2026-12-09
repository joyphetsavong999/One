import { auth } from "@/core/auth/auth";
import { canApp } from "@/core/access/permissions";
import { serialize } from "@/core/db/serialize";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SimpleNameCrud } from "@/components/shared/simple-name-crud";
import { saveCategory, deleteCategory, saveUnit, deleteUnit } from "@/modules/master/actions/catalog";
import { getT } from "@/core/i18n/server";
import { getProductsPageData } from "@/modules/master/queries";
import { ProductsClient } from "@/modules/master/components/products-client";

export async function generateMetadata() {
  const t = await getT();
  return { title: `${t.menu.products} — ${t.appName}` };
}

export default async function ProductsPage() {
  const t = await getT();
  const session = await auth();
  const canManage =
    canApp(session!.user.access, "master", "MANAGE");

  const { products, categories, units } = await getProductsPageData();

  // ຕົ້ນທຶນສົ່ງໄປສະເພາະຄົນທີ່ແກ້ໄຂສິນຄ້າໄດ້ (ຟອມແກ້ໄຂໃຊ້) — ຄົນອື່ນບໍ່ໄດ້ຮັບຕົວເລກຈິງ
  const productRows = canManage
    ? serialize(products)
    : serialize(products).map((p) => ({ ...p, costPrice: "0" }));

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
            products={productRows}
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
