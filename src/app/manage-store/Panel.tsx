import type { ReactNode } from "react";
import { logoutAction } from "@/actions/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export function Panel({ children }: { children: ReactNode }) {
  return <AdminShell logoutAction={logoutAction}>{children}</AdminShell>;
}
