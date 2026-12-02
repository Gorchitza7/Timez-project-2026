import { Dialog, type DialogProps } from "./Dialog";

export type ModalProps = Omit<DialogProps, "variant">;
export function Modal(props: ModalProps) {
  return <Dialog {...props} variant="modal" />;
}
