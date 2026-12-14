import test from "node:test";
import assert from "node:assert/strict";
import {
  batasiDiskon, cekStokCukup, hargaRataRata, hitungHpp, hitungLayanan, hitungMarkup, hitungPorsi,
  hppBaris, hppPerTransaksi, jumlahPerKategori, margin, ringkasKeuangan, totalDenganDiskon,
  type InfoBahan, type ItemResep,
} from "../lib/inti-final.ts";
import { formatRupiah, tanggalHariIni, tanggalParameter, tanggalValid } from "../lib/format.ts";
import {
  daftarJam, hariTermasuk, jamDalamRentang, jamPreorderUntukTanggal, menitDalamRentang,
  statusPreorder, statusToko, wibSekarang,
} from "../lib/jadwal.ts";
import { cocokTOTP, kodeTOTP } from "../lib/totp.ts";
import { susunPesanWhatsApp, tautanWhatsApp } from "../lib/wa.ts";

const bahan: InfoBahan[] = [
  { id: 1, nama: "Mie", satuan: "gram", stok: 2000, harga_rata_rata: 12 },
  { id: 2, nama: "Bumbu Chili Oil", satuan: "gram", stok: 120, harga_rata_rata: 85 },
  { id: 3, nama: "Telur", satuan: "butir", stok: 60, harga_rata_rata: 3000 },
];
const resep: ItemResep[] = [
  { bahanId: 1, jumlahPerPorsi: 100 },
  { bahanId: 2, jumlahPerPorsi: 15 },
  { bahanId: 3, jumlahPerPorsi: 1 },
];

test("porsi memakai bahan penghambat", () => {
  const hasil = hitungPorsi(resep, bahan);
  assert.equal(hasil.porsi, 8);
  assert.equal(hasil.penghambat?.nama, "Bumbu Chili Oil");
});

test("porsi dibulatkan ke bawah", () => {
  const hasil = hitungPorsi([{ bahanId: 2, jumlahPerPorsi: 30 }], [
    { id: 2, nama: "Bumbu", satuan: "gram", stok: 80 },
  ]);
  assert.equal(hasil.porsi, 2);
});

test("resep kosong menghasilkan nol porsi", () => {
  assert.equal(hitungPorsi([], bahan).porsi, 0);
});

test("bahan tidak ditemukan dianggap kosong", () => {
  const hasil = hitungPorsi([{ bahanId: 99, jumlahPerPorsi: 1 }], bahan);
  assert.equal(hasil.porsi, 0);
});

test("cek stok cukup dan kurang", () => {
  assert.equal(cekStokCukup(resep, 8, bahan).cukup, true);
  const kurang = cekStokCukup(resep, 10, bahan);
  assert.equal(kurang.cukup, false);
  assert.equal(kurang.kekurangan[0].nama, "Bumbu Chili Oil");
});

test("hpp dihitung dari resep dan harga rata rata", () => {
  const hpp = hitungHpp(resep, bahan);
  assert.equal(hpp, 100 * 12 + 15 * 85 + 1 * 3000);
});

test("margin per menu", () => {
  const hasil = margin(10000, 5475);
  assert.equal(hasil.laba, 4525);
  assert.ok(Math.abs(hasil.persen - 45.25) < 0.01);
});

test("diskon tidak membuat total negatif", () => {
  assert.equal(totalDenganDiskon(20000, 3000), 17000);
  assert.equal(totalDenganDiskon(20000, 25000), 0);
});

test("hpp baris dikalikan jumlah porsi", () => {
  assert.equal(hppBaris(5000, 5), 25000);
  assert.equal(hppBaris(5000, 1), 5000);
  assert.equal(hppBaris(-1, 5), 0);
});

test("pengeluaran dikelompokkan per kategori", () => {
  const hasil = jumlahPerKategori([
    { kategori: "Gas", jumlah: 100 },
    { kategori: "Listrik", jumlah: 200 },
    { kategori: "Gas", jumlah: 50 },
  ]);
  assert.deepEqual(hasil, [
    { kategori: "Listrik", jumlah: 200 },
    { kategori: "Gas", jumlah: 150 },
  ]);
});

test("harga rata rata memakai bobot stok nyata", () => {
  assert.equal(hargaRataRata(10, 1000, 10, 2000), 1500);
  assert.equal(hargaRataRata(0, 9000, 5, 2000), 2000);
});

test("hpp transaksi menjumlahkan semua item", () => {
  const hasil = hppPerTransaksi([
    { id: 1, hpp: 5000, jumlah: 2 },
    { id: 1, hpp: 3000, jumlah: 1 },
    { id: 2, hpp: 2000, jumlah: 3 },
  ]);
  assert.equal(hasil.get(1), 13000);
  assert.equal(hasil.get(2), 6000);
});

test("diskon dibatasi sampai subtotal", () => {
  assert.equal(batasiDiskon(20000, 25000), 20000);
  assert.equal(batasiDiskon(20000, -500), 0);
  assert.equal(batasiDiskon(20000, 3000), 3000);
});

test("ringkasan keuangan menghitung laba", () => {
  const hasil = ringkasKeuangan([
    { total: 20000, diskon: 0, metode: "tunai", hpp: 8000 },
    { total: 10000, diskon: 0, metode: "qris", hpp: 5000 },
  ], 3000);
  assert.equal(hasil.omzet, 30000);
  assert.equal(hasil.hpp, 13000);
  assert.equal(hasil.labaKotor, 17000);
  assert.equal(hasil.labaBersih, 14000);
  assert.equal(hasil.perMetode.qris, 10000);
});

test("tanggal kalender divalidasi ketat", () => {
  assert.equal(tanggalValid("2026-11-25"), true);
  assert.equal(tanggalValid("2026-02-31"), false);
  assert.equal(tanggalValid("xxxx-xx-xx"), false);
  assert.equal(tanggalValid("2026-13-45"), false);
});

test("parameter tanggal kosong memakai cadangan", () => {
  assert.equal(tanggalParameter("", "2026-11-01"), "2026-11-01");
  assert.equal(tanggalParameter(null, "2026-11-01"), "2026-11-01");
  assert.equal(tanggalParameter("2026-11-25", "2026-11-01"), "2026-11-25");
  assert.equal(tanggalParameter("2026-13-45", "2026-11-01"), "");
});

test("rentang jam mendukung lintas hari dan jam sama", () => {
  assert.equal(jamDalamRentang("10:30", "10:00", "21:00"), true);
  assert.equal(jamDalamRentang("09:59", "10:00", "21:00"), false);
  assert.equal(jamDalamRentang("23:30", "22:00", "06:00"), true);
  assert.equal(jamDalamRentang("05:00", "22:00", "06:00"), true);
  assert.equal(jamDalamRentang("12:00", "10:00", "10:00"), true);
});

test("rentang hari memakai nama lengkap dan gagal tertutup", () => {
  // Kamis, 26 November 2026 pukul 10.00 WIB.
  const kamis = new Date("2026-11-26T03:00:00Z");
  assert.equal(hariTermasuk("Senin - Minggu", kamis), true);
  assert.equal(hariTermasuk("Senin - Rabu", kamis), false);
  assert.equal(hariTermasuk("Senin - Libur", kamis), false);
  assert.equal(hariTermasuk("Kamis", kamis), true);
});

test("status toko dan pre-order berdiri sendiri", () => {
  const kamis = new Date("2026-11-26T03:00:00Z");
  const pengaturan = {
    jam_buka: "10:00", jam_tutup: "21:00", hari_buka: "Senin - Minggu", toko_aktif: "false",
    preorder_aktif: "true", preorder_jam_buka: "10:00", preorder_jam_tutup: "21:00",
  };
  assert.equal(statusToko(pengaturan, kamis).buka, false);
  assert.equal(statusPreorder(pengaturan, kamis).buka, true);
  assert.equal(statusPreorder({ ...pengaturan, preorder_aktif: "false" }, kamis).buka, false);
});

test("jadwal harian menggantikan jam umum dan hari libur ditolak", () => {
  const kamis = new Date("2026-11-26T03:00:00Z");
  const pengaturan = {
    jam_buka: "10:00", jam_tutup: "21:00", hari_buka: "Senin - Minggu",
    toko_aktif: "true", preorder_aktif: "true",
    preorder_jam_buka: "10:00", preorder_jam_tutup: "21:00",
    jadwal_harian_aktif: "true",
  };
  const jadwal = [
    { jenis: "toko", hari: 4, jam_buka: "08:00", jam_tutup: "20:00", aktif: true },
    { jenis: "preorder", hari: 4, jam_buka: "11:00", jam_tutup: "19:00", aktif: true },
  ];
  assert.equal(statusToko(pengaturan, kamis, jadwal).buka, true);
  assert.equal(statusToko(pengaturan, new Date("2026-11-26T23:30:00Z"), jadwal).buka, false);
  assert.equal(statusPreorder(pengaturan, new Date("2026-11-26T03:30:00Z"), jadwal).buka, false);
  assert.equal(statusToko(pengaturan, kamis, [], ["2026-11-26"]).buka, false);
});

test("kode TOTP enam angka dan jendela verifikasi", () => {
  const rahasia = "JBSWY3DPEHPK3PXP";
  const kode = kodeTOTP(rahasia, 1700000000000);
  assert.match(kode, /^\d{6}$/);
  assert.equal(cocokTOTP(rahasia, kode, 1700000000000), true);
  assert.equal(cocokTOTP(rahasia, kode, 1700000030000), true);
  assert.equal(cocokTOTP(rahasia, "0000000", 1700000000000), false);
});

test("wibSekarang memakai offset tetap tanpa jam 24", () => {
  const subuh = wibSekarang(new Date("2026-11-28T20:05:00Z"));
  assert.equal(subuh.jam, "03:05");
  assert.equal(subuh.hari, 0);
  assert.equal(subuh.menit, 185);
  const tengahMalam = wibSekarang(new Date("2026-11-28T17:05:00Z"));
  assert.equal(tengahMalam.jam, "00:05");
  assert.ok(!tengahMalam.jam.startsWith("24"));
});

test("status toko mengikuti jam WIB pada jam subuh dan siang", () => {
  const pengaturan = {
    toko_aktif: "true", jam_buka: "10:00", jam_tutup: "21:00",
    hari_buka: "Senin - Minggu", jadwal_harian_aktif: "false",
  };
  assert.equal(statusToko(pengaturan, new Date("2026-11-28T20:05:00Z")).buka, false);
  assert.equal(statusToko(pengaturan, new Date("2026-11-28T04:00:00Z")).buka, true);
  const siang = statusToko(pengaturan, new Date("2026-11-28T04:00:00Z"));
  assert.equal(siang.label, "Toko buka");
  assert.equal(siang.sumber, "pengaturan");
  assert.ok(siang.dihitung_pada.includes("+07:00"));
});

test("jadwal harian hanya dipakai bila diaktifkan", () => {
  const pengaturan = {
    toko_aktif: "true", jam_buka: "10:00", jam_tutup: "21:00",
    hari_buka: "Senin - Minggu", jadwal_harian_aktif: "false",
  };
  const jadwal = [{ jenis: "toko", hari: 0, jam_buka: "00:00", jam_tutup: "23:59", aktif: true }];
  const subuh = new Date("2026-11-28T20:05:00Z");
  assert.equal(statusToko(pengaturan, subuh, jadwal).buka, false);
  assert.equal(statusToko({ ...pengaturan, jadwal_harian_aktif: "true" }, subuh, jadwal).buka, true);
  assert.equal(statusToko({ ...pengaturan, jadwal_harian_aktif: "true" }, subuh, jadwal).sumber, "jadwal_harian");
});

test("daftar jam berhenti di jam tutup walau jam tidak kelipatan 30", () => {
  const jam = daftarJam("10:10", "21:00");
  assert.ok(jam.length > 0 && jam.length <= 22, String(jam.length));
  assert.equal(jam[0], "10:10");
  assert.ok(jam.every((j) => jamDalamRentang(j, "10:10", "21:00")), jam.at(-1));
  assert.equal(daftarJam("10:00", "21:00").at(-1), "20:30");
  assert.equal(daftarJam("22:00", "06:00").at(-1), "05:30");
  assert.equal(daftarJam("10:00", "10:00").length, 48);
});

test("rentang menit mendukung lintas tengah malam", () => {
  assert.equal(menitDalamRentang(180, "10:00", "21:00"), false);
  assert.equal(menitDalamRentang(720, "10:00", "21:00"), true);
  assert.equal(menitDalamRentang(180, "22:00", "06:00"), true);
  assert.equal(menitDalamRentang(1380, "22:00", "06:00"), true);
  assert.equal(menitDalamRentang(600, "22:00", "06:00"), false);
});

test("jam pre-order mengikuti tanggal dan jadwal harian", () => {
  const pengaturan = {
    preorder_jam_buka: "10:00", preorder_jam_tutup: "21:00",
    jadwal_harian_aktif: "false",
  };
  const tanggal = "2026-11-29";
  const umum = jamPreorderUntukTanggal(pengaturan, [], tanggal);
  assert.equal(umum.buka, "10:00");
  assert.equal(umum.tutup, "21:00");
  assert.equal(umum.tersedia, true);
  assert.deepEqual(umum.rentang, [{ buka: "10:00", tutup: "21:00" }]);
  assert.equal(jamPreorderUntukTanggal(pengaturan, [], tanggal, ["2026-11-29"]).tersedia, false);
  const jadwal = [{ jenis: "preorder", hari: 0, jam_buka: "08:00", jam_tutup: "20:00", aktif: true }];
  const harian = jamPreorderUntukTanggal({ ...pengaturan, jadwal_harian_aktif: "true" }, jadwal, tanggal);
  assert.equal(harian.buka, "08:00");
  assert.equal(harian.tutup, "20:00");
});

test("markup dan layanan dibatasi minimum serta maksimum", () => {
  assert.equal(hitungMarkup(10000, { persen: 5, min: 0, maks: 0 }), 500);
  assert.equal(hitungMarkup(10000, { persen: 5, min: 1000, maks: 0 }), 1000);
  assert.equal(hitungMarkup(1000000, { persen: 5, min: 0, maks: 10000 }), 10000);
  assert.equal(hitungMarkup(10000, { persen: 0, min: 0, maks: 0 }), 0);
  assert.equal(hitungLayanan(20000, { tetap: 1000, persen: 0, min: 0, maks: 0 }), 1000);
  assert.equal(hitungLayanan(20000, { tetap: 1000, persen: 2, min: 0, maks: 0 }), 400);
  assert.equal(hitungLayanan(100000, { tetap: 0, persen: 2, min: 2000, maks: 0 }), 2000);
  assert.equal(hitungLayanan(1000000, { tetap: 0, persen: 2, min: 0, maks: 5000 }), 5000);
});

test("format rupiah dan tanggal", () => {
  assert.equal(formatRupiah(15000), "Rp\u00A015.000");
  assert.match(tanggalHariIni(), /^\d{4}-\d{2}-\d{2}$/);
});

test("pesan whatsapp memakai nomor admin", () => {
  const pesan = susunPesanWhatsApp({
    kode: "JBW-ABC / 1234",
    namaPelanggan: "Siti",
    whatsapp: "081234567890",
    waktuAmbil: "2026-11-25 18:00",
    catatan: "Level 2",
    items: [{ namaMenu: "Es Teh", hargaSatuan: 4000, jumlah: 2 }],
    namaUsaha: "Warung Kak Ikaa",
  });
  assert.match(pesan, /Warung Kak Ikaa/);
  assert.match(pesan, /Total bayar: Rp\u00A08\.000/);
  const tautan = tautanWhatsApp("6282173282591", pesan);
  assert.match(tautan, /^https:\/\/wa\.me\/6282173282591\?text=/);
});
