import { requireAdmin } from "@/server/auth/guard";
import { getManagedShopInfo } from "@/server/shop/manage-shop";
import {
  saveShopInfoAction,
  cancelShopImagesAction,
} from "@/actions/shop-info";
import {
  createShopImageUploadAction,
  verifyImageUploadAction,
  deleteImageAction,
} from "@/actions/uploads";
import { ShopInfoForm } from "@/components/admin/ShopInfoForm";
export default async function ManageAboutPage() {
  await requireAdmin();
  const info = await getManagedShopInfo();
  return (
    <ShopInfoForm
      info={info}
      saveAction={saveShopInfoAction}
      cancelAction={cancelShopImagesAction}
      createUploadAction={createShopImageUploadAction}
      verifyUploadAction={verifyImageUploadAction}
      deleteImageAction={deleteImageAction}
    />
  );
}
