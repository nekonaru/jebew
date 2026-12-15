// Uji v8.26: alur 2FA lengkap, tantangan sekali pakai, dan penonaktifan dengan kode.
import { kodeTOTP } from "../lib/totp.ts";

const dasar = process.env.URL_UJI ?? "http://localhost:49000";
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

const pemilik = await api("/api/auth", json({ email: "pemilik@jebew.test", kata_sandi: "pemilik123" }));
const cp = pemilik.cookie?.split(";")[0] ?? "";
catat("pemilik masuk", pemilik.status === 200, String(pemilik.status));

const email = `uji2fa-${Date.now()}@jebew.test`;
const sandi = "sandiUji123";
const buat = await api("/api/pengguna", json({
  email, nama: "Uji 2FA", kata_sandi: sandi, peran: "kasir", aktif: true,
}, cp));
catat("pengguna uji dibuat", buat.status === 200 || buat.status === 201, String(buat.status));

const masuk1 = await api("/api/auth", json({ email, kata_sandi: sandi }));
const c1 = masuk1.cookie?.split(";")[0] ?? "";
catat("masuk tanpa 2FA", masuk1.status === 200, String(masuk1.status));

const mulai = await api("/api/auth/2fa", { method: "POST", headers: { Cookie: c1 } });
const rahasia = mulai.status === 200 ? JSON.parse(mulai.teks).rahasia : "";
catat("rahasia 2FA dibuat", Boolean(rahasia), String(mulai.status));

const kode1 = kodeTOTP(rahasia);
const aktifkan = await api("/api/auth/2fa", {
  method: "PUT", headers: { "Content-Type": "application/json", Cookie: c1 }, body: JSON.stringify({ kode: kode1 }),
});
catat("2FA diaktifkan", aktifkan.status === 200, String(aktifkan.status));

const timpa = await api("/api/auth/2fa", { method: "POST", headers: { Cookie: c1 } });
catat("rahasia aktif tidak bisa ditimpa", timpa.status === 400, String(timpa.status));

const masuk2 = await api("/api/auth", json({ email, kata_sandi: sandi }));
const isi2 = masuk2.status === 200 ? JSON.parse(masuk2.teks) : {};
const tantangan = isi2.tantangan ?? "";
catat("login meminta 2FA", isi2.butuh2fa === true && Boolean(tantangan), String(masuk2.status));

const kode2 = kodeTOTP(rahasia);
const verifikasi = await api("/api/auth/2fa/verifikasi", json({ tantangan, kode: kode2 }));
catat("kode 2FA benar diterima", verifikasi.status === 200, String(verifikasi.status));
const c2 = verifikasi.cookie?.split(";")[0] ?? "";
const sesi = await api("/api/auth", { headers: { Cookie: c2 } });
catat("sesi 2FA berlaku", JSON.parse(sesi.teks).masuk === true, String(sesi.status));

const ulang = await api("/api/auth/2fa/verifikasi", json({ tantangan, kode: kodeTOTP(rahasia) }));
catat("tantangan tidak bisa dipakai ulang", ulang.status === 400, String(ulang.status));

const matikan = await api("/api/auth/2fa", {
  method: "DELETE", headers: { "Content-Type": "application/json", Cookie: c2 },
  body: JSON.stringify({ kode: kodeTOTP(rahasia) }),
});
catat("2FA dinonaktifkan dengan kode", matikan.status === 200, String(matikan.status));

const masuk3 = await api("/api/auth", json({ email, kata_sandi: sandi }));
const isi3 = masuk3.status === 200 ? JSON.parse(masuk3.teks) : {};
catat("login biasa setelah 2FA mati", isi3.masuk === true && !isi3.butuh2fa, String(masuk3.status));

const daftar = await api("/api/pengguna", { headers: { Cookie: cp } });
const id = (JSON.parse(daftar.teks).pengguna ?? []).find((u) => u.email === email)?.id;
if (id) await api(`/api/pengguna?id=${id}`, { method: "DELETE", headers: { Cookie: cp } });

console.log(hasil.join("\n"));
console.log(`\nTOTAL: ${hasil.length}, GAGAL: ${hasil.filter((x) => x.startsWith("??")).length}`);
