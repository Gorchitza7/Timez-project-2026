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
import { getProductReferences } from "@/server/catalog/manage-products";

export default async function NewProductPage() {
  await requireAdmin();
  const references = await getProductReferences();
  return (
    <ProductForm
      references={references}
      saveAction={saveProductAction}
      cancelImagesAction={cancelProductImagesAction}
      createUploadAction={createImageUploadAction}
      verifyUploadAction={verifyImageUploadAction}
    />
  );
}
