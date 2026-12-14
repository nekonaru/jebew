// Uji v8.15: markup pre-order dan biaya layanan.
import { jadwalTerbuka } from "./bantu-jadwal.mjs";
const dasar = process.env.URL_UJI ?? "http://localhost:55000";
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

const pulihkanJadwal = await jadwalTerbuka(dasar);
const masuk = await api("/api/auth", json({ email: "pemilik@jebew.test", kata_sandi: "pemilik123" }));
const cp = masuk.cookie?.split(";")[0] ?? "";
const H = { Cookie: cp };
const awal = JSON.parse((await api("/api/pengaturan", { headers: H })).teks);

async function simpan(tambahan) {
  const r = await api("/api/pengaturan", {
    method: "PUT", headers: { "Content-Type": "application/json", Cookie: cp },
    body: JSON.stringify({ ...awal, ...tambahan }),
  });
  return r.status;
}

const statusSimpan = await simpan({
  markup_persen: "10", markup_min: "0", markup_maks: "0",
  layanan_tetap: "2000", layanan_persen: "0", layanan_min: "0", layanan_maks: "0",
  ppn_aktif: "false", ppn_persen: "0",
});
catat("pengaturan markup tersimpan", statusSimpan === 200, String(statusSimpan));

const besok = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const po = await api("/api/preorder", json({
  items: [{ menu_id: 1, varian_id: null, jumlah: 1 }], nama_pelanggan: "Uji Markup",
  whatsapp: "081234567890", waktu_ambil: `${besok} 18:00`, slot_id: null, catatan: "",
}));
const isi = po.status === 201 ? JSON.parse(po.teks) : {};
catat("pesanan dengan markup diterima", po.status === 201, `${po.status} ${po.teks.slice(0, 80)}`);
catat("markup 10 persen dihitung", isi.ringkasan?.markup === 1000, String(isi.ringkasan?.markup));
catat("biaya layanan tetap dihitung", isi.ringkasan?.layanan === 2000, String(isi.ringkasan?.layanan));
catat("total memuat markup dan layanan", isi.total === 13000, String(isi.total));
catat("pesan WhatsApp memuat markup", String(isi.pesan ?? "").includes("Markup pre-order"));
catat("pesan WhatsApp memuat layanan", String(isi.pesan ?? "").includes("Biaya layanan"));

if (isi.kode_lacak) {
  const lacak = await api(`/api/lacak?kode=${isi.kode_lacak}`);
  catat("lacak memakai total yang sama", JSON.parse(lacak.teks).total === 13000, String(JSON.parse(lacak.teks).total));
}

const pratinjau = await api("/api/preorder/pratinjau", json({
  items: [{ menu_id: 1, varian_id: null, jumlah: 1 }], whatsapp: "081234567890",
}));
const ringkas = pratinjau.status === 200 ? JSON.parse(pratinjau.teks).ringkasan : {};
catat("pratinjau sama dengan pesanan", ringkas.total === 13000, `${ringkas.total}`);

await simpan({
  markup_persen: "0", markup_min: "0", markup_maks: "0",
  layanan_tetap: "0", layanan_persen: "0", layanan_min: "0", layanan_maks: "0",
});
await pulihkanJadwal();
console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
