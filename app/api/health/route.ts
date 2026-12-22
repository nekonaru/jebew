import { NextResponse } from "next/server";
import { penggunaSaatIni } from "@/lib/auth.ts";
import { querySatu } from "@/lib/database.ts";
import { versiAplikasi } from "@/lib/versi.ts";

export const runtime = "nodejs";

/** Publik hanya tahu kesiapan dan versi. Rincian hanya untuk pengguna yang masuk. */
export async function GET() {
  try {
    await querySatu("SELECT 1 AS siap");
    const dasar = {
      siap: true,
      versi: versiAplikasi(),
      waktu: new Date().toISOString(),
    };
    const pengguna = await penggunaSaatIni().catch(() => null);
    if (!pengguna) return NextResponse.json(dasar);

    const [preorder, stok, notifikasi] = await Promise.all([
      querySatu<{ jumlah: number }>("SELECT COUNT(*)::int AS jumlah FROM preorder WHERE status IN ('baru','diproses','siap')"),
      querySatu<{ jumlah: number }>("SELECT COUNT(*)::int AS jumlah FROM bahan WHERE aktif = TRUE AND stok <= stok_minimum"),
      querySatu<{ jumlah: number }>("SELECT COUNT(*)::int AS jumlah FROM notifikasi WHERE status = 'tertunda'"),
    ]);
    return NextResponse.json({
      ...dasar,
      database: process.env.DATABASE_URL ? "terkonfigurasi" : "belum diatur",
      sesi: process.env.RAHASIA_SESI ? "terkonfigurasi" : "belum diatur",
      statistik: {
        preorderAktif: Number(preorder?.jumlah ?? 0),
        bahanMenipis: Number(stok?.jumlah ?? 0),
        notifikasiTertunda: Number(notifikasi?.jumlah ?? 0),
      },
    });
  } catch {
    return NextResponse.json({ siap: false, pesan: "Database tidak merespons" }, { status: 503 });
  }
}
