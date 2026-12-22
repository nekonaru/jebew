import { NextResponse } from "next/server";
import { galat , samaAman} from "@/lib/api-final.ts";
import { ambilPengaturan } from "@/lib/final/pengaturan.ts";
import {
  batalkanLewatWaktu, kirimPengingat, peringatanKedaluwarsa, simpanBackup,
} from "@/lib/final/tugas-cron.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

function terotorisasi(req: Request): boolean {
  const rahasia = (process.env.CRON_SECRET ?? process.env.CRON_RAHASIA ?? "").trim();
  return rahasia !== "" && samaAman(req.headers.get("authorization") ?? "", `Bearer ${rahasia}`);
}

/** Tugas harian: pengingat, kedaluwarsa, auto-batal, dan backup. Vercel Cron memakai GET. */
async function jalankan(req: Request) {
  try {
    if (!terotorisasi(req)) {
      return NextResponse.json({ pesan: "Tidak diizinkan" }, { status: 403 });
    }
    const pengaturan = await ambilPengaturan();
    const menit = Number(pengaturan.batal_batas_menit ?? 120);
    const [pengingat, kedaluwarsa, batal, backup] = [
      await kirimPengingat(),
      await peringatanKedaluwarsa(),
      await batalkanLewatWaktu(Number.isFinite(menit) ? menit : 120),
      await simpanBackup(),
    ];
    return NextResponse.json({ berhasil: true, pengingat, kedaluwarsa, batal, backup });
  } catch (e) { return galat(e) as NextResponse; }
}

export const GET = jalankan;
export const POST = jalankan;
