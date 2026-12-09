// Daftar tunggal tabel data usaha untuk cadangan, pemulihan, dan Cron.
// Tabel akun, sesi, 2FA, langganan push, dan backup internal sengaja tidak ikut.

/** Tabel inti yang wajib ada di setiap berkas cadangan lama maupun baru. */
export const TABEL_WAJIB = [
  "pengaturan", "supplier", "konversi_satuan", "bahan", "pergerakan_stok",
  "pembelian", "item_pembelian", "stok_opname", "item_opname",
  "menu", "resep", "varian", "item_varian",
  "slot_waktu", "preorder", "item_preorder",
  "penjualan", "item_penjualan",
  "kategori_pengeluaran", "pengeluaran", "tutup_kasir", "log_audit",
] as const;

/** Tabel fitur lanjutan. Cadangan lama tidak memilikinya, jadi opsional saat pulih. */
export const TABEL_TAMBAHAN = [
  "riwayat_status_preorder", "notifikasi", "promo", "promo_pemakaian",
  "poin_pelanggan", "poin_mutasi", "ulasan", "survei",
  "jadwal_harian", "hari_libur", "target_harian",
  "batch_bahan", "supplier_harga", "purchase_order", "item_purchase_order",
  "zona_kirim", "lokasi", "shift", "piutang", "anggaran",
  "langganan", "artikel", "resep_log",
] as const;

export const TABEL_EKSPOR: readonly string[] = [...TABEL_WAJIB, ...TABEL_TAMBAHAN];

/** Urutan sisip saat pemulihan: induk lebih dulu dari anaknya. */
export const URUTAN_SISIP = [
  "pengaturan", "supplier", "konversi_satuan", "bahan", "batch_bahan",
  "pergerakan_stok", "pembelian", "item_pembelian", "stok_opname", "item_opname",
  "menu", "resep", "varian", "item_varian", "slot_waktu", "lokasi", "zona_kirim",
  "preorder", "item_preorder", "penjualan", "item_penjualan",
  "kategori_pengeluaran", "pengeluaran", "tutup_kasir", "log_audit",
  "promo", "promo_pemakaian", "poin_pelanggan", "poin_mutasi", "ulasan", "survei",
  "riwayat_status_preorder", "notifikasi", "jadwal_harian", "hari_libur", "target_harian",
  "supplier_harga", "purchase_order", "item_purchase_order",
  "shift", "piutang", "anggaran", "langganan", "artikel", "resep_log",
] as const;

/** Urutan hapus mengikuti kunci asing: anak lebih dulu dari induknya. */
export const URUTAN_HAPUS = [
  "item_penjualan", "item_preorder", "item_pembelian", "item_opname", "item_varian",
  "riwayat_status_preorder", "notifikasi", "promo_pemakaian", "poin_mutasi", "ulasan", "survei",
  "item_purchase_order", "purchase_order", "supplier_harga",
  "log_audit", "tutup_kasir", "pengeluaran", "pergerakan_stok", "batch_bahan",
  "penjualan", "preorder", "pembelian", "stok_opname", "resep", "resep_log", "varian",
  "langganan", "menu", "bahan", "slot_waktu", "supplier", "konversi_satuan",
  "jadwal_harian", "hari_libur", "target_harian", "piutang", "shift", "zona_kirim",
  "anggaran", "artikel", "lokasi",
  "promo", "poin_pelanggan", "kategori_pengeluaran", "pengaturan",
] as const;
