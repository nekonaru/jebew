// Uji v7.0: status WIB konsisten antara dashboard, halaman, dan diagnostik.
const dasar = process.env.URL_UJI ?? "http://localhost:60000";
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

const sehat = await api("/api/health");
catat("health versi 7", sehat.status === 200 && Number(String(JSON.parse(sehat.teks).versi).split(".")[0]) >= 7, String(sehat.status));

const dashboard = await api("/api/dashboard");
const d = dashboard.status === 200 ? JSON.parse(dashboard.teks) : {};
const toko = d.pengaturan?.status_toko ?? {};
const po = d.pengaturan?.status_preorder ?? {};
catat("dashboard memuat status", Boolean(toko.label && po.label), `${toko.label} / ${po.label}`);
catat("sumber status pengaturan", toko.sumber === "pengaturan", String(toko.sumber));
catat("waktu dihitung WIB", String(toko.dihitung_pada ?? "").endsWith("+07:00"), String(toko.dihitung_pada));
catat("jam toko sesuai pengaturan",
  String(toko.keterangan ?? "").includes(String(d.pengaturan?.jam_tutup ?? "")),
  String(toko.keterangan));

const halaman = await api("/");
catat("halaman memuat label status yang sama", halaman.status === 200 && halaman.teks.includes(String(toko.label)), String(halaman.status));

const masuk = await api("/api/auth", json({ email: "pemilik@jebew.test", kata_sandi: "pemilik123" }));
const cp = masuk.cookie?.split(";")[0] ?? "";
if (cp) {
  const diagnostik = await api("/api/diagnostik/jadwal", { headers: { Cookie: cp } });
  const diag = diagnostik.status === 200 ? JSON.parse(diagnostik.teks) : {};
  catat("diagnostik tersedia", diagnostik.status === 200 && Boolean(diag.waktu?.jam), String(diagnostik.status));
  catat("diagnostik cocok dengan dashboard",
    diag.status_toko?.label === toko.label && diag.status_preorder?.label === po.label,
    `${diag.status_toko?.label} / ${toko.label}`);
  catat("diagnostik menunjukkan jam WIB", /^\d{2}:\d{2}$/.test(String(diag.waktu?.jam ?? "")), String(diag.waktu?.jam));
}

console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
