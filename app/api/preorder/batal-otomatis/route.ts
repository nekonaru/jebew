import { NextResponse } from "next/server";
import { aman, galat, izinLaju , samaAman} from "@/lib/api-final.ts";
import { querySatu } from "@/lib/database.ts";
import { batalkanLewatWaktu } from "@/lib/final/tugas-cron.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Batalkan preorder aktif yang sudah lewat waktu ambil. Dijalankan pemilik atau Cron. */
export async function POST(req: Request) {
  try {
    const rahasia = (process.env.CRON_SECRET ?? process.env.CRON_RAHASIA ?? "").trim();
    const panggilanCron = rahasia !== "" && samaAman(req.headers.get("authorization") ?? "", `Bearer ${rahasia}`);
    if (!panggilanCron) {
      const hasil = await aman(req, "masuk");
      if (hasil.penolakan) return hasil.penolakan;
      if (!(await izinLaju(`batal-otomatis:${hasil.pengguna?.id ?? "pengguna"}`, 10, 60 * 1000))) {
        return NextResponse.json({ pesan: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
      }
    }
    const pengaturan = await querySatu<{ nilai: string }>(
      "SELECT nilai FROM pengaturan WHERE kunci = 'batal_batas_menit'",
    );
    const batas = Number(new URL(req.url).searchParams.get("menit") ?? pengaturan?.nilai ?? 120);
    const menit = Number.isFinite(batas) && batas >= 0 ? Math.min(10080, batas) : 120;
    return NextResponse.json({ berhasil: true, ...(await batalkanLewatWaktu(menit)) });
  } catch (e) { return galat(e) as NextResponse; }
}
