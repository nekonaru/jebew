import type { Metadata, Viewport } from "next";
import PendaftarSW from "@/komponen/PendaftarSW.tsx";
import "./globals.css";

const alamat = (process.env.SITE_URL ?? "https://jebew-final.vercel.app").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(alamat),
  title: "Mie Jebew | Warung Kak Ikaa",
  description: "Pesan mie hangat dan chili oil dari Warung Kak Ikaa. Stok, kasir, dan pre-order keluarga.",
  applicationName: "Jebew",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/assets/jebew-icon.svg", apple: "/assets/jebew-icon.png" },
  appleWebApp: { capable: true, title: "Jebew", statusBarStyle: "default" },
  openGraph: {
    title: "Mie Jebew | Warung Kak Ikaa",
    description: "Pesan mie hangat dan chili oil dengan mudah.",
    type: "website",
    locale: "id_ID",
    url: alamat,
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#D8432B",
};

export default function LayoutUtama({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <a href="#konten-utama" className="lewati">Lompat ke konten utama</a>
        <PendaftarSW />
        {children}
      </body>
    </html>
  );
}
