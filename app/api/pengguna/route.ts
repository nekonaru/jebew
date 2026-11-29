import { NextResponse } from "next/server";
import { z } from "zod";
import { aman, galat , bacaJsonTerbatasi} from "@/lib/api-final.ts";
import { penggunaSaatIni } from "@/lib/auth.ts";
import { ambilPengguna, hapusPengguna, simpanPengguna } from "@/lib/final/pengaturan.ts";

export const runtime = "nodejs";

export async function GET() {
  try {
    const pengguna = await penggunaSaatIni();
    if (pengguna?.peran !== "pemilik") {
      return NextResponse.json({ pesan: "Hanya pemilik yang bisa mengelola pengguna" }, { status: 403 });
    }
    return NextResponse.json({ pengguna: await ambilPengguna() });
  } catch (e) { return galat(e) as NextResponse; }
}

const skema = z.object({
  email: z.string().email(),
  nama: z.string().trim().min(1).max(100),
  kata_sandi: z.union([z.literal(""), z.string().min(8, "Kata sandi minimal 8 karakter").max(100)]).optional(),
  peran: z.enum(["pemilik", "kasir", "dapur"]),
  aktif: z.boolean(),
}).strict();

export async function POST(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "pemilik");
    if (penolakan) return penolakan;
    await simpanPengguna(skema.parse(await bacaJsonTerbatasi(req)), undefined, pengguna?.id);
    return NextResponse.json({ berhasil: true }, { status: 201 });
  } catch (e) { return galat(e) as NextResponse; }
}

export async function PUT(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "pemilik");
    if (penolakan) return penolakan;
    const badan = z.object({ id: z.number().int().positive(), data: skema }).strict().parse(await bacaJsonTerbatasi(req));
    await simpanPengguna(badan.data, badan.id, pengguna?.id);
    return NextResponse.json({ berhasil: true });
  } catch (e) { return galat(e) as NextResponse; }
}

export async function DELETE(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "pemilik");
    if (penolakan) return penolakan;
    const dariTautan = Number(new URL(req.url).searchParams.get("id") ?? 0);
    let id = dariTautan;
    if (!id) {
      const teks = await req.text();
      if (teks.trim()) {
        id = z.object({ id: z.number().int().positive() }).strict().parse(JSON.parse(teks)).id;
      }
    }
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ pesan: "Id pengguna tidak valid" }, { status: 400 });
    }
    await hapusPengguna(id, pengguna?.id);
    return NextResponse.json({ berhasil: true });
  } catch (e) { return galat(e) as NextResponse; }
}
