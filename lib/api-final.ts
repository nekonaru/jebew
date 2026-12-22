// Pembantu bersama untuk handler API final: keamanan, validasi, dan respons galat.

import { createHash, timingSafeEqual } from "node:crypto";
import { ZodError } from "zod";
import { GalatBisnis } from "./final/galat.ts";
import { query, querySatu } from "./database.ts";
import { penggunaSaatIni, type PenggunaSesi } from "./auth.ts";

/** Alamat klien dari header platform, dipakai semua endpoint dengan aturan sama. */
export function alamatKlien(permintaan: Request): string {
  return permintaan.headers.get("x-real-ip")
    ?? permintaan.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
    ?? "lokal";
}

/** Bandingkan dua rahasia dalam waktu konstan. */
export function samaAman(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

/** True bila kunci masih punya jatah pada jendela pembatasan yang berjalan. */
export async function sisaLaju(kunci: string, batas: number): Promise<boolean> {
  const baris = await querySatu<{ jumlah: number; reset_pada: number }>(
    "SELECT jumlah, reset_pada FROM pembatasan_laju WHERE kunci = $1", [kunci],
  );
  if (!baris) return true;
  if (Number(baris.reset_pada) <= Date.now()) return true;
  return Number(baris.jumlah) < batas;
}

const BATAS_UKURAN = 128 * 1024;

class GalatUkuran extends Error {}

/** Baca body sebagai JSON dengan penghitung byte nyata, bukan hanya Content-Length. */
export async function bacaJsonTerbatasi<T = unknown>(
  permintaan: Request, batas = BATAS_UKURAN,
): Promise<T> {
  if (!permintaan.body) throw new GalatBisnis("Isi permintaan kosong");
  const pembaca = permintaan.body.getReader();
  const potongan: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await pembaca.read();
    if (done) break;
    total += value.byteLength;
    if (total > batas) {
      await pembaca.cancel();
      throw new GalatUkuran("Permintaan terlalu besar");
    }
    potongan.push(value);
  }
  const panjang = potongan.reduce((n, p) => n + p.byteLength, 0);
  const gabungan = new Uint8Array(panjang);
  let offset = 0;
  for (const p of potongan) { gabungan.set(p, offset); offset += p.byteLength; }
  try {
    return JSON.parse(new TextDecoder().decode(gabungan)) as T;
  } catch {
    throw new GalatBisnis("Isi permintaan bukan JSON yang valid");
  }
}

export function galat(kesalahan: unknown): Response {
  if (kesalahan instanceof GalatUkuran) {
    return Response.json({ pesan: kesalahan.message }, { status: 413 });
  }
  if (kesalahan instanceof GalatBisnis) {
    return Response.json({ pesan: kesalahan.message }, { status: 400 });
  }
  if (kesalahan instanceof ZodError) {
    const isu = kesalahan.issues[0];
    const bagian = isu?.path.join(".") ?? "";
    const bawaan = isu?.code === "unrecognized_keys"
      || /^(expected|invalid|too |string must|number must|value)/i.test(isu?.message ?? "");
    const pesan = isu?.message && !bawaan ? isu.message : (bagian ? `Data ${bagian} tidak valid` : "Data tidak valid");
    return Response.json({ pesan }, { status: 400 });
  }
  if (typeof kesalahan === "object" && kesalahan !== null && "code" in kesalahan
    && ["23503", "22003", "22P02"].includes(String(kesalahan.code))) {
    return Response.json({ pesan: "Data tidak valid" }, { status: 400 });
  }
  if (typeof kesalahan === "object" && kesalahan !== null && "code" in kesalahan && kesalahan.code === "23505") {
    const nama = "constraint" in kesalahan ? String(kesalahan.constraint) : "";
    return Response.json({
      pesan: nama.includes("pengguna_email") ? "Email sudah dipakai" : "Data dengan nilai tersebut sudah ada",
    }, { status: 400 });
  }
  if (typeof kesalahan === "object" && kesalahan !== null && "code" in kesalahan
    && ["40P01", "40001"].includes(String(kesalahan.code))) {
    return Response.json({ pesan: "Transaksi bentrok dengan permintaan lain. Coba lagi sebentar." }, { status: 400 });
  }
  const teks = kesalahan instanceof Error ? kesalahan.message : String(kesalahan);
  if (/timeout exceeded when trying to connect|Connection terminated due to connection timeout/i.test(teks)) {
    return Response.json({ pesan: "Server sedang sibuk. Coba lagi sebentar." }, { status: 503 });
  }
  const aman = teks
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/("(?:kata_sandi|password|token|rahasia|secret)"\s*:\s*")[^"]*"/gi, "$1[redacted]")
    .slice(0, 500);
  console.error("Galat server:", aman);
  return Response.json({ pesan: "Terjadi kesalahan pada server" }, { status: 500 });
}

export function asalValid(permintaan: Request): boolean {
  const situs = permintaan.headers.get("sec-fetch-site");
  if (situs && situs !== "same-origin" && situs !== "none") return false;
  const asal = permintaan.headers.get("origin");
  if (!asal) return true;
  try {
    return new URL(asal).host === (permintaan.headers.get("host") ?? "");
  } catch {
    return false;
  }
}

/** Pembatasan laju atomik: satu pernyataan SQL, aman untuk permintaan paralel. */
export async function izinLaju(kunci: string, batas: number, jendelaMs: number): Promise<boolean> {
  const sekarang = Date.now();
  // Bersihkan baris kedaluwarsa secara berkala tanpa menambah kueri pada setiap permintaan.
  if (Math.random() < 0.02) {
    await query("DELETE FROM pembatasan_laju WHERE reset_pada < $1", [sekarang]);
  }
  const baris = await querySatu<{ boleh: boolean }>(
    `INSERT INTO pembatasan_laju (kunci, jumlah, reset_pada) VALUES ($1, 1, $2)
     ON CONFLICT (kunci) DO UPDATE SET
       jumlah = CASE WHEN pembatasan_laju.reset_pada <= $3 THEN 1 ELSE pembatasan_laju.jumlah + 1 END,
       reset_pada = CASE WHEN pembatasan_laju.reset_pada <= $3 THEN EXCLUDED.reset_pada ELSE pembatasan_laju.reset_pada END
     RETURNING jumlah <= $4 AS boleh`,
    [kunci, sekarang + jendelaMs, sekarang, batas],
  );
  return Boolean(baris?.boleh);
}

type TingkatAkses = "publik" | "masuk" | "pemilik" | "kasir" | "dapur";

export async function aman(
  permintaan: Request,
  peran: TingkatAkses = "masuk",
  batasUkuran = BATAS_UKURAN,
): Promise<{ penolakan: Response | null; pengguna: PenggunaSesi | null }> {
  const panjang = Number(permintaan.headers.get("content-length") ?? "0");
  if (Number.isFinite(panjang) && panjang > batasUkuran) {
    return { penolakan: Response.json({ pesan: "Permintaan terlalu besar" }, { status: 413 }), pengguna: null };
  }
  if (!asalValid(permintaan)) {
    return { penolakan: Response.json({ pesan: "Asal permintaan tidak valid" }, { status: 403 }), pengguna: null };
  }

  const pengguna = peran === "publik" ? null : await penggunaSaatIni();
  if (peran !== "publik" && !pengguna) {
    return { penolakan: Response.json({ pesan: "Silakan masuk" }, { status: 401 }), pengguna: null };
  }
  if (peran === "pemilik" && pengguna?.peran !== "pemilik") {
    return { penolakan: Response.json({ pesan: "Hanya pemilik yang bisa melakukan ini" }, { status: 403 }), pengguna };
  }
  if (peran === "kasir" && !["pemilik", "kasir"].includes(pengguna?.peran ?? "")) {
    return { penolakan: Response.json({ pesan: "Hanya pemilik atau kasir yang bisa melakukan ini" }, { status: 403 }), pengguna };
  }
  if (peran === "dapur" && !["pemilik", "dapur"].includes(pengguna?.peran ?? "")) {
    return { penolakan: Response.json({ pesan: "Hanya pemilik atau staf dapur yang bisa melakukan ini" }, { status: 403 }), pengguna };
  }
  return { penolakan: null, pengguna };
}
