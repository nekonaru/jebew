import { NextResponse } from "next/server";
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

/** Satu respons untuk seluruh data publik yang dipakai konsumen. */
export async function GET() {
  try {
    const data = await denganCobaUlang(() => dataBerandaLengkap());
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (kesalahan) {
    return galat(kesalahan) as NextResponse;
  }
}
