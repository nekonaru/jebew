import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { galat } from "@/lib/api-final.ts";
import { ambilMenuPublik } from "@/lib/final/menu.ts";
import { dataPengunjungSegar } from "@/lib/publik.ts";

export const runtime = "nodejs";

/** Coba ulang sekali bila koneksi database sempat terputus. */
async function denganCobaUlang<T>(kerja: () => Promise<T>, sisa = 1): Promise<T> {
  try {
    return await kerja();
  } catch (kesalahan) {
    const teks = kesalahan instanceof Error ? kesalahan.message : String(kesalahan);
    if (sisa > 0 && /connection|timeout|terminated/i.test(teks)) {
      return denganCobaUlang(kerja, sisa - 1);
    }
    throw kesalahan;
  }
}

/** Menu statis boleh di-cache. Pengaturan dan status selalu diambil segar. */
const menuPublik = unstable_cache(
  () => denganCobaUlang(() => ambilMenuPublik()),
  ["menu-final"],
  { revalidate: 30, tags: ["status-final"] },
);

export async function GET() {
  try {
    const [menu, pengaturan] = await Promise.all([menuPublik(), dataPengunjungSegar()]);
    return NextResponse.json({ menu, pengaturan }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (kesalahan) {
    return galat(kesalahan) as NextResponse;
  }
}
