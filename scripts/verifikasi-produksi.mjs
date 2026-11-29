// Verifikasi produksi satu perintah. Tidak memerlukan kredensial.
const dasar = (process.env.URL_PRODUKSI ?? "https://jebew-final.vercel.app").replace(/\/$/, "");
const hasil = [];
const catat = (nama, lulus, rincian = "") => hasil.push(`${lulus ? "OK" : "??"} ${nama}${rincian ? ": " + rincian : ""}`);

async function ambil(path) {
  const r = await fetch(dasar + path, { headers: { "Cache-Control": "no-cache" } });
  return { status: r.status, teks: await r.text() };
}

try {
  const health = await ambil("/api/health");
  const h = health.status === 200 ? JSON.parse(health.teks) : {};
  catat("health", health.status === 200 && h.siap === true, `${h.versi ?? "-"}`);

  for (const path of ["/", "/promo", "/artikel", "/api/dashboard", "/api/zona-kirim", "/api/lokasi?publik=true"]) {
    const r = await ambil(path);
    catat(path, r.status === 200, String(r.status));
  }

  const d = JSON.parse((await ambil("/api/dashboard")).teks);
  const toko = d.pengaturan?.status_toko ?? {};
  const po = d.pengaturan?.status_preorder ?? {};
  catat("status memuat sumber", Boolean(toko.sumber && po.sumber), `${toko.sumber} / ${po.sumber}`);
  catat("status memuat waktu WIB", String(toko.dihitung_pada ?? "").endsWith("+07:00"), String(toko.dihitung_pada));
  catat("label status tersedia", Boolean(toko.label && po.label), `${toko.label} / ${po.label}`);

  const beranda = await ambil("/");
  catat("beranda menampilkan label server", beranda.teks.includes(String(toko.label)), String(toko.label));
} catch (e) {
  catat("verifikasi", false, e instanceof Error ? e.message : "Gagal");
}

console.log(hasil.join("\n"));
const gagal = hasil.filter((x) => x.startsWith("??")).length;
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${gagal}`);
if (gagal > 0) process.exitCode = 1;
