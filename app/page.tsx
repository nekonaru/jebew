import HalamanKonsumen from "@/komponen/final/HalamanKonsumen.tsx";
import { ambilMenuPublik } from "@/lib/final/menu.ts";
import { ambilPengaturan } from "@/lib/final/pengaturan.ts";
import { dataPengunjungSegar } from "@/lib/publik.ts";

export const dynamic = "force-dynamic";

export default async function HalamanAwal() {
  const [menu, pengaturan, data] = await Promise.all([
    ambilMenuPublik(), ambilPengaturan(), dataPengunjungSegar(),
  ]);
  if (pengaturan.pemeliharaan === "true") {
    return (
      <main id="konten-utama" className="flex min-h-screen items-center justify-center bg-latar px-4">
        <div className="w-full max-w-lg rounded-kartu border border-garis bg-permukaan p-8 text-center shadow-kartu">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/jebew-icon.svg" alt="" width={56} height={56} className="mx-auto" />
          <h1 className="mt-4 font-judul text-2xl font-semibold">Warung sedang disiapkan</h1>
          <p className="mt-2 text-sm text-tinta-lemah">
            Kami sedang memperbarui layanan. Silakan kembali beberapa saat lagi. Terima kasih atas kesabarannya.
          </p>
        </div>
      </main>
    );
  }
  return <HalamanKonsumen awal={{ menu, pengaturan: data }} />;
}
