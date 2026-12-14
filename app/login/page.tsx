import type { Metadata } from "next";
import { redirect } from "next/navigation";
import FormulirLogin from "@/komponen/final/FormulirLogin.tsx";
import { penggunaSaatIni } from "@/lib/auth.ts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Masuk | Mie Jebew",
  description: "Masuk ke panel Warung Kak Ikaa untuk mengelola pesanan, stok, dan laporan.",
  robots: { index: false, follow: false },
};

export default async function HalamanLogin() {
  if (await penggunaSaatIni()) redirect("/admin");
  return <FormulirLogin />;
}
