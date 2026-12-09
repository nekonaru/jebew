// Status operasional toko dan pre-order. Semua perhitungan memakai WIB.

export type StatusJadwal = {
  buka: boolean;
  label: string;
  keterangan: string;
  sumber: string;
  dihitung_pada: string;
};

export type JadwalHari = {
  jenis?: string; hari: number; jam_buka: string; jam_tutup: string; aktif: boolean;
};

const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Waktu WIB sebagai menit sejak tengah malam, tanggal, dan indeks hari. */
export function wibSekarang(sekarang: Date = new Date()): {
  menit: number; jam: string; tanggal: string; hari: number;
} {
  const lokal = new Date(sekarang.getTime() + WIB_OFFSET_MS);
  const jam = String(lokal.getUTCHours()).padStart(2, "0")
    + ":" + String(lokal.getUTCMinutes()).padStart(2, "0");
  return {
    menit: lokal.getUTCHours() * 60 + lokal.getUTCMinutes(),
    jam,
    tanggal: lokal.toISOString().slice(0, 10),
    hari: lokal.getUTCDay(),
  };
}

function indeksHari(nama: string): number {
  const bersih = nama.trim().toLowerCase();
  return NAMA_HARI.findIndex((h) => h.toLowerCase() === bersih);
}

/** Cek apakah hari ini termasuk rentang hari, misalnya "Senin - Minggu". */
export function hariTermasuk(rentang: string, sekarang: Date = new Date()): boolean {
  const indeksSekarang = wibSekarang(sekarang).hari;
  const bagian = rentang.split("-").map((b) => b.trim());
  if (bagian.length === 1) {
    const indeks = indeksHari(bagian[0]);
    return indeks >= 0 && indeks === indeksSekarang;
  }
  if (bagian.length !== 2) return false;
  const mulai = indeksHari(bagian[0]);
  const selesai = indeksHari(bagian[1]);
  if (mulai < 0 || selesai < 0) return false;
  if (mulai <= selesai) return indeksSekarang >= mulai && indeksSekarang <= selesai;
  return indeksSekarang >= mulai || indeksSekarang <= selesai;
}

export function menitDariJam(jam: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) return 0;
  return Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3, 5));
}

/** Cek menit berada di rentang, termasuk rentang yang melewati tengah malam. */
export function menitDalamRentang(menit: number, mulai: string, selesai: string): boolean {
  const awal = menitDariJam(mulai);
  const akhir = menitDariJam(selesai);
  if (awal === akhir) return true;
  if (awal < akhir) return menit >= awal && menit < akhir;
  return menit >= awal || menit < akhir;
}

/** Cek jam berada di rentang, termasuk rentang yang melewati tengah malam. */
export function jamDalamRentang(jam: string, mulai: string, selesai: string): boolean {
  return menitDalamRentang(menitDariJam(jam), mulai, selesai);
}

/** Daftar jam tiap 30 menit di dalam rentang buka, termasuk lintas tengah malam. */
export function daftarJam(buka: string, tutup: string): string[] {
  const awal = menitDariJam(buka);
  const akhir = menitDariJam(tutup);
  const hasil: string[] = [];
  const label = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  if (awal === akhir) {
    for (let m = 0; m < 1440; m += 30) hasil.push(label(m));
    return hasil;
  }
  let m = awal;
  for (let n = 0; n < 48 && menitDalamRentang(m, buka, tutup); n++) {
    hasil.push(label(m));
    m = (m + 30) % 1440;
  }
  return hasil;
}

function teks(nilai: unknown, cadangan: string): string {
  return typeof nilai === "string" && nilai ? nilai : cadangan;
}

function jadwalDiaktifkan(pengaturan: Record<string, unknown>): boolean {
  return teks(pengaturan.jadwal_harian_aktif, "false") === "true";
}

function jadwalHariIni(
  jadwal: JadwalHari[] | undefined, jenis: string, hari: number,
): JadwalHari | null {
  if (!jadwal?.length) return null;
  return jadwal.find((j) => j.jenis === jenis && j.hari === hari) ?? null;
}

/** Rentang jam yang berlaku pada satu tanggal, termasuk sisa shift kemarin yang melewati tengah malam. */
export function rentangTanggal(
  pengaturan: Record<string, unknown>, jadwal: JadwalHari[] | undefined,
  jenis: "toko" | "preorder", tanggal: string, libur: string[] = [],
): { buka: string; tutup: string }[] {
  if (libur.includes(tanggal)) return [];
  const hari = new Date(`${tanggal}T00:00:00Z`).getUTCDay();
  const pakai = jadwalDiaktifkan(pengaturan);
  const hariIni = pakai ? jadwalHariIni(jadwal, jenis, hari) : null;
  const kemarin = pakai ? jadwalHariIni(jadwal, jenis, (hari + 6) % 7) : null;
  const umumBuka = jenis === "toko"
    ? teks(pengaturan.jam_buka, "10:00")
    : teks(pengaturan.preorder_jam_buka, teks(pengaturan.jam_buka, "10:00"));
  const umumTutup = jenis === "toko"
    ? teks(pengaturan.jam_tutup, "21:00")
    : teks(pengaturan.preorder_jam_tutup, teks(pengaturan.jam_tutup, "21:00"));

  const hasil: { buka: string; tutup: string }[] = [];
  if (kemarin?.aktif && menitDariJam(kemarin.jam_buka) > menitDariJam(kemarin.jam_tutup)) {
    hasil.push({ buka: "00:00", tutup: kemarin.jam_tutup });
  }
  if (hariIni && !hariIni.aktif) return hasil;
  const buka = hariIni?.jam_buka ?? umumBuka;
  const tutup = hariIni?.jam_tutup ?? umumTutup;
  const awal = menitDariJam(buka);
  const akhir = menitDariJam(tutup);
  if (awal === akhir) hasil.push({ buka: "00:00", tutup: "23:59" });
  else if (awal < akhir) hasil.push({ buka, tutup });
  else hasil.push({ buka, tutup: "23:59" });
  return hasil;
}

/** Apakah jam tertentu berada di salah satu rentang tanggal. */
export function jamDiRentang(rentang: { buka: string; tutup: string }[], jam: string): boolean {
  return rentang.some((r) => jamDalamRentang(jam, r.buka, r.tutup));
}

/** Jam pre-order untuk satu tanggal, memakai jadwal harian bila diaktifkan. */
export function jamPreorderUntukTanggal(
  pengaturan: Record<string, unknown>, jadwal: JadwalHari[] | undefined, tanggal: string,
  libur: string[] = [],
): { buka: string; tutup: string; tersedia: boolean; rentang: { buka: string; tutup: string }[] } {
  const hari = new Date(`${tanggal}T00:00:00Z`).getUTCDay();
  const aktif = jadwalDiaktifkan(pengaturan);
  const harian = aktif ? jadwalHariIni(jadwal, "preorder", hari) : null;
  const rentang = rentangTanggal(pengaturan, jadwal, "preorder", tanggal, libur);
  return {
    buka: harian?.jam_buka ?? teks(pengaturan.preorder_jam_buka, teks(pengaturan.jam_buka, "10:00")),
    tutup: harian?.jam_tutup ?? teks(pengaturan.preorder_jam_tutup, teks(pengaturan.jam_tutup, "21:00")),
    tersedia: rentang.length > 0,
    rentang,
  };
}

function dasarStatus(sekarang: Date): Pick<StatusJadwal, "dihitung_pada"> {
  return {
    dihitung_pada: new Date(sekarang.getTime() + WIB_OFFSET_MS).toISOString().replace("Z", "+07:00"),
  };
}

/** Status toko berdasarkan jadwal usaha. */
export function statusToko(
  pengaturan: Record<string, unknown>, sekarang: Date = new Date(),
  jadwal?: JadwalHari[], libur: string[] = [],
): StatusJadwal {
  const waktu = wibSekarang(sekarang);
  const dasar = dasarStatus(sekarang);
  if (teks(pengaturan.toko_aktif, "true") === "false") {
    return { buka: false, label: "Toko tutup", keterangan: "Pemilik sedang menutup toko", sumber: "pengaturan", ...dasar };
  }
  if (libur.includes(waktu.tanggal)) {
    return { buka: false, label: "Toko tutup", keterangan: "Hari libur", sumber: "hari_libur", ...dasar };
  }
  const pakaiHarian = jadwalDiaktifkan(pengaturan);
  const harian = pakaiHarian ? jadwalHariIni(jadwal, "toko", waktu.hari) : null;
  const sumber = harian ? "jadwal_harian" : "pengaturan";
  if (!pakaiHarian && !hariTermasuk(teks(pengaturan.hari_buka, "Senin - Minggu"), sekarang)) {
    return { buka: false, label: "Toko tutup", keterangan: `Hari libur: ${teks(pengaturan.hari_buka, "Senin - Minggu")}`,
      sumber, ...dasar };
  }
  const jamBuka = harian?.jam_buka ?? teks(pengaturan.jam_buka, "10:00");
  const jamTutup = harian?.jam_tutup ?? teks(pengaturan.jam_tutup, "21:00");
  const rentang = rentangTanggal(pengaturan, jadwal, "toko", waktu.tanggal, libur);
  if (rentang.length === 0) {
    return { buka: false, label: "Toko tutup", keterangan: "Libur pada hari ini",
      sumber, ...dasar };
  }
  if (!rentang.some((r) => menitDalamRentang(waktu.menit, r.buka, r.tutup))) {
    return { buka: false, label: "Toko tutup", keterangan: `Buka ${jamBuka} - ${jamTutup} WIB`,
      sumber, ...dasar };
  }
  return { buka: true, label: "Toko buka", keterangan: `Buka sampai ${jamTutup} WIB`, sumber, ...dasar };
}

/** Status pre-order. Terpisah dari status toko. */
export function statusPreorder(
  pengaturan: Record<string, unknown>, sekarang: Date = new Date(),
  jadwal?: JadwalHari[], libur: string[] = [],
): StatusJadwal {
  const waktu = wibSekarang(sekarang);
  const dasar = dasarStatus(sekarang);
  if (teks(pengaturan.preorder_aktif, "true") === "false") {
    return { buka: false, label: "Pre-order ditutup", keterangan: "Pemilik belum membuka pre-order", sumber: "pengaturan", ...dasar };
  }
  if (libur.includes(waktu.tanggal)) {
    return { buka: false, label: "Pre-order ditutup", keterangan: "Hari libur", sumber: "hari_libur", ...dasar };
  }
  const pakaiHarian = jadwalDiaktifkan(pengaturan);
  const harian = pakaiHarian ? jadwalHariIni(jadwal, "preorder", waktu.hari) : null;
  const jamBuka = harian?.jam_buka ?? teks(pengaturan.preorder_jam_buka, teks(pengaturan.jam_buka, "10:00"));
  const jamTutup = harian?.jam_tutup ?? teks(pengaturan.preorder_jam_tutup, teks(pengaturan.jam_tutup, "21:00"));
  const sumber = harian ? "jadwal_harian" : "pengaturan";
  const rentang = rentangTanggal(pengaturan, jadwal, "preorder", waktu.tanggal, libur);
  if (rentang.length === 0) {
    return { buka: false, label: "Pre-order ditutup", keterangan: "Libur pada hari ini",
      sumber, ...dasar };
  }
  if (!rentang.some((r) => menitDalamRentang(waktu.menit, r.buka, r.tutup))) {
    return { buka: false, label: "Pre-order ditutup", keterangan: `Pre-order dibuka ${jamBuka} - ${jamTutup} WIB`,
      sumber, ...dasar };
  }
  return { buka: true, label: "Pre-order dibuka", keterangan: `Pre-order sampai ${jamTutup} WIB`, sumber, ...dasar };
}
