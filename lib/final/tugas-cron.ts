// Tugas otomatis yang dijalankan Cron harian. Semua memakai WIB.

import { query, jalankan } from "../database.ts";
import { catatNotifikasi, tandaiNotifikasi } from "./tambahan.ts";
import { kirimWhatsApp, pesanPengingat } from "../notifikasi.ts";
import { ubahStatusPreorder } from "./transaksi.ts";
import { TABEL_EKSPOR } from "../tabel-cadangan.ts";

function tanggalWIBSql(): string {
  return "(now() AT TIME ZONE 'Asia/Jakarta')::date";
}

/** Pengingat ambil untuk pesanan besok, sekali per pesanan per hari. */
export async function kirimPengingat(): Promise<{ diproses: number; terkirim: number }> {
  const daftar = await query<{ id: number; kode: string; whatsapp: string; waktu_ambil: string }>(
    `SELECT p.id, p.kode, p.whatsapp, p.waktu_ambil FROM preorder p
     WHERE p.status IN ('baru', 'diproses', 'siap')
       AND CAST(LEFT(p.waktu_ambil, 10) AS DATE) = ${tanggalWIBSql()} + 1
       AND NOT EXISTS (
         SELECT 1 FROM notifikasi n
         WHERE n.preorder_id = p.id AND n.pesan LIKE 'Pengingat:%'
           AND n.dicatat_pada::date = ${tanggalWIBSql()}
       )
     LIMIT 200`,
  );
  let terkirim = 0;
  for (const p of daftar) {
    const pesan = pesanPengingat(p.kode, p.waktu_ambil);
    const id = await catatNotifikasi(p.id, p.whatsapp, pesan);
    const hasil = await kirimWhatsApp(p.whatsapp, pesan);
    if (hasil.terkirim) terkirim += 1;
    if (id) await tandaiNotifikasi(id, hasil.terkirim ? "terkirim" : "gagal");
  }
  return { diproses: daftar.length, terkirim };
}

/** Notifikasi batch bahan yang kedaluwarsa dalam tiga hari. */
export async function peringatanKedaluwarsa(): Promise<{ dibuat: number }> {
  const batch = await query<{ nama: string; nomor_batch: string; tanggal_kedaluwarsa: string; sisa: number }>(
    `SELECT b.nama, k.nomor_batch, k.tanggal_kedaluwarsa, k.sisa
     FROM batch_bahan k JOIN bahan b ON b.id = k.bahan_id
     WHERE k.sisa > 0 AND k.tanggal_kedaluwarsa IS NOT NULL
       AND k.tanggal_kedaluwarsa BETWEEN ${tanggalWIBSql()} AND ${tanggalWIBSql()} + 3
     ORDER BY k.tanggal_kedaluwarsa LIMIT 50`,
  );
  if (batch.length === 0) return { dibuat: 0 };
  const baris = await query<{ nilai: string }>(
    "SELECT nilai FROM pengaturan WHERE kunci = 'whatsapp_admin'",
  );
  const tujuan = (process.env.WHATSAPP_ADMIN ?? "").trim() || (baris[0]?.nilai ?? "").trim();
  let dibuat = 0;
  for (const b of batch) {
    const pesan = `Peringatan: batch ${b.nomor_batch} dari ${b.nama} kedaluwarsa ${String(b.tanggal_kedaluwarsa).slice(0, 10)}. Sisa ${b.sisa}.`;
    // Satu peringatan per batch per hari.
    const sudah = await query(
      `SELECT 1 FROM notifikasi WHERE pesan = $1
       AND dicatat_pada::date = (now() AT TIME ZONE 'Asia/Jakarta')::date`, [pesan],
    );
    if (sudah.length > 0) continue;
    await catatNotifikasi(null, tujuan, pesan);
    dibuat += 1;
  }
  return { dibuat };
}

/** Batalkan preorder aktif yang sudah lewat waktu ambil. */
export async function batalkanLewatWaktu(menit: number): Promise<{ dibatalkan: number }> {
  const lewat = await query<{ id: number }>(
    `SELECT id FROM preorder
     WHERE status IN ('baru', 'diproses', 'siap')
       AND (waktu_ambil || ':00')::timestamp
           < (now() AT TIME ZONE 'Asia/Jakarta') - ($1 || ' minutes')::interval`,
    [menit],
  );
  let dibatalkan = 0;
  for (const baris of lewat) {
    try {
      await ubahStatusPreorder(baris.id, "batal", null);
      dibatalkan += 1;
    } catch { /* berubah saat diproses, lewati */ }
  }
  return { dibatalkan };
}

/** Salinan seluruh tabel usaha ke tabel internal. */
export async function simpanBackup(): Promise<{ tabel: number; ukuran: number }> {
  const isi: Record<string, unknown[]> = {};
  for (const nama of TABEL_EKSPOR) {
    isi[nama] = await query(`SELECT * FROM ${nama} LIMIT 10000`);
  }
  const teks = JSON.stringify({ aplikasi: "Jebew", dibuat: new Date().toISOString(), data: isi });
  await jalankan(
    "INSERT INTO backup_terjadwal (jumlah_tabel, ukuran, isi) VALUES ($1,$2,$3)",
    [Object.keys(isi).length, teks.length, teks],
  );
  // Simpan hanya tujuh salinan terbaru agar kuota database tidak habis.
  await jalankan(
    `DELETE FROM backup_terjadwal WHERE id NOT IN (
       SELECT id FROM backup_terjadwal ORDER BY id DESC LIMIT 7
     )`,
  );
  return { tabel: Object.keys(isi).length, ukuran: teks.length };
}
