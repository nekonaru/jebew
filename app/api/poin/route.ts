import { NextResponse } from "next/server";
import { z } from "zod";
import { aman, galat, izinLaju } from "@/lib/api-final.ts";
import { ambilPoin } from "@/lib/final/tambahan.ts";
import { querySatu } from "@/lib/database.ts";
import { nomorSama } from "@/lib/wa.ts";

export const runtime = "nodejs";

/** Cek saldo poin dari nomor WhatsApp. */
export async function GET(req: Request) {
  try {
    const { penolakan } = await aman(req, "publik");
    if (penolakan) return penolakan;
    const alamat = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "lokal";
    if (!(await izinLaju(`poin:${alamat}`, 30, 60 * 1000))) {
      return NextResponse.json({ pesan: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
    }
    const p = new URL(req.url).searchParams;
    const whatsapp = p.get("whatsapp") ?? "";
    const hasil = z.string().trim().regex(/^[0-9+\-() ]{8,20}$/).safeParse(whatsapp);
    if (!hasil.success) return NextResponse.json({ pesan: "Nomor WhatsApp tidak valid" }, { status: 400 });
    // Kode undangan hanya diberikan bila kode lacak milik nomor yang sama ikut dikirim.
    const kode = (p.get("kode_lacak") ?? "").trim().toUpperCase();
    let milikSendiri = false;
    if (kode) {
      const pesanan = await querySatu<{ whatsapp: string }>(
        "SELECT whatsapp FROM preorder WHERE kode_lacak = $1", [kode],
      );
      milikSendiri = Boolean(pesanan && nomorSama(pesanan.whatsapp, hasil.data));
    }
    return NextResponse.json(await ambilPoin(hasil.data, milikSendiri));
  } catch (e) { return galat(e) as NextResponse; }
}
