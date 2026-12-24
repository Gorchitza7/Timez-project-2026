import {
  changeAvailabilityAction,
  deleteProductAction,
} from "@/actions/products";
import { ProductsTable } from "@/components/admin/ProductsTable";
import { requireAdmin } from "@/server/auth/guard";
import { listManagedProducts } from "@/server/catalog/manage-products";
import { parseCatalogParams, type CatalogSearchParams } from "@/lib/catalog";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<CatalogSearchParams>;
}) {
  await requireAdmin();
  const { page } = parseCatalogParams(await searchParams);
  const data = await listManagedProducts(page);
  return (
    <ProductsTable
      {...data}
      changeAction={changeAvailabilityAction}
      deleteAction={deleteProductAction}
    />
  );
}
