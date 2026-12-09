import { NextResponse } from "next/server";
import { z } from "zod";
import { aman, bacaJsonTerbatasi, galat, izinLaju } from "@/lib/api-final.ts";
import { jalankan, query, querySatu } from "@/lib/database.ts";
import { nomorSama, nomorWhatsApp, nomorValid} from "@/lib/wa.ts";

export const runtime = "nodejs";

const skema = z.object({
  kode_lacak: z.string().trim().min(4).max(20),
  whatsapp: z.string().trim().regex(/^[0-9+\-() ]{8,20}$/).refine(nomorValid, "Nomor WhatsApp tidak valid"),
}).strict();

function kunci(req: Request, kode: string): string {
  return `privasi:${req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "lokal"}:${kode.slice(-4)}`;
}

/** Pastikan nomor dan kode lacak benar-benar milik satu pesanan. */
async function verifikasi(kodeLacak: string, whatsapp: string) {
  const baris = await querySatu<{ whatsapp: string }>(
    "SELECT whatsapp FROM preorder WHERE kode_lacak = $1",
    [kodeLacak.trim().toUpperCase()],
  );
  if (!baris || !nomorSama(baris.whatsapp, whatsapp)) return null;
  return baris;
}

/** Unduh data pelanggan setelah membuktikan kode lacak dan nomor WhatsApp. */
export async function GET(req: Request) {
  try {
    const { penolakan } = await aman(req, "publik");
    if (penolakan) return penolakan;
    const p = new URL(req.url).searchParams;
    const hasil = skema.safeParse({ kode_lacak: p.get("kode_lacak") ?? "", whatsapp: p.get("whatsapp") ?? "" });
    if (!hasil.success) return NextResponse.json({ pesan: "Kode lacak dan WhatsApp wajib diisi" }, { status: 400 });
    if (!(await izinLaju(kunci(req, hasil.data.kode_lacak), 10, 60 * 1000))) {
      return NextResponse.json({ pesan: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
    }
    const pemilik = await verifikasi(hasil.data.kode_lacak, hasil.data.whatsapp);
    if (!pemilik) return NextResponse.json({ pesan: "Kode lacak dan WhatsApp tidak cocok" }, { status: 403 });
    const nomor = nomorWhatsApp(hasil.data.whatsapp);
    const kode = hasil.data.kode_lacak.trim().toUpperCase();
    const [preorder, poin, ulasan, survei] = await Promise.all([
      querySatu("SELECT kode, nama_pelanggan, whatsapp, waktu_ambil, status, catatan, dibuat_pada FROM preorder WHERE kode_lacak = $1", [kode])
        .then((baris) => baris ? [baris] : []),
      querySatu("SELECT poin, total_belanja, dibuat_pada FROM poin_pelanggan WHERE whatsapp = $1", [nomor])
        .then((baris) => baris ? [baris] : []),
      querySatu("SELECT rating, komentar, dibuat_pada FROM ulasan WHERE kode_lacak = $1", [kode])
        .then((baris) => baris ? [baris] : []),
      querySatu("SELECT nilai, komentar, dibuat_pada FROM survei WHERE kode_lacak = $1", [kode])
        .then((baris) => baris ? [baris] : []),
    ]);
    return NextResponse.json({ whatsapp: nomor, preorder, poin, ulasan, survei });
  } catch (e) { return galat(e) as NextResponse; }
}

/** Anonimisasi satu pesanan setelah verifikasi kode lacak dan WhatsApp. */
export async function DELETE(req: Request) {
  try {
    const { penolakan } = await aman(req, "publik");
    if (penolakan) return penolakan;
    const badan = skema.parse(await bacaJsonTerbatasi(req));
    if (!(await izinLaju(kunci(req, badan.kode_lacak), 5, 60 * 1000))) {
      return NextResponse.json({ pesan: "Terlalu banyak permintaan. Coba lagi sebentar." }, { status: 429 });
    }
    if (new URL(req.url).searchParams.get("konfirmasi") !== "HAPUS") {
      return NextResponse.json({ pesan: "Tambahkan ?konfirmasi=HAPUS untuk menganonimisasi data" }, { status: 400 });
    }
    const pemilik = await verifikasi(badan.kode_lacak, badan.whatsapp);
    if (!pemilik) return NextResponse.json({ pesan: "Kode lacak dan WhatsApp tidak cocok" }, { status: 403 });
    const kode = badan.kode_lacak.trim().toUpperCase();
    // Setelah kepemilikan terbukti, bersihkan seluruh data pribadi nomor itu, bukan satu pesanan saja.
    const nomor = pemilik.whatsapp;
    const semuaKode = (await query<{ kode_lacak: string }>(
      "SELECT kode_lacak FROM preorder WHERE whatsapp = $1", [nomor],
    )).map((b) => b.kode_lacak);
    for (const k of new Set([kode, ...semuaKode])) {
      await jalankan("DELETE FROM ulasan WHERE kode_lacak = $1", [k]);
      await jalankan("DELETE FROM survei WHERE kode_lacak = $1", [k]);
      await jalankan("UPDATE piutang SET nama = 'Pelanggan' WHERE kode_lacak = $1", [k]);
    }
    await jalankan(
      "UPDATE preorder SET nama_pelanggan = 'Pelanggan', catatan = '', whatsapp = 'ANON' || RIGHT(whatsapp, 4) WHERE whatsapp = $1",
      [nomor],
    );
    await jalankan("UPDATE notifikasi SET tujuan = 'ANON' WHERE tujuan = $1", [nomor]);
    await jalankan("UPDATE langganan SET whatsapp = 'ANON' WHERE whatsapp = $1", [nomor]);
    await jalankan("DELETE FROM poin_pelanggan WHERE whatsapp = $1", [nomor]);
    await jalankan("DELETE FROM poin_mutasi WHERE whatsapp = $1", [nomor]);
    return NextResponse.json({ berhasil: true, pesanan: semuaKode.length + 1 });
  } catch (e) { return galat(e) as NextResponse; }
}
