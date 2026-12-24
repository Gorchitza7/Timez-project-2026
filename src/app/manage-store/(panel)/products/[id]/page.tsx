import { notFound } from "next/navigation";
import {
  saveProductAction,
  cancelProductImagesAction,
} from "@/actions/products";
import {
  createImageUploadAction,
  verifyImageUploadAction,
} from "@/actions/uploads";
import { ProductForm } from "@/components/admin/ProductForm";
import { requireAdmin } from "@/server/auth/guard";
import {
  getManagedProduct,
  getProductReferences,
} from "@/server/catalog/manage-products";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const [product, references] = await Promise.all([
    getManagedProduct(id),
    getProductReferences(),
  ]);
  if (!product) notFound();
  return (
    <ProductForm
      key={product.id}
      product={product}
      references={references}
      saveAction={saveProductAction}
      cancelImagesAction={cancelProductImagesAction}
      createUploadAction={createImageUploadAction}
      verifyUploadAction={verifyImageUploadAction}
    />
  );
}
