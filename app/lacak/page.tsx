import HalamanLacak from "@/komponen/final/HalamanLacak.tsx";
import { ambilPengaturan } from "@/lib/final/pengaturan.ts";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ kode?: string }> }) {
  const [parameter, pengaturan] = await Promise.all([searchParams, ambilPengaturan()]);
  return <HalamanLacak kodeAwal={parameter.kode ?? ""} namaUsaha={pengaturan.nama_usaha ?? "Warung Kak Ikaa"} />;
}
