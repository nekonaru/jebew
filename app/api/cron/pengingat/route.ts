import { NextResponse } from "next/server";
import { galat , samaAman} from "@/lib/api-final.ts";
import { kirimPengingat } from "@/lib/final/tugas-cron.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

function terotorisasi(req: Request): boolean {
  const rahasia = (process.env.CRON_SECRET ?? process.env.CRON_RAHASIA ?? "").trim();
  return rahasia !== "" && samaAman(req.headers.get("authorization") ?? "", `Bearer ${rahasia}`);
}

async function jalankan(req: Request) {
  try {
    if (!terotorisasi(req)) return NextResponse.json({ pesan: "Tidak diizinkan" }, { status: 403 });
    const hasil = await kirimPengingat();
    return NextResponse.json({ berhasil: true, ...hasil });
  } catch (e) { return galat(e) as NextResponse; }
}

export const GET = jalankan;
export const POST = jalankan;
