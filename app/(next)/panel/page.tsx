import "./panel.css";
import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { Panel } from "@/components/app/Panel";

export const metadata: Metadata = { title: "Админка MNTR", robots: { index: false, follow: false } };

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export default function Page() {
  return <div className={`${inter.variable} ${mono.variable}`}><Panel /></div>;
}
