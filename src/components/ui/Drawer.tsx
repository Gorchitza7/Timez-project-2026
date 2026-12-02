import { Dialog, type DialogProps } from "./Dialog";

export type DrawerProps = Omit<DialogProps, "variant" | "closeLabel"> & {
  closeLabel: string;
};
export function Drawer(props: DrawerProps) {
  return <Dialog {...props} variant="drawer" />;
}
