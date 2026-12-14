import { NextResponse } from "next/server";
import { nomorValid } from "@/lib/wa.ts";
import { z } from "zod";
import { aman, bacaJsonTerbatasi, galat, izinLaju } from "@/lib/api-final.ts";
import { hitungRingkasan } from "@/lib/final/transaksi.ts";
import { konteksPublikSegar } from "@/lib/publik.ts";
import { ambilPoin } from "@/lib/final/tambahan.ts";
import { opsiBiaya } from "@/lib/final/pengaturan.ts";
import { querySatu } from "@/lib/database.ts";

export const runtime = "nodejs";

const item = z.object({
  menu_id: z.number().int().positive(), varian_id: z.number().int().positive().nullable(),
  jumlah: z.number().int().positive().max(100),
}).strict();

const skema = z.object({
  items: z.array(item).min(1).max(30),
  whatsapp: z.string().trim().regex(/^[0-9+\-() ]{8,20}$/).refine(nomorValid, "Nomor WhatsApp tidak valid"),
  kode_promo: z.string().trim().max(20).optional(),
  poin_dipakai: z.number().int().min(0).max(100000).optional(),
  tipe_pesanan: z.enum(["ambil", "dine_in", "kirim"]).optional(),
  zona_id: z.number().int().positive().optional(),
}).strict();

/** Hitung total checkout tanpa menyimpan pesanan. */
export async function POST(req: Request) {
  try {
    const { penolakan } = await aman(req, "publik");
    if (penolakan) return penolakan;
    const alamat = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "lokal";
    if (!(await izinLaju(`pratinjau:${alamat}`, 60, 60 * 1000))) {
      return NextResponse.json({ pesan: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
    }
    const badan = skema.parse(await bacaJsonTerbatasi(req));
    const konteks = await konteksPublikSegar();
    const pengaturan = konteks.data;
    let tarifZona = 0;
    if (badan.zona_id) {
      const zona = await querySatu<{ tarif: number }>(
        "SELECT tarif FROM zona_kirim WHERE id = $1 AND aktif = TRUE", [badan.zona_id],
      );
      if (!zona) return NextResponse.json({ pesan: "Zona kirim tidak tersedia" }, { status: 400 });
      tarifZona = Number(zona.tarif);
    }
    const hasil = await hitungRingkasan({
      ...badan,
      minimum: Number(pengaturan.minimum_preorder ?? 0),
      ongkir: badan.zona_id ? tarifZona : Number(pengaturan.biaya_kirim ?? 0),
      bundling: {
        aktif: (pengaturan.bundling_aktif ?? "false") === "true",
        min: Number(pengaturan.bundling_min ?? 3),
        diskon: Number(pengaturan.bundling_diskon ?? 5),
      },
      tingkat: (await ambilPoin(badan.whatsapp)).tingkat,
      ppn: {
        aktif: (pengaturan.ppn_aktif ?? "false") === "true",
        persen: Number(pengaturan.ppn_persen ?? 0),
      },
      ...opsiBiaya(konteks.pengaturan),
    });
    return NextResponse.json({ ringkasan: hasil.ringkasan });
  } catch (e) { return galat(e) as NextResponse; }
}
