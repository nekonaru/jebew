// Uji v8.6: validasi input, limbah, survei unik, dan pemulihan cadangan lengkap.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { jadwalTerbuka } from "./bantu-jadwal.mjs";
const dasar = process.env.URL_UJI ?? "http://localhost:39000";
const hasil = [];
const catat = (nama, lulus, rincian = "") => hasil.push(`${lulus ? "OK" : "??"} ${nama}${rincian ? ": " + rincian : ""}`);
const json = (badan, cookie) => ({
  method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
  body: JSON.stringify(badan),
});
async function api(path, opsi = {}) {
  const r = await fetch(dasar + path, opsi);
  return { status: r.status, teks: await r.text(), cookie: r.headers.get("set-cookie") };
}
const berkasEnv = path.join(process.cwd(), ".env.local");
if (existsSync(berkasEnv)) {
  for (const baris of readFileSync(berkasEnv, "utf8").split(/\r?\n/)) {
    const m = baris.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const klien = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "") ? undefined : { rejectUnauthorized: process.env.DATABASE_TLS_VERIFY !== "false" },
});
await klien.connect();

const pulihkanJadwal = await jadwalTerbuka(dasar);
const masuk = await api("/api/auth", json({ email: "pemilik@jebew.test", kata_sandi: "pemilik123" }));
const cp = masuk.cookie?.split(";")[0] ?? "";
const H = { Cookie: cp };

const jsonRusak = await api("/api/preorder", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: "{rusak",
});
catat("JSON rusak dibalas 400", jsonRusak.status === 400, String(jsonRusak.status));

const besok = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const tanpaDigit = await api("/api/preorder", json({
  items: [{ menu_id: 1, varian_id: null, jumlah: 1 }], nama_pelanggan: "Uji",
  whatsapp: "--------", waktu_ambil: `${besok} 18:00`, slot_id: null, catatan: "",
}));
catat("WhatsApp tanpa digit ditolak", tanpaDigit.status === 400, String(tanpaDigit.status));

const bahan = JSON.parse((await api("/api/bahan", { headers: H })).teks).bahan?.[0];
if (bahan) {
  const limbah = await api("/api/operasional", {
    ...json({ aksi: "limbah", bahan_id: bahan.id, jumlah: 999999999, alasan: "Uji" }, cp),
  });
  catat("limbah melebihi stok ditolak", limbah.status === 400, String(limbah.status));
}

const po = await api("/api/preorder", json({
  items: [{ menu_id: 1, varian_id: null, jumlah: 1 }], nama_pelanggan: "Uji Survei",
  whatsapp: "081234567890", waktu_ambil: `${besok} 18:00`, slot_id: null, catatan: "",
}));
const kodeLacak = po.status === 201 ? JSON.parse(po.teks).kode_lacak : "";
if (kodeLacak) {
  for (let n = 0; n < 2; n++) {
    await api("/api/survei", json({ kode_lacak: kodeLacak, whatsapp: "081234567890", nilai: 5, komentar: "Uji" }));
  }
  const hitung = await klien.query("SELECT COUNT(*)::int AS n FROM survei WHERE kode_lacak = $1", [kodeLacak]);
  catat("survei tidak ganda", Number(hitung.rows[0].n) === 1, String(hitung.rows[0].n));
}

const menu = JSON.parse((await api("/api/menu", { headers: H })).teks).menu?.[0];
if (menu) {
  await api("/api/langganan", {
    ...json({ nama: "Uji Cadangan", whatsapp: "081234567890", menu_id: menu.id,
      jumlah: 5, hari: [1, 2, 3], jam: "12:00", aktif: true }, cp),
  });
}
const ekspor = await api("/api/ekspor", { headers: H });
const cadangan = ekspor.status === 200 ? JSON.parse(ekspor.teks) : {};
catat("cadangan memuat tabel langganan", Array.isArray(cadangan.data?.langganan), String(ekspor.status));
catat("cadangan memuat tabel shift", Array.isArray(cadangan.data?.shift));
const adaArray = (cadangan.data?.langganan ?? []).some((l) => Array.isArray(l.hari));
catat("cadangan menyimpan array hari", adaArray, String(adaArray));

if (ekspor.status === 200) {
  const pulih = await api("/api/pulihkan", {
    ...json({ aplikasi: "Jebew", versi: cadangan.versi, dipotong: cadangan.dipotong ?? [],
      konfirmasi: "PULIHKAN", data: cadangan.data }, cp),
  });
  catat("cadangan bisa dipulihkan", pulih.status === 200, `${pulih.status} ${pulih.teks.slice(0, 120)}`);
  const setelah = await api("/api/preorder?status=semua", { headers: H });
  catat("data pesanan kembali ada", setelah.status === 200
    && (JSON.parse(setelah.teks).preorder ?? []).length > 0, String(setelah.status));
}

await klien.end();
await pulihkanJadwal();
console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
