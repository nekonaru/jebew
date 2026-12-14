import { statusPreorder, statusToko, type JadwalHari } from "./jadwal.ts";
import { ambilPengaturan, ambilSlotWaktu } from "./final/pengaturan.ts";
import { ambilMenuPublik } from "./final/menu.ts";
import { ambilHariLibur, ambilJadwalHarian } from "./final/tambahan.ts";
import { query } from "./database.ts";

/** Ubah baris database menjadi jadwal yang dipakai mesin status. */
export function jadwalDariBaris(baris: Record<string, unknown>[]): JadwalHari[] {
  return baris.map((j) => ({
    jenis: String(j.jenis),
    hari: Number(j.hari),
    jam_buka: String(j.jam_buka),
    jam_tutup: String(j.jam_tutup),
    aktif: Boolean(j.aktif),
  }));
}

/** Satu konteks pengaturan, jadwal, dan libur untuk semua permintaan publik. */
export async function konteksPublikSegar() {
  const [pengaturan, jadwalBaris, liburBaris] = await Promise.all([
    ambilPengaturan(), ambilJadwalHarian(), ambilHariLibur(),
  ]);
  const jadwal = jadwalDariBaris(jadwalBaris as Record<string, unknown>[]);
  const libur = liburBaris.map((l) => String(l.tanggal).slice(0, 10));
  return { pengaturan, jadwal, libur, data: dataPengunjung(pengaturan, jadwal, libur) };
}

/** Kompatibilitas untuk pemanggil lama yang hanya butuh data pengunjung. */
export async function dataPengunjungSegar() {
  return (await konteksPublikSegar()).data;
}

/** Semua data yang dibutuhkan beranda dalam satu pengambilan. */
export async function dataBerandaLengkap() {
  const [konteks, menu, slot, lokasi, zona, ulasan] = await Promise.all([
    konteksPublikSegar(),
    ambilMenuPublik(),
    ambilSlotWaktu(),
    query<{ id: number; nama: string; alamat: string }>(
      "SELECT id, nama, alamat FROM lokasi WHERE aktif = TRUE ORDER BY nama",
    ),
    query<{ id: number; nama: string; tarif: number }>(
      "SELECT id, nama, tarif FROM zona_kirim WHERE aktif = TRUE ORDER BY tarif, nama",
    ),
    query<{ rating: number; komentar: string; foto: string; dibuat_pada: string }>(
      "SELECT rating, komentar, foto, dibuat_pada FROM ulasan WHERE status = 'diterima' ORDER BY dibuat_pada DESC LIMIT 6",
    ),
  ]);
  return {
    menu,
    pengaturan: konteks.data,
    slot,
    jadwal: konteks.jadwal,
    libur: konteks.libur,
    lokasi,
    zona,
    ulasan,
    diperbarui: new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(new Date()),
  };
}

/** Daftar putih pengaturan yang boleh dikirim ke pengunjung website. */
export function pengaturanPublik(pengaturan: Record<string, string>) {
  return {
    nama_usaha: pengaturan.nama_usaha ?? "Warung Kak Ikaa",
    tagline: pengaturan.tagline ?? "Mie Jebew Chili Oil",
    whatsapp_admin: (process.env.WHATSAPP_ADMIN ?? "").trim() || (pengaturan.whatsapp_admin ?? "").trim(),
    jam_buka: pengaturan.jam_buka ?? "10:00",
    jam_tutup: pengaturan.jam_tutup ?? "21:00",
    hari_buka: pengaturan.hari_buka ?? "Senin - Minggu",
    toko_aktif: pengaturan.toko_aktif ?? "true",
    preorder_aktif: pengaturan.preorder_aktif ?? "true",
    preorder_jam_buka: pengaturan.preorder_jam_buka ?? pengaturan.jam_buka ?? "10:00",
    preorder_jam_tutup: pengaturan.preorder_jam_tutup ?? pengaturan.jam_tutup ?? "21:00",
    alamat_usaha: pengaturan.alamat_usaha ?? "",
    peta_usaha: pengaturan.peta_usaha ?? "",
    deskripsi_usaha: pengaturan.deskripsi_usaha ?? "",
    email_usaha: pengaturan.email_usaha ?? "",
    instagram_usaha: pengaturan.instagram_usaha ?? "",
    logo_url: pengaturan.logo_url ?? "",
    pemeliharaan: pengaturan.pemeliharaan ?? "false",
    banner_judul: pengaturan.banner_judul ?? "",
    banner_isi: pengaturan.banner_isi ?? "",
    banner_tautan: pengaturan.banner_tautan ?? "",
    minimum_preorder: pengaturan.minimum_preorder ?? "0",
    biaya_kirim: pengaturan.biaya_kirim ?? "0",
    bundling_aktif: pengaturan.bundling_aktif ?? "false",
    bundling_min: pengaturan.bundling_min ?? "3",
    bundling_diskon: pengaturan.bundling_diskon ?? "5",
    batal_batas_menit: pengaturan.batal_batas_menit ?? "120",
    qris_gambar: pengaturan.qris_gambar ?? "",
    qris_teks: pengaturan.qris_teks ?? "",
    ppn_aktif: pengaturan.ppn_aktif ?? "false",
    ppn_persen: pengaturan.ppn_persen ?? "0",
    markup_persen: pengaturan.markup_persen ?? "0",
    markup_min: pengaturan.markup_min ?? "0",
    markup_maks: pengaturan.markup_maks ?? "0",
    layanan_tetap: pengaturan.layanan_tetap ?? "0",
    layanan_persen: pengaturan.layanan_persen ?? "0",
    layanan_min: pengaturan.layanan_min ?? "0",
    layanan_maks: pengaturan.layanan_maks ?? "0",
    lokasi_aktif: pengaturan.lokasi_aktif ?? "false",
    jadwal_harian_aktif: pengaturan.jadwal_harian_aktif ?? "false",
  };
}

/** Data publik lengkap dengan status operasional yang dihitung server. */
export function dataPengunjung(
  pengaturan: Record<string, string>, jadwal: JadwalHari[] = [], libur: string[] = [],
) {
  return {
    ...pengaturanPublik(pengaturan),
    status_toko: statusToko(pengaturan, new Date(), jadwal, libur),
    status_preorder: statusPreorder(pengaturan, new Date(), jadwal, libur),
  };
}
