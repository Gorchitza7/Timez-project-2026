import type { ReactNode } from "react";
import { Panel } from "../Panel";

export default function PanelLayout({ children }: { children: ReactNode }) {
  return <Panel>{children}</Panel>;
}
