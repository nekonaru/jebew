import { NextResponse } from "next/server";
import { z } from "zod";
import { aman, bacaJsonTerbatasi, galat, izinLaju } from "@/lib/api-final.ts";
import { jalankan, querySatu } from "@/lib/database.ts";
import { nomorSama, nomorValid } from "@/lib/wa.ts";

export const runtime = "nodejs";

const skema = z.object({
  kode_lacak: z.string().trim().min(4).max(20),
  whatsapp: z.string().trim().regex(/^[0-9+\-() ]{8,20}$/).refine(nomorValid, "Nomor WhatsApp tidak valid"),
  data_url: z.string().startsWith("data:image/").max(400000),
}).strict();

/** Simpan bukti transfer sebagai data URL kecil pada pesanan. */
export async function POST(req: Request) {
  try {
    const { penolakan } = await aman(req, "publik");
    if (penolakan) return penolakan;
    const alamat = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "lokal";
    if (!(await izinLaju(`bukti:${alamat}`, 10, 60 * 1000))) {
      return NextResponse.json({ pesan: "Terlalu banyak unggahan. Coba lagi sebentar." }, { status: 429 });
    }
    const badan = skema.parse(await bacaJsonTerbatasi(req, 512 * 1024));
    if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(badan.data_url)) {
      return NextResponse.json({ pesan: "Format gambar tidak didukung" }, { status: 400 });
    }
    const ada = await querySatu<{ id: number; whatsapp: string }>(
      "SELECT id, whatsapp FROM preorder WHERE kode_lacak = $1",
      [badan.kode_lacak.trim().toUpperCase()],
    );
    if (!ada || !nomorSama(ada.whatsapp, badan.whatsapp)) {
      return NextResponse.json({ pesan: "Kode lacak dan WhatsApp tidak cocok" }, { status: 403 });
    }
    // bukti_bayar tetap untuk nomor referensi teks, gambar disimpan terpisah.
    await jalankan("UPDATE preorder SET bukti_gambar = $1 WHERE id = $2", [badan.data_url, ada.id]);
    return NextResponse.json({ berhasil: true });
  } catch (e) { return galat(e) as NextResponse; }
}

/** Ambil gambar bukti transfer untuk kasir atau pemilik. */
export async function GET(req: Request) {
  try {
    const { penolakan } = await aman(req, "kasir");
    if (penolakan) return penolakan;
    const id = Number(new URL(req.url).searchParams.get("id") ?? 0);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ pesan: "Id pesanan tidak valid" }, { status: 400 });
    }
    const baris = await querySatu<{ gambar: string }>(
      `SELECT COALESCE(NULLIF(bukti_gambar, ''),
        CASE WHEN bukti_bayar LIKE 'data:image/%' THEN bukti_bayar ELSE '' END) AS gambar
       FROM preorder WHERE id = $1`, [id],
    );
    return NextResponse.json({ gambar: baris?.gambar ?? "" }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) { return galat(e) as NextResponse; }
}
