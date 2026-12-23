import type { Metadata, Viewport } from "next";
import "./style.css";
export const metadata: Metadata = {
  title: "Leaflog • Food journal",
  description: "Your personal food and nutrition journal",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Leaflog", statusBarStyle: "default" },
  icons: { apple: "/icon-180.png", icon: "/icon-192.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#213d31",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
