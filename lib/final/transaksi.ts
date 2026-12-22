// Kasir dan pre-order. Semua perubahan stok berjalan dalam satu transaksi database.

import { randomBytes } from "node:crypto";
import { denganTransaksi, jalankan, query, querySatu } from "../database.ts";
import { GalatBisnis } from "./galat.ts";
import {
  batasiDiskon, hitungHpp, hitungLayanan, hitungMarkup, totalDenganDiskon,
  type OpsiLayanan, type OpsiMarkup,
} from "../inti-final.ts";
import type { PenggunaSesi } from "../auth.ts";
import { ambilBahanTransaksi, ambilMenu } from "./menu.ts";
import { catatAudit } from "../audit.ts";
import { escapeLike, jamMenitWIB, tanggalHariIni } from "../format.ts";
import {
  catatRiwayatStatus, catatNotifikasi, tandaiNotifikasi, tambahPoin, validasiPromo,
  ambilPoin, ambilRiwayatStatus, estimasiSiapMenit, catatPemakaianPromo, potongPoin,
  kembalikanPoinDanPromo,
} from "./tambahan.ts";
import { kirimWhatsApp, pesanStatus } from "../notifikasi.ts";

export type Barang = {
  menu_id: number;
  varian_id: number | null;
  nama_menu: string;
  nama_varian: string;
  harga_satuan: number;
  jumlah: number;
  subtotal: number;
  hpp: number;
};

export type KasirInput = {
  items: { menu_id: number; varian_id: number | null; jumlah: number }[];
  diskon: number;
  metode: "tunai" | "qris" | "transfer";
  catatan: string;
};

type ResepDipakai = {
  menuId: number; varianId: number | null; jumlah: number;
  kategori: string; item: { bahanId: number; jumlahPerPorsi: number }[];
};

/** Validasi stok dan susun barang. Semua menu, varian, dan resep dimuat sekali, lalu diindeks. */
async function siapkanBarang(
  items: KasirInput["items"], untukPreorder = false, izinkanVarianNonaktif = false,
): Promise<{ barang: Barang[]; resepDipakai: ResepDipakai[] }> {
  // Di dalam transaksi semua kueri memakai satu koneksi, jadi dijalankan berurutan.
  const bahan = await ambilBahanTransaksi();
  const daftarMenu = await ambilMenu();
  const petaMenu = new Map(daftarMenu.map((m) => [m.id, m]));
  const barang: Barang[] = [];
  const resepDipakai: ResepDipakai[] = [];

  for (const item of items) {
    const menu = petaMenu.get(item.menu_id);
    if (!menu || (!menu.aktif && !untukPreorder)) throw new GalatBisnis(`Menu dengan id ${item.menu_id} tidak tersedia`);

    let varianNama = "";
    let harga = menu.harga;
    const resep: { bahanId: number; jumlahPerPorsi: number }[] = menu.resep.map((r) => ({
      bahanId: r.bahan_id, jumlahPerPorsi: r.jumlah_per_porsi,
    }));

    if (item.varian_id) {
      const varian = menu.varian.find((v) => v.id === item.varian_id && (v.aktif || izinkanVarianNonaktif));
      if (!varian) throw new GalatBisnis("Varian tidak tersedia");
      varianNama = varian.nama;
      harga += varian.harga_tambahan;
      for (const tambahan of varian.resep) {
        const sudahAda = resep.find((r) => r.bahanId === tambahan.bahan_id);
        if (sudahAda) sudahAda.jumlahPerPorsi += tambahan.jumlah_per_porsi;
        else resep.push({ bahanId: tambahan.bahan_id, jumlahPerPorsi: tambahan.jumlah_per_porsi });
      }
    }

    if (resep.length === 0) throw new GalatBisnis(`Menu ${menu.nama} belum punya resep`);

    barang.push({
      menu_id: menu.id,
      varian_id: item.varian_id,
      nama_menu: menu.nama,
      nama_varian: varianNama,
      harga_satuan: harga,
      jumlah: item.jumlah,
      subtotal: harga * item.jumlah,
      hpp: Math.round(hitungHpp(resep, bahan)),
    });
    resepDipakai.push({
      menuId: menu.id, varianId: item.varian_id, jumlah: item.jumlah,
      kategori: menu.kategori, item: resep,
    });
  }

  // Stok diperiksa setelah seluruh baris dijumlahkan, bukan per baris keranjang.
  const totalKebutuhan = new Map<number, number>();
  for (const entri of resepDipakai) {
    for (const r of entri.item) {
      totalKebutuhan.set(r.bahanId, (totalKebutuhan.get(r.bahanId) ?? 0) + r.jumlahPerPorsi * entri.jumlah);
    }
  }
  const petaBahan = new Map(bahan.map((b) => [b.id, b]));
  for (const [id, butuh] of totalKebutuhan) {
    const info = petaBahan.get(id);
    if (!info || butuh > Number(info.stok) + 1e-9) {
      throw new GalatBisnis(
        `Stok ${info?.nama ?? "bahan"} tidak cukup. Butuh ${Math.round(butuh * 100) / 100} ${info?.satuan ?? ""}, tersedia ${info?.stok ?? 0}.`,
      );
    }
  }
  return { barang, resepDipakai };
}

async function potongStok(
  resepDipakai: ResepDipakai[], referensi: string, pengguna: PenggunaSesi | null,
): Promise<number[]> {
  // Semua kebutuhan digabung per bahan, lalu dikunci sekali dalam urutan id naik.
  // Ini mencegah deadlock walau resep beberapa baris saling bersilang.
  const totalPerBahan = new Map<number, number>();
  for (const entri of resepDipakai) {
    for (const r of entri.item) {
      totalPerBahan.set(r.bahanId, (totalPerBahan.get(r.bahanId) ?? 0) + r.jumlahPerPorsi * entri.jumlah);
    }
  }
  const urut = [...totalPerBahan.entries()].sort((a, b) => a[0] - b[0]);
  const hargaTerkunci = new Map<number, number>();
  for (const [bahanId, kebutuhan] of urut) {
    const bahan = await querySatu<{ stok: number; nama: string; harga_rata_rata: number }>(
      "SELECT stok, nama, harga_rata_rata FROM bahan WHERE id = $1 FOR UPDATE", [bahanId],
    );
    if (!bahan) throw new GalatBisnis("Bahan tidak ditemukan");
    hargaTerkunci.set(bahanId, Number(bahan.harga_rata_rata));
    const hasil = await jalankan(
      "UPDATE bahan SET stok = stok - $1 WHERE id = $2 AND stok >= $1",
      [kebutuhan, bahanId],
    );
    if (hasil === 0) throw new GalatBisnis(`Stok ${bahan.nama} berubah saat transaksi diproses. Coba lagi.`);
    const batch = await query<{ id: number; sisa: number }>(
      `SELECT id, sisa FROM batch_bahan
       WHERE bahan_id = $1 AND sisa > 0
       ORDER BY CASE WHEN tanggal_kedaluwarsa IS NULL THEN 1 ELSE 0 END,
                tanggal_kedaluwarsa ASC, tanggal_masuk ASC, id ASC`,
      [bahanId],
    );
    let sisaKebutuhan = kebutuhan;
    let stokBerjalan = Number(bahan.stok);
    for (const b of batch) {
      if (sisaKebutuhan <= 0) break;
      const potongan = Math.min(Number(b.sisa), sisaKebutuhan);
      await jalankan("UPDATE batch_bahan SET sisa = sisa - $1 WHERE id = $2", [potongan, b.id]);
      await jalankan(
        `INSERT INTO pergerakan_stok (bahan_id, jenis, jumlah, stok_sebelum, stok_sesudah, referensi, catatan, pengguna_id, batch_id)
         VALUES ($1,'keluar',$2,$3,$4,$5,'Penjualan',$6,$7)`,
        [bahanId, potongan, stokBerjalan, stokBerjalan - potongan, referensi,
          pengguna?.id ?? null, b.id],
      );
      stokBerjalan -= potongan;
      sisaKebutuhan -= potongan;
    }
    if (sisaKebutuhan > 0) {
      await jalankan(
        `INSERT INTO pergerakan_stok (bahan_id, jenis, jumlah, stok_sebelum, stok_sesudah, referensi, catatan, pengguna_id)
         VALUES ($1,'keluar',$2,$3,$4,$5,'Penjualan',$6)`,
        [bahanId, sisaKebutuhan, stokBerjalan, stokBerjalan - sisaKebutuhan, referensi, pengguna?.id ?? null],
      );
    }
  }
  const infoBahan = [...hargaTerkunci].map(([id, harga]) => ({
    id, nama: "", satuan: "", stok: 0, harga_rata_rata: harga,
  }));
  return resepDipakai.map((entri) => Math.round(hitungHpp(entri.item, infoBahan)));
}

async function nomorPenjualan(): Promise<string> {
  // Kunci advisory menjaga nomor tetap unik bila dua transaksi masuk bersamaan.
  await query("SELECT pg_advisory_xact_lock(735211)");
  const sekarang = new Date();
  const hari = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(sekarang).replace(/-/g, "");
  const hasil = await querySatu<{ jumlah: number }>(
    "SELECT COUNT(*) AS jumlah FROM penjualan WHERE nomor LIKE $1", [`JW-${hari}-%`],
  );
  return `JW-${hari}-${String((hasil?.jumlah ?? 0) + 1).padStart(4, "0")}`;
}

export async function catatPenjualan(input: KasirInput, pengguna: PenggunaSesi | null): Promise<{
  id: number; nomor: string; total: number; dibuat_pada: string; items: Barang[];
}> {
  return denganTransaksi(async () => {
    const { barang, resepDipakai } = await siapkanBarang(input.items);
    const subtotal = barang.reduce((n, b) => n + b.subtotal, 0);
    const diskon = batasiDiskon(subtotal, input.diskon);
    const total = totalDenganDiskon(subtotal, diskon);
    const nomor = await nomorPenjualan();
    // Kunci bahan dulu agar HPP memakai harga yang sama dengan saat stok dipotong.
    const hppTerkunci = await potongStok(resepDipakai, nomor, pengguna);
    barang.forEach((b, i) => { b.hpp = hppTerkunci[i] ?? b.hpp; });

    const baris = await querySatu<{ id: number; dibuat_pada: string }>(
      `INSERT INTO penjualan (nomor, total, diskon, metode, catatan, sumber, kasir_id)
       VALUES ($1,$2,$3,$4,$5,'kasir',$6) RETURNING id, dibuat_pada`,
      [nomor, total, diskon, input.metode, input.catatan, pengguna?.id ?? null],
    );

    for (const item of barang) {
      await jalankan(
        `INSERT INTO item_penjualan (penjualan_id, menu_id, varian_id, nama_menu, nama_varian, harga_satuan, jumlah, subtotal, hpp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [baris!.id, item.menu_id, item.varian_id, item.nama_menu, item.nama_varian,
          item.harga_satuan, item.jumlah, item.subtotal, item.hpp],
      );
    }
    await catatAudit(pengguna, "tambah", "penjualan", `${nomor}, total ${total}`);
    return { id: baris!.id, nomor, total, dibuat_pada: baris!.dibuat_pada, items: barang };
  });
}

export type PreorderInput = {
  items: { menu_id: number; varian_id: number | null; jumlah: number }[];
  nama_pelanggan: string;
  whatsapp: string;
  waktu_ambil: string;
  slot_id: number | null;
  catatan: string;
  kode_promo?: string;
  poin_dipakai?: number;
  tipe_pesanan?: "ambil" | "dine_in" | "kirim";
  meja?: string;
  alamat_kirim?: string;
  kode_undangan?: string;
  minimum?: number;
  ongkir?: number;
  metode_bayar?: "tunai" | "qris" | "transfer";
  bukti_bayar?: string;
  bundling?: { aktif: boolean; min: number; diskon: number };
  zona_kirim?: string;
  tingkat?: string;
  ppn?: { aktif: boolean; persen: number };
  lokasi_id?: number | null;
  lokasi_nama?: string;
  markup?: OpsiMarkup;
  layanan?: OpsiLayanan;
};

function kodePendek(panjang: number): string {
  return randomBytes(panjang).toString("hex").toUpperCase().slice(0, panjang * 2);
}

/** Satu-satunya tempat menghitung angka checkout. Dipakai simulasi dan penyimpanan. */
export type RingkasanInput = Pick<PreorderInput,
  "items" | "whatsapp" | "kode_promo" | "poin_dipakai" | "tipe_pesanan"
  | "minimum" | "ongkir" | "bundling" | "tingkat" | "ppn" | "markup" | "layanan"
>;

export async function hitungRingkasan(input: RingkasanInput) {
  const idsMenu = [...new Set(input.items.map((i) => i.menu_id))];
  await query("SELECT id FROM menu WHERE id = ANY($1::int[]) FOR SHARE", [idsMenu]);
  const { barang, resepDipakai } = await siapkanBarang(input.items);
  const adaMenuUtama = resepDipakai.some(
    (e) => e.kategori !== "Minuman" && e.kategori !== "Extra Topping",
  );
  const subtotal = barang.reduce((n, b) => n + b.subtotal, 0);
  const promo = input.kode_promo ? await validasiPromo(input.kode_promo, subtotal) : null;
  const poin = Math.max(0, Math.floor(Number(input.poin_dipakai ?? 0)));
  let diskonPoin = 0;
  if (poin > 0) {
    if (poin % 100 !== 0) throw new GalatBisnis("Penukaran poin kelipatan 100");
    const saldo = await ambilPoin(input.whatsapp);
    if (saldo.poin < poin) throw new GalatBisnis("Poin tidak cukup");
    diskonPoin = Math.floor(poin / 100) * 5000;
  }
  const minimum = Math.max(0, Math.floor(Number(input.minimum ?? 0)));
  if (subtotal < minimum) throw new GalatBisnis(`Minimum preorder ${minimum}`);
  const ongkir = input.tipe_pesanan === "kirim"
    ? Math.max(0, Math.floor(Number(input.ongkir ?? 0))) : 0;
  const jumlahPorsi = input.items.reduce((n, i) => n + i.jumlah, 0);
  const diskonBundling = input.bundling?.aktif && jumlahPorsi >= input.bundling.min
    ? Math.floor(subtotal * Math.min(100, input.bundling.diskon) / 100) : 0;
  const persenTingkat = input.tingkat === "Platinum" ? 5 : input.tingkat === "Gold" ? 3
    : input.tingkat === "Silver" ? 2 : 0;
  const diskonTingkat = Math.floor(subtotal * persenTingkat / 100);
  const gabunganDiskon = (promo?.diskon ?? 0) + diskonPoin + diskonBundling + diskonTingkat;
  // Jangan sampai poin terpotong penuh padahal diskonnya sudah mentok di subtotal.
  if (gabunganDiskon > subtotal) {
    throw new GalatBisnis("Total diskon melebihi belanja. Kurangi poin atau hapus promo.");
  }
  const diskon = gabunganDiskon;
  // Markup menambah harga pre-order, layanan dihitung dari nilai setelah diskon.
  const markup = hitungMarkup(subtotal, input.markup ?? { persen: 0, min: 0, maks: 0 });
  const dasarLayanan = Math.max(0, subtotal + markup - diskon);
  const layanan = hitungLayanan(dasarLayanan,
    input.layanan ?? { tetap: 0, persen: 0, min: 0, maks: 0 });
  const pajak = input.ppn?.aktif
    ? Math.floor((subtotal + markup - diskon + layanan + ongkir) * Math.min(100, input.ppn.persen) / 100) : 0;
  const total = subtotal + markup - diskon + layanan + ongkir + pajak;
  return {
    barang, subtotal, promo, poin, diskonPromo: promo?.diskon ?? 0,
    diskonPoin, diskonBundling, diskonTingkat, diskon, markup, layanan, ongkir, pajak, total, adaMenuUtama,
    ringkasan: {
      subtotal, diskonPromo: promo?.diskon ?? 0, diskonPoin, diskonBundling,
      diskonTingkat, diskon, markup, layanan, ongkir, pajak, total,
    },
  };
}

export async function simpanPreorder(input: PreorderInput): Promise<{
  kode: string; kode_lacak: string; total: number; diskon: number; ongkir: number; pajak: number;
  items: Barang[]; kode_promo: string | null; poin_dipakai: number; zona_kirim: string;
  lokasi_id: number | null; lokasi_nama: string;
  ringkasan: Awaited<ReturnType<typeof hitungRingkasan>>["ringkasan"];
}> {
  return denganTransaksi(async () => {
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(input.waktu_ambil)
      || input.waktu_ambil.slice(0, 10) < tanggalHariIni()) {
      throw new GalatBisnis("Waktu ambil tidak valid atau sudah lewat");
    }
    if (input.waktu_ambil.slice(0, 10) === tanggalHariIni()) {
      const sekarang = jamMenitWIB();
      const diminta = Number(input.waktu_ambil.slice(11, 13)) * 60 + Number(input.waktu_ambil.slice(14, 16));
      if (diminta <= sekarang.jam * 60 + sekarang.menit) {
        throw new GalatBisnis("Waktu ambil sudah lewat");
      }
    }
    const hitungan = await hitungRingkasan(input);
    const { barang, promo, poin, diskon, markup, layanan, ongkir, pajak, total } = hitungan;
    if (!hitungan.adaMenuUtama) {
      throw new GalatBisnis("Tambahkan minimal satu menu utama untuk pre-order");
    }
    const kode = `JBW-${kodePendek(3)}`;
    const kodeLacak = kodePendek(4);

    if (input.slot_id) {
      const slot = await querySatu<{ kuota: number; terisi: number; tanggal: string; jam: string }>(
        "SELECT kuota, terisi, tanggal, jam FROM slot_waktu WHERE id = $1 FOR UPDATE", [input.slot_id],
      );
      if (!slot) throw new GalatBisnis("Slot waktu tidak ditemukan");
      if (slot.tanggal !== input.waktu_ambil.slice(0, 10) || slot.jam !== input.waktu_ambil.slice(11, 16)) {
        throw new GalatBisnis("Waktu ambil tidak cocok dengan slot yang dipilih");
      }
      if (slot.terisi >= slot.kuota) throw new GalatBisnis("Slot waktu sudah penuh");
      await jalankan("UPDATE slot_waktu SET terisi = terisi + 1 WHERE id = $1", [input.slot_id]);
    }

    const baris = await querySatu<{ id: number }>(
      `INSERT INTO preorder (kode, kode_lacak, nama_pelanggan, whatsapp, waktu_ambil, slot_id, catatan, diskon,
        tipe_pesanan, meja, alamat_kirim, kode_undangan, metode_bayar, bukti_bayar, ongkir, zona_kirim, pajak,
        lokasi_id, poin_dipakai, kode_promo, markup, biaya_layanan)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING id`,
      [kode, kodeLacak, input.nama_pelanggan, input.whatsapp, input.waktu_ambil,
        input.slot_id, input.catatan, diskon, input.tipe_pesanan ?? "ambil",
        input.meja ?? "", input.alamat_kirim ?? "", input.kode_undangan ?? "",
        input.metode_bayar ?? "tunai", input.bukti_bayar ?? "", ongkir, input.zona_kirim ?? "",
        pajak, input.lokasi_id ?? null, poin, promo?.kode ?? "", markup, layanan],
    );
    await catatRiwayatStatus(baris!.id, "baru");
    for (const item of barang) {
      await jalankan(
        `INSERT INTO item_preorder (preorder_id, menu_id, varian_id, nama_menu, nama_varian, harga_satuan, jumlah, subtotal, hpp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [baris!.id, item.menu_id, item.varian_id, item.nama_menu, item.nama_varian,
          item.harga_satuan, item.jumlah, item.subtotal, item.hpp],
      );
    }
    // Pemakaian promo dan poin terjadi dalam transaksi yang sama dengan pesanan,
    // sehingga kuota dan saldo tidak bisa terpakai dua kali saat permintaan paralel.
    if (promo) await catatPemakaianPromo(promo.kode, kodeLacak, promo.diskon);
    if (poin > 0) await potongPoin(input.whatsapp, poin);
    return {
      kode, kode_lacak: kodeLacak, total, diskon, ongkir, pajak, items: barang,
      kode_promo: promo?.kode ?? null, poin_dipakai: poin,
      zona_kirim: input.zona_kirim ?? "",
      lokasi_id: input.lokasi_id ?? null,
      lokasi_nama: input.lokasi_nama ?? "",
      ringkasan: hitungan.ringkasan,
    };
  });
}

export type FilterPreorder = { cari?: string; dari?: string; sampai?: string; status?: string; batas?: number };

export async function ambilPreorder(filter: FilterPreorder = {}) {
  const syarat: string[] = [];
  const nilai: unknown[] = [];
  if (filter.status && filter.status !== "semua") {
    nilai.push(filter.status);
    syarat.push(`status = $${nilai.length}`);
  }
  if (filter.cari) {
    nilai.push(`%${escapeLike(filter.cari)}%`);
    syarat.push(`(kode ILIKE $${nilai.length} ESCAPE '\\' OR nama_pelanggan ILIKE $${nilai.length} ESCAPE '\\')`);
  }
  if (filter.dari) {
    nilai.push(filter.dari);
    syarat.push(`dibuat_pada::date >= $${nilai.length}::date`);
  }
  if (filter.sampai) {
    nilai.push(filter.sampai);
    syarat.push(`dibuat_pada::date <= $${nilai.length}::date`);
  }
  const where = syarat.length > 0 ? `WHERE ${syarat.join(" AND ")}` : "";
  const daftar = await query<{
    id: number; kode: string; kode_lacak: string; nama_pelanggan: string; whatsapp: string;
    waktu_ambil: string; catatan: string; status: string; penjualan_id: number | null;
    dibuat_pada: string; diskon: number; ongkir: number; pajak: number;
    markup: number; biaya_layanan: number;
    tipe_pesanan: string; meja: string; alamat_kirim: string; zona_kirim: string;
    metode_bayar: string; ada_bukti: boolean;
  }>(`SELECT id, kode, kode_lacak, nama_pelanggan, whatsapp, waktu_ambil, catatan, status,
        penjualan_id, dibuat_pada, diskon, ongkir, pajak, markup, biaya_layanan,
        tipe_pesanan, meja, alamat_kirim, zona_kirim, metode_bayar,
        (bukti_gambar <> '' OR bukti_bayar LIKE 'data:image/%') AS ada_bukti
      FROM preorder ${where} ORDER BY id DESC LIMIT $${nilai.length + 1}`,
      [...nilai, Math.min(Math.max(1, filter.batas ?? 500), 501)]);
  const ids = daftar.map((p) => p.id);
  const semuaItem = ids.length === 0 ? [] : await query<Barang & { preorder_id: number }>(
    `SELECT preorder_id, menu_id, varian_id, nama_menu, nama_varian, harga_satuan, jumlah, subtotal, hpp
     FROM item_preorder WHERE preorder_id = ANY($1::int[]) ORDER BY id`, [ids],
  );
  const peta = new Map<number, Omit<Barang, "hpp">[]>();
  for (const item of semuaItem) {
    const daftarItem = peta.get(item.preorder_id) ?? [];
    daftarItem.push({
      menu_id: item.menu_id, varian_id: item.varian_id, nama_menu: item.nama_menu,
      nama_varian: item.nama_varian, harga_satuan: item.harga_satuan,
      jumlah: item.jumlah, subtotal: item.subtotal,
    });
    peta.set(item.preorder_id, daftarItem);
  }
  return daftar.map((p) => {
    const items = peta.get(p.id) ?? [];
    const subtotal = items.reduce((n, i) => n + i.subtotal, 0);
    return {
      ...p, items, subtotal,
      total: subtotal + Number(p.markup) - Number(p.diskon) + Number(p.biaya_layanan)
        + Number(p.ongkir) + Number(p.pajak),
    };
  });
}

export async function lacakPreorder(kode: string) {
  const hasil = await querySatu<{
    id: number; kode: string; kode_lacak: string; nama_pelanggan: string; whatsapp: string;
    waktu_ambil: string; status: string; dibuat_pada: string;
    diskon: number; ongkir: number; pajak: number; markup: number; biaya_layanan: number;
  }>(
    `SELECT id, kode, kode_lacak, nama_pelanggan, whatsapp, waktu_ambil, status, dibuat_pada,
            diskon, ongkir, pajak, markup, biaya_layanan
     FROM preorder WHERE kode_lacak = $1`,
    [kode.trim().toUpperCase()],
  );
  if (!hasil) return null;
  const kunci = kode.trim().toUpperCase();
  const [items, antrean, riwayat, estimasi] = await Promise.all([
    query<{ menu_id: number; varian_id: number | null; nama_menu: string; nama_varian: string; jumlah: number; subtotal: number }>(
      "SELECT menu_id, varian_id, nama_menu, nama_varian, jumlah, subtotal FROM item_preorder WHERE preorder_id = $1",
      [hasil.id],
    ),
    querySatu<{ jumlah: number }>(
      `SELECT COUNT(*)::int AS jumlah
       FROM preorder p, preorder ini
       WHERE ini.id = $1 AND p.status IN ('baru', 'diproses', 'siap')
         AND p.id < ini.id AND LEFT(p.waktu_ambil, 10) = LEFT(ini.waktu_ambil, 10)`,
      [hasil.id],
    ),
    ambilRiwayatStatus(kunci),
    estimasiSiapMenit(),
  ]);
  const subtotal = items.reduce((n, i) => n + i.subtotal, 0);
  const total = subtotal + Number(hasil.markup) - Number(hasil.diskon)
    + Number(hasil.biaya_layanan) + Number(hasil.ongkir) + Number(hasil.pajak);
  // Nama dan nomor lengkap tidak dikirim. Kode lacak saja bukan bukti kepemilikan.
  const { nama_pelanggan, whatsapp, ...sisa } = hasil;
  const angka = String(whatsapp ?? "").replace(/\D/g, "");
  return {
    ...sisa,
    nama_tersamar: nama_pelanggan
      ? `${nama_pelanggan.trim().split(/\s+/)[0].slice(0, 1).toUpperCase()}***`
      : "-",
    whatsapp_tersamar: angka.length >= 6 ? `${angka.slice(0, 4)}****${angka.slice(-3)}` : "-",
    items, subtotal, total,
    antrean: Number(antrean?.jumlah ?? 0), riwayat, estimasi_menit: estimasi,
  };
}

export async function selesaikanPreorder(
  id: number, pengguna: PenggunaSesi | null, metode: "tunai" | "qris" | "transfer" = "tunai",
): Promise<void> {
  await denganTransaksi(async () => {
    const preorder = await querySatu<{
      id: number; status: string; catatan: string; penjualan_id: number | null;
      kode: string; kode_lacak: string; whatsapp: string; waktu_ambil: string; kode_undangan: string;
      diskon: number; ongkir: number; pajak: number; markup: number; biaya_layanan: number;
    }>(
      `SELECT id, status, catatan, penjualan_id, kode, kode_lacak, whatsapp, waktu_ambil,
              kode_undangan, diskon, ongkir, pajak, markup, biaya_layanan
       FROM preorder WHERE id = $1 FOR UPDATE`, [id],
    );
    if (!preorder) throw new GalatBisnis("Preorder tidak ditemukan");
    if (preorder.status === "selesai") throw new GalatBisnis("Preorder sudah selesai");
    if (preorder.status === "batal") throw new GalatBisnis("Preorder sudah dibatalkan");
    if (preorder.penjualan_id) throw new GalatBisnis("Preorder sudah dicatat");

    const snapshot = await query<Barang>(
      `SELECT menu_id, varian_id, nama_menu, nama_varian, harga_satuan, jumlah, subtotal, hpp
       FROM item_preorder WHERE preorder_id = $1 ORDER BY id`, [id],
    );
    if (snapshot.length === 0) throw new GalatBisnis("Preorder tidak punya item");

    // Varian lama bisa hilang bila menu diedit. Pakai resep dasar agar pesanan lama tetap selesai.
    const varianIds = new Set<number>();
    for (const s of snapshot) {
      if (s.varian_id) {
        const v = await querySatu<{ id: number }>(
          "SELECT id FROM varian WHERE id = $1 AND menu_id = $2", [s.varian_id, s.menu_id],
        );
        if (v) varianIds.add(s.varian_id);
      }
    }
    const mangsa: KasirInput["items"] = snapshot.map((s) => ({
      menu_id: s.menu_id, varian_id: s.varian_id && varianIds.has(s.varian_id) ? s.varian_id : null, jumlah: s.jumlah,
    }));
    const { resepDipakai } = await siapkanBarang(mangsa, true, true);
    const subtotal = snapshot.reduce((n, b) => n + b.subtotal, 0);
    const diskon = Math.min(subtotal, Number(preorder.diskon ?? 0));
    const markup = Number(preorder.markup ?? 0);
    const layanan = Number(preorder.biaya_layanan ?? 0);
    const ongkir = Number(preorder.ongkir ?? 0);
    const pajak = Number(preorder.pajak ?? 0);
    const total = subtotal + markup - diskon + layanan + ongkir + pajak;
    const nomor = await nomorPenjualan();
    const hppTerkunci = await potongStok(resepDipakai, nomor, pengguna);
    snapshot.forEach((b, i) => { b.hpp = hppTerkunci[i] ?? b.hpp; });

    const baris = await querySatu<{ id: number }>(
      `INSERT INTO penjualan (nomor, total, diskon, metode, catatan, sumber, kasir_id, preorder_id)
       VALUES ($1,$2,$3,$4,$5,'preorder',$6,$7) RETURNING id`,
      [nomor, total, diskon, metode, preorder.catatan, pengguna?.id ?? null, id],
    );
    for (const item of snapshot) {
      await jalankan(
        `INSERT INTO item_penjualan (penjualan_id, menu_id, varian_id, nama_menu, nama_varian, harga_satuan, jumlah, subtotal, hpp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [baris!.id, item.menu_id, item.varian_id, item.nama_menu, item.nama_varian,
          item.harga_satuan, item.jumlah, item.subtotal, item.hpp],
      );
    }
    await jalankan(
      "UPDATE preorder SET status='selesai', penjualan_id=$1 WHERE id=$2", [baris!.id, id],
    );
    await catatRiwayatStatus(id, "selesai", pengguna?.id);
    // Poin dari nilai makanan, bukan dari ongkir atau pajak.
    await tambahPoin(preorder!.whatsapp, subtotal - diskon, preorder!.kode_undangan || undefined);
    await catatNotifikasi(id, preorder!.whatsapp,
      pesanStatus(preorder!.kode, preorder!.kode_lacak, "selesai", preorder!.waktu_ambil));
    await catatAudit(pengguna, "ubah", "preorder", `${id} selesai, penjualan ${nomor}`);
  });
}

export async function ubahStatusPreorder(
  id: number, status: "diproses" | "siap" | "batal", pengguna: PenggunaSesi | null,
): Promise<void> {
  const hasilKirim = await denganTransaksi(async () => {
    const ada = await querySatu<{
      status: string; slot_id: number | null; kode: string; kode_lacak: string;
      whatsapp: string; waktu_ambil: string; poin_dipakai: number; kode_promo: string;
    }>(
      `SELECT status, slot_id, kode, kode_lacak, whatsapp, waktu_ambil, poin_dipakai, kode_promo
       FROM preorder WHERE id = $1 FOR UPDATE`, [id],
    );
    if (!ada) throw new GalatBisnis("Preorder tidak ditemukan");
    if (ada.status === "selesai") throw new GalatBisnis("Preorder selesai tidak bisa diubah");
    if (ada.status === "batal" && status !== "batal") {
      throw new GalatBisnis("Preorder batal tidak bisa diaktifkan kembali");
    }
    // Status yang sama tidak perlu diulang: tidak ada notifikasi atau riwayat ganda.
    if (ada.status === status) {
      return { pesan: "", whatsapp: "", notifikasiId: 0 };
    }
    if (status === "batal" && ada.status !== "batal") {
      if (ada.slot_id) {
        await jalankan(
          "UPDATE slot_waktu SET terisi = GREATEST(0, terisi - 1) WHERE id = $1", [ada.slot_id],
        );
      }
      // Poin dan kuota promo dikembalikan sekali, saat pesanan pertama kali dibatalkan.
      await kembalikanPoinDanPromo(
        ada.whatsapp, ada.kode_lacak, Number(ada.poin_dipakai ?? 0), ada.kode_promo ?? "",
      );
    }
    await jalankan("UPDATE preorder SET status = $1 WHERE id = $2", [status, id]);
    await catatRiwayatStatus(id, status, pengguna?.id);
    await catatAudit(pengguna, "ubah", "preorder", `${id} menjadi ${status}`);

    const pesan = pesanStatus(ada.kode, ada.kode_lacak, status, ada.waktu_ambil);
    const notifikasiId = await catatNotifikasi(id, ada.whatsapp, pesan);
    return { pesan, whatsapp: ada.whatsapp, notifikasiId };
  });
  if (!hasilKirim.pesan) return;
  const kirim = await kirimWhatsApp(hasilKirim.whatsapp, hasilKirim.pesan);
  if (hasilKirim.notifikasiId) {
    await tandaiNotifikasi(hasilKirim.notifikasiId, kirim.terkirim ? "terkirim" : "gagal");
  }
}
