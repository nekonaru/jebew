// Uji v8.4: pengembalian poin dan promo saat batal, hapus promo, dan cadangan lengkap.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { jadwalTerbuka } from "./bantu-jadwal.mjs";

const dasar = process.env.URL_UJI ?? "http://localhost:36000";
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

// Siapkan pelanggan uji dengan saldo poin lewat database lokal.
const berkasEnv = path.join(process.cwd(), ".env.local");
if (existsSync(berkasEnv)) {
  for (const baris of readFileSync(berkasEnv, "utf8").split(/\r?\n/)) {
    const cocok = baris.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (cocok && !process.env[cocok[1]]) process.env[cocok[1]] = cocok[2].replace(/^["']|["']$/g, "");
  }
}
const waUji = "081299000111";
const klien = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "") ? undefined : { rejectUnauthorized: process.env.DATABASE_TLS_VERIFY !== "false" },
});
await klien.connect();
await klien.query(
  `INSERT INTO poin_pelanggan (whatsapp, poin, total_belanja) VALUES ($1, 500, 0)
   ON CONFLICT (whatsapp) DO UPDATE SET poin = 500`,
  ["6281299000111"],
);

const pulihkanJadwal = await jadwalTerbuka(dasar);
const masuk = await api("/api/auth", json({ email: "pemilik@jebew.test", kata_sandi: "pemilik123" }));
const cp = masuk.cookie?.split(";")[0] ?? "";
const H = { Cookie: cp };
const besok = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

const kodePromo = `REF${Date.now().toString().slice(-6)}`;
await api("/api/promo", {
  ...json({ kode: kodePromo, jenis: "nominal", nilai: 1000, minimum_belanja: 0, kuota: 5,
    berlaku_dari: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()), berlaku_sampai: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()),
    aktif: true, jam_mulai: "00:00", jam_selesai: "23:59" }, cp),
});
const po = await api("/api/preorder", json({
  items: [{ menu_id: 1, varian_id: null, jumlah: 1 }], nama_pelanggan: "Uji Refund",
  whatsapp: waUji, waktu_ambil: `${besok} 18:00`, slot_id: null, catatan: "",
  kode_promo: kodePromo, poin_dipakai: 100,
}));
const hasilPo = po.status === 201 ? JSON.parse(po.teks) : {};
catat("pesanan dengan poin dan promo dibuat", po.status === 201, `${po.status} ${po.teks.slice(0, 80)}`);

const saldoSetelahPakai = JSON.parse((await api(`/api/poin?whatsapp=${waUji}`)).teks).poin;
catat("poin terpotong", saldoSetelahPakai === 400, String(saldoSetelahPakai));
const promoSetelahPakai = (JSON.parse((await api("/api/promo", { headers: H })).teks).promo ?? [])
  .find((p) => p.kode === kodePromo);
catat("kuota promo terpakai", Number(promoSetelahPakai?.terpakai) === 1, String(promoSetelahPakai?.terpakai));

if (hasilPo.kode) {
  const idPo = (JSON.parse((await api("/api/preorder?status=semua", { headers: H })).teks).preorder ?? [])
    .find((p) => p.kode_lacak === hasilPo.kode_lacak)?.id;
  const batal = await api("/api/preorder", {
    method: "PUT", headers: { "Content-Type": "application/json", Cookie: cp },
    body: JSON.stringify({ id: idPo, status: "batal" }),
  });
  catat("pesanan dibatalkan", batal.status === 200, String(batal.status));
  const saldoKembali = JSON.parse((await api(`/api/poin?whatsapp=${waUji}`)).teks).poin;
  catat("poin dikembalikan", saldoKembali === 500, String(saldoKembali));
  const promoKembali = (JSON.parse((await api("/api/promo", { headers: H })).teks).promo ?? [])
    .find((p) => p.kode === kodePromo);
  catat("kuota promo dikembalikan", Number(promoKembali?.terpakai) === 0, String(promoKembali?.terpakai));

  await api("/api/preorder", {
    method: "PUT", headers: { "Content-Type": "application/json", Cookie: cp },
    body: JSON.stringify({ id: idPo, status: "batal" }),
  });
  const saldoKedua = JSON.parse((await api(`/api/poin?whatsapp=${waUji}`)).teks).poin;
  catat("batal kedua tidak menambah poin", saldoKedua === 500, String(saldoKedua));
}

const hapus = await api(`/api/promo?id=${promoSetelahPakai?.id ?? 0}`, { method: "DELETE", headers: H });
catat("promo dihapus", hapus.status === 200, String(hapus.status));
const sisaPromo = (JSON.parse((await api("/api/promo", { headers: H })).teks).promo ?? [])
  .some((p) => p.kode === kodePromo);
catat("promo hilang dari daftar", sisaPromo === false, String(sisaPromo));

const ekspor = await api("/api/ekspor", { headers: H });
const cadangan = ekspor.status === 200 ? JSON.parse(ekspor.teks) : {};
catat("cadangan memuat tabel promo", Array.isArray(cadangan.data?.promo), String(ekspor.status));
catat("cadangan memuat tabel zona", Array.isArray(cadangan.data?.zona_kirim));
catat("cadangan memuat tabel poin", Array.isArray(cadangan.data?.poin_pelanggan));
catat("cadangan tanpa kata sandi", !ekspor.teks.includes("kata_sandi\":"));

await klien.query("DELETE FROM poin_pelanggan WHERE whatsapp = $1", ["6281299000111"]);
await klien.end();
await pulihkanJadwal();
console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
