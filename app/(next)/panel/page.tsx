import "./panel.css";
import type { Metadata } from "next";
import { Panel } from "@/components/app/Panel";

export const metadata: Metadata = { title: "Админка MNTR", robots: { index: false, follow: false } };

export default function Page() {
  return <Panel />;
}
