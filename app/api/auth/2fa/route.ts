import { NextResponse } from "next/server";
import { z } from "zod";
import { aman, bacaJsonTerbatasi, galat, izinLaju, sisaLaju } from "@/lib/api-final.ts";
import { jalankan, querySatu } from "@/lib/database.ts";
import { buatRahasia, cocokTOTP, tautanAuthenticator } from "@/lib/totp.ts";

export const runtime = "nodejs";

/** Status 2FA akun yang sedang masuk. */
export async function GET(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "masuk");
    if (penolakan) return penolakan;
    const baris = await querySatu<{ aktif: boolean }>(
      "SELECT aktif FROM totp_secret WHERE pengguna_id = $1", [pengguna!.id],
    );
    return NextResponse.json({ aktif: Boolean(baris?.aktif) });
  } catch (e) { return galat(e) as NextResponse; }
}

/** Mulai pengaktifan. Rahasia hanya ditampilkan sekali. */
export async function POST(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "masuk");
    if (penolakan) return penolakan;
    // Rahasia aktif tidak boleh ditimpa tanpa kode lama, agar sesi curian tidak bisa mematikan 2FA.
    const aktif = await querySatu<{ aktif: boolean }>(
      "SELECT aktif FROM totp_secret WHERE pengguna_id = $1", [pengguna!.id],
    );
    if (aktif?.aktif) {
      return NextResponse.json({
        pesan: "2FA sudah aktif. Nonaktifkan dulu memakai kode dari aplikasi authenticator.",
      }, { status: 400 });
    }
    const rahasia = buatRahasia();
    await jalankan(
      `INSERT INTO totp_secret (pengguna_id, rahasia, aktif) VALUES ($1,$2,FALSE)
       ON CONFLICT (pengguna_id) DO UPDATE SET rahasia = EXCLUDED.rahasia, aktif = FALSE`,
      [pengguna!.id, rahasia],
    );
    return NextResponse.json({
      rahasia,
      tautan: tautanAuthenticator(pengguna!.email, rahasia),
    });
  } catch (e) { return galat(e) as NextResponse; }
}

const skema = z.object({ kode: z.string().regex(/^\d{6}$/) }).strict();

/** Aktifkan 2FA setelah kode terverifikasi. */
export async function PUT(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "masuk");
    if (penolakan) return penolakan;
    if (!(await sisaLaju(`2fa-ubah:${pengguna!.id}`, 5))) {
      return NextResponse.json({ pesan: "Terlalu banyak percobaan kode. Coba lagi beberapa menit." }, { status: 429 });
    }
    const badan = skema.parse(await bacaJsonTerbatasi(req));
    const baris = await querySatu<{ rahasia: string }>(
      "SELECT rahasia FROM totp_secret WHERE pengguna_id = $1 AND aktif = FALSE", [pengguna!.id],
    );
    if (!baris || !cocokTOTP(baris.rahasia, badan.kode)) {
      await izinLaju(`2fa-ubah:${pengguna!.id}`, 5, 10 * 60 * 1000);
      return NextResponse.json({ pesan: "Kode tidak valid" }, { status: 400 });
    }
    await jalankan("UPDATE totp_secret SET aktif = TRUE WHERE pengguna_id = $1", [pengguna!.id]);
    return NextResponse.json({ berhasil: true });
  } catch (e) { return galat(e) as NextResponse; }
}

/** Nonaktifkan 2FA. */
export async function DELETE(req: Request) {
  try {
    const { penolakan, pengguna } = await aman(req, "masuk");
    if (penolakan) return penolakan;
    if (!(await sisaLaju(`2fa-ubah:${pengguna!.id}`, 5))) {
      return NextResponse.json({ pesan: "Terlalu banyak percobaan kode. Coba lagi beberapa menit." }, { status: 429 });
    }
    const badan = skema.parse(await bacaJsonTerbatasi(req));
    const baris = await querySatu<{ rahasia: string }>(
      "SELECT rahasia FROM totp_secret WHERE pengguna_id = $1 AND aktif = TRUE", [pengguna!.id],
    );
    if (!baris || !cocokTOTP(baris.rahasia, badan.kode)) {
      await izinLaju(`2fa-ubah:${pengguna!.id}`, 5, 10 * 60 * 1000);
      return NextResponse.json({ pesan: "Kode tidak valid" }, { status: 400 });
    }
    await jalankan("DELETE FROM totp_secret WHERE pengguna_id = $1", [pengguna!.id]);
    return NextResponse.json({ berhasil: true });
  } catch (e) { return galat(e) as NextResponse; }
}
