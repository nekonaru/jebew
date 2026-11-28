import { NextResponse } from "next/server";
import { aman, galat } from "@/lib/api-final.ts";
import { ambilPengaturan } from "@/lib/final/pengaturan.ts";
import { ambilHariLibur, ambilJadwalHarian } from "@/lib/final/tambahan.ts";
import { statusPreorder, statusToko, wibSekarang } from "@/lib/jadwal.ts";

export const runtime = "nodejs";

/** Ringkasan aturan waktu yang dipakai aplikasi saat ini. */
export async function GET(req: Request) {
  try {
    const { penolakan } = await aman(req, "pemilik");
    if (penolakan) return penolakan;
    const sekarang = new Date();
    const [pengaturan, jadwal, libur] = await Promise.all([
      ambilPengaturan(), ambilJadwalHarian(), ambilHariLibur(),
    ]);
    const jadwalHari = jadwal.map((j) => ({
      jenis: String(j.jenis), hari: Number(j.hari),
      jam_buka: String(j.jam_buka), jam_tutup: String(j.jam_tutup), aktif: Boolean(j.aktif),
    }));
    const tanggalLibur = libur.map((l) => String(l.tanggal).slice(0, 10));
    return NextResponse.json({
      waktu: wibSekarang(sekarang),
      jam_toko: pengaturan.jam_buka ?? "10:00",
      jam_tutup_toko: pengaturan.jam_tutup ?? "21:00",
      jam_preorder: pengaturan.preorder_jam_buka ?? "10:00",
      jam_tutup_preorder: pengaturan.preorder_jam_tutup ?? "21:00",
      jadwal_harian_aktif: pengaturan.jadwal_harian_aktif ?? "false",
      jadwal: jadwalHari,
      libur: tanggalLibur,
      status_toko: statusToko(pengaturan, sekarang, jadwalHari, tanggalLibur),
      status_preorder: statusPreorder(pengaturan, sekarang, jadwalHari, tanggalLibur),
    });
  } catch (e) { return galat(e) as NextResponse; }
}
