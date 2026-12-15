import { NextResponse } from "next/server";
import { z } from "zod";
import { aman, galat, bacaJsonTerbatasi } from "@/lib/api-final.ts";
import {
  ambilKategoriPengeluaran, ambilPengeluaran, tambahPengeluaran,
} from "@/lib/final/laporan.ts";
import { tanggalHariIni, tanggalValid } from "@/lib/format.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "masuk");
    if (penolakan) return penolakan;
    const kategori = await ambilKategoriPengeluaran();
    // Daftar pengeluaran adalah data keuangan, hanya untuk pemilik.
    if (pengguna?.peran !== "pemilik") return NextResponse.json({ kategori });

    const p = new URL(req.url).searchParams;
    const tanggal = (kunci: string) => {
      const nilai = p.get(kunci) ?? "";
      return tanggalValid(nilai) ? nilai : undefined;
    };
    const kategoriId = Number(p.get("kategori") ?? 0);
    const riwayat = await ambilPengeluaran({
      dari: tanggal("dari"),
      sampai: tanggal("sampai"),
      kategoriId: Number.isInteger(kategoriId) && kategoriId > 0 ? kategoriId : undefined,
    });
    return NextResponse.json({ kategori, pengeluaran: riwayat.daftar, total: riwayat.total }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) { return galat(e) as NextResponse; }
}

const skema = z.object({
  kategori_id: z.number().int().positive(),
  nama: z.string().trim().min(1).max(100),
  jumlah: z.number().int().min(0).max(100000000),
  tanggal: z.string().refine(tanggalValid, "Tanggal tidak valid")
    .refine((v) => v <= tanggalHariIni(), "Tanggal tidak boleh di masa depan"),
  catatan: z.string().trim().max(200),
}).strict();

export async function POST(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "pemilik");
    if (penolakan) return penolakan;
    await tambahPengeluaran(skema.parse(await bacaJsonTerbatasi(req)), pengguna);
    return NextResponse.json({ berhasil: true }, { status: 201 });
  } catch (e) { return galat(e) as NextResponse; }
}
