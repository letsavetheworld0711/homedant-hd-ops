import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./hd.css";
import { TabBar } from "@/components/TabBar";

export const metadata: Metadata = { title: "HOMEDANT 홈디포 출고", description: "홈디포 미국 온라인 출고 현황", robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "홈디포 출고", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-full">{children}<TabBar /></body>
    </html>
  );
}
