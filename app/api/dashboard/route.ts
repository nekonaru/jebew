import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { galat } from "@/lib/api-final.ts";
import { dataBerandaLengkap } from "@/lib/publik.ts";

export const runtime = "nodejs";

async function denganCobaUlang<T>(kerja: () => Promise<T>, sisa = 1): Promise<T> {
  try {
    return await kerja();
  } catch (kesalahan) {
    const teks = kesalahan instanceof Error ? kesalahan.message : String(kesalahan);
    if (sisa > 0 && /connection|timeout|terminated/i.test(teks)) {
      return denganCobaUlang(kerja, sisa - 1);
    }
    throw kesalahan;
  }
}

/** Satu respons untuk seluruh data publik yang dipakai konsumen, dengan ETag. */
export async function GET(req: Request) {
  try {
    const data = await denganCobaUlang(() => dataBerandaLengkap());
    // ETag mengabaikan hanya waktu hitung dan jam pembaruan, sehingga perubahan
    // status buka/tutup tetap terdeteksi klien.
    const tanpaWaktu = (s?: { buka: boolean; label: string; keterangan: string }) =>
      s ? { buka: s.buka, label: s.label, keterangan: s.keterangan } : s;
    const isiStabil = JSON.stringify({
      ...data, diperbarui: undefined,
      pengaturan: {
        ...data.pengaturan,
        status_toko: tanpaWaktu(data.pengaturan.status_toko),
        status_preorder: tanpaWaktu(data.pengaturan.status_preorder),
      },
    });
    const etag = `"${createHash("sha1").update(isiStabil).digest("hex")}"`;
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, {
        status: 304, headers: { ETag: etag, "Cache-Control": "no-store" },
      });
    }
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store", ETag: etag },
    });
  } catch (kesalahan) {
    return galat(kesalahan) as NextResponse;
  }
}
