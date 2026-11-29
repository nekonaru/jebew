// Uji v7.4: matriks hak akses dan konsistensi sumber data.
const dasar = process.env.URL_UJI ?? "http://localhost:61000";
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

const owner = await api("/api/auth", json({ email: "pemilik@jebew.test", kata_sandi: "pemilik123" }));
const cp = owner.cookie?.split(";")[0] ?? "";
const H = { Cookie: cp };

const dashboard = await api("/api/dashboard");
const d = dashboard.status === 200 ? JSON.parse(dashboard.teks) : {};
const beranda = await api("/");
catat("beranda cocok dengan dashboard", beranda.status === 200
  && beranda.teks.includes(String(d.pengaturan?.status_toko?.label ?? "")), String(d.pengaturan?.status_toko?.label));

const resep = await api("/api/pengaturan", { headers: H });
catat("pengaturan pemilik terbaca", resep.status === 200, String(resep.status));

const emailDapur = `dapur-${Date.now()}@jebew.test`;
const tambah = await api("/api/pengguna", {
  ...json({ email: emailDapur, nama: "Uji Dapur", kata_sandi: "dapur12345", peran: "dapur", aktif: true }, cp),
});
catat("pengguna dapur dibuat", tambah.status === 201 || tambah.status === 200, String(tambah.status));
const daftar = await api("/api/pengguna", { headers: H });
const idDapur = (JSON.parse(daftar.teks).pengguna ?? []).find((u) => u.email === emailDapur)?.id;
if (idDapur) {
  const masukDapur = await api("/api/auth", json({ email: emailDapur, kata_sandi: "dapur12345" }));
  const cd = masukDapur.cookie?.split(";")[0] ?? "";
  catat("dapur masuk", masukDapur.status === 200, String(masukDapur.status));
  const boleh = await api("/api/preorder?status=semua", { headers: { Cookie: cd } });
  catat("dapur boleh melihat preorder", boleh.status === 200, String(boleh.status));
  const dilarang = await api("/api/pengaturan", { headers: { Cookie: cd } });
  catat("dapur dilarang pengaturan", dilarang.status === 403, String(dilarang.status));
  const dilarangLaporan = await api("/api/laporan?dari=2026-11-01&sampai=2026-11-01", { headers: { Cookie: cd } });
  catat("dapur dilarang laporan", dilarangLaporan.status === 403, String(dilarangLaporan.status));
  await api(`/api/pengguna?id=${idDapur}`, { method: "DELETE", headers: H });
}

const pratinjau = await api("/api/preorder/pratinjau", json({
  items: [{ menu_id: 28, varian_id: null, jumlah: 1 }], whatsapp: "081234567890",
}));
catat("pratinjau checkout tersedia", pratinjau.status === 200
  && typeof JSON.parse(pratinjau.teks).ringkasan?.total === "number", String(pratinjau.status));

console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
