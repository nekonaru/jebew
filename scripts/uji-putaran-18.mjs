// Uji v8.0: menu utama wajib, opsional boleh kosong, dan jam pre-order divalidasi.
import { jadwalTerbuka } from "./bantu-jadwal.mjs";
const dasar = process.env.URL_UJI ?? "http://localhost:65000";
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
await api("/api/pengaturan", {
  method: "PUT", headers: { "Content-Type": "application/json", Cookie: cp },
  body: JSON.stringify({
    ...awal, jam_buka: "00:00", jam_tutup: "23:59",
    preorder_jam_buka: "00:00", preorder_jam_tutup: "23:59",
    jadwal_harian_aktif: "false",
  }),
});

const menu = JSON.parse((await api("/api/menu", { headers: H })).teks).menu ?? [];
const opsional = new Set(["Minuman", "Extra Topping"]);
const utama = menu.find((m) => !opsional.has(m.kategori));
const minuman = menu.find((m) => m.kategori === "Minuman");
const topping = menu.find((m) => m.kategori === "Extra Topping");
catat("data menu tersedia", Boolean(utama && minuman && topping), `${menu.length} menu`);

const besok = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const dasarPesanan = {
  nama_pelanggan: "Uji Alur", whatsapp: "081234567890",
  waktu_ambil: `${besok} 18:00`, slot_id: null, catatan: "",
};

if (minuman) {
  const hanyaMinuman = await api("/api/preorder", json({
    ...dasarPesanan, items: [{ menu_id: minuman.id, varian_id: null, jumlah: 1 }],
  }));
  catat("menu utama wajib ditolak", hanyaMinuman.status === 400, String(hanyaMinuman.status));
}
if (utama) {
  const tanpaOpsional = await api("/api/preorder", json({
    ...dasarPesanan, items: [{ menu_id: utama.id, varian_id: null, jumlah: 1 }],
  }));
  catat("minuman dan topping boleh kosong", tanpaOpsional.status === 201, String(tanpaOpsional.status));

  // Jendela disusun mengelilingi jam sekarang agar penolakan deterministik.
  const sekarangWIB = new Date(Date.now() + 7 * 3600000);
  const menitNow = sekarangWIB.getUTCHours() * 60 + sekarangWIB.getUTCMinutes();
  const fmt = (m) => {
    const x = ((m % 1440) + 1440) % 1440;
    return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
  };
  await api("/api/pengaturan", {
    method: "PUT", headers: { "Content-Type": "application/json", Cookie: cp },
    body: JSON.stringify({
      ...awal, jam_buka: "00:00", jam_tutup: "23:59",
      preorder_jam_buka: fmt(menitNow - 60), preorder_jam_tutup: fmt(menitNow + 60),
      jadwal_harian_aktif: "false",
    }),
  });
  const diLuarJam = await api("/api/preorder", json({
    ...dasarPesanan, waktu_ambil: `${besok} ${fmt(menitNow + 180)}`,
    items: [{ menu_id: utama.id, varian_id: null, jumlah: 1 }],
  }));
  catat("jam di luar pre-order ditolak", diLuarJam.status === 400, String(diLuarJam.status));
}

const pratinjau = await api("/api/preorder/pratinjau", json({
  items: utama ? [{ menu_id: utama.id, varian_id: null, jumlah: 1 }] : [],
  whatsapp: "081234567890",
}));
catat("pratinjau tersedia", pratinjau.status === 200
  && typeof JSON.parse(pratinjau.teks).ringkasan?.total === "number", String(pratinjau.status));

const halaman = await api("/");
catat("halaman menampilkan penanda wajib", halaman.status === 200
  && halaman.teks.includes("Menu utama, wajib"), String(halaman.status));

await pulihkanJadwal();
console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
