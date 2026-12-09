import { NextResponse } from "next/server";
import { galat } from "@/lib/api-final.ts";
import { query } from "@/lib/database.ts";
import { catatNotifikasi, tandaiNotifikasi } from "@/lib/final/tambahan.ts";
import { kirimWhatsApp, pesanPengingat } from "@/lib/notifikasi.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Pengingat ambil untuk pesanan besok. Dipanggil Cron dengan bearer token. */
export async function POST(req: Request) {
  try {
    const rahasia = (process.env.CRON_SECRET ?? process.env.CRON_RAHASIA ?? "").trim();
    if (!rahasia || req.headers.get("authorization") !== `Bearer ${rahasia}`) {
      return NextResponse.json({ pesan: "Tidak diizinkan" }, { status: 403 });
    }
    // Hanya pesanan yang belum pernah dikirimi pengingat hari ini.
    const daftar = await query<{
      id: number; kode: string; whatsapp: string; waktu_ambil: string;
    }>(
      `SELECT p.id, p.kode, p.whatsapp, p.waktu_ambil FROM preorder p
       WHERE p.status IN ('baru', 'diproses', 'siap')
         AND CAST(LEFT(p.waktu_ambil, 10) AS DATE) =
             ((now() AT TIME ZONE 'Asia/Jakarta') + INTERVAL '1 day')::date
         AND NOT EXISTS (
           SELECT 1 FROM notifikasi n
           WHERE n.preorder_id = p.id AND n.pesan LIKE 'Pengingat:%'
             AND n.dicatat_pada::date = (now() AT TIME ZONE 'Asia/Jakarta')::date
         )
       LIMIT 200`,
    );
    let terkirim = 0;
    for (const p of daftar) {
      const pesan = pesanPengingat(p.kode, p.waktu_ambil);
      const idNotifikasi = await catatNotifikasi(p.id, p.whatsapp, pesan);
      const hasil = await kirimWhatsApp(p.whatsapp, pesan);
      if (hasil.terkirim) terkirim += 1;
      if (idNotifikasi) await tandaiNotifikasi(idNotifikasi, hasil.terkirim ? "terkirim" : "gagal");
    }
    return NextResponse.json({ berhasil: true, diproses: daftar.length, terkirim });
  } catch (e) { return galat(e) as NextResponse; }
}
