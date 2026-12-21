// Menu, resep, varian, perhitungan porsi, dan HPP.

import { cache } from "react";
import { dalamTransaksi, jalankan, query, querySatu, denganTransaksi } from "../database.ts";
import { hitungHpp, hitungPorsi, type InfoBahan, type ItemResep } from "../inti-final.ts";
import { GalatBisnis } from "./galat.ts";
import { catatAudit } from "../audit.ts";
import type { PenggunaSesi } from "../auth.ts";

export type ResepBaris = {
  menu_id: number;
  bahan_id: number;
  jumlah_per_porsi: number;
  nama_bahan: string;
  satuan: string;
  stok: number;
  harga_rata_rata: number;
};

export type VarianTampil = {
  id: number;
  menu_id: number;
  nama: string;
  harga_tambahan: number;
  aktif: boolean;
  resep: { bahan_id: number; jumlah_per_porsi: number; nama_bahan: string; satuan: string }[];
};

export type MenuTampil = {
  id: number;
  nama: string;
  harga: number;
  deskripsi: string;
  kategori: string;
  foto: string | null;
  aktif: boolean;
  porsi: number;
  penghambat: string | null;
  hpp: number;
  tersedia: boolean;
  resep: ResepBaris[];
  varian: VarianTampil[];
};

export async function ambilBahanSemua(): Promise<InfoBahan[]> {
  return query<InfoBahan>(
    "SELECT id, nama, satuan, stok, harga_rata_rata FROM bahan WHERE aktif = TRUE ORDER BY nama",
  );
}

/** Bahan untuk transaksi, termasuk yang sudah dinonaktifkan agar pesanan lama tetap bisa diproses. */
export async function ambilBahanTransaksi(): Promise<InfoBahan[]> {
  return query<InfoBahan>(
    "SELECT id, nama, satuan, stok, harga_rata_rata FROM bahan ORDER BY nama",
  );
}

async function ambilSemuaResep(): Promise<ResepBaris[]> {
  return query<ResepBaris>(
    `SELECT r.menu_id, r.bahan_id, r.jumlah_per_porsi,
            b.nama AS nama_bahan, b.satuan, b.stok, b.harga_rata_rata
     FROM resep r JOIN bahan b ON b.id = r.bahan_id ORDER BY r.menu_id, r.id`,
  );
}

async function ambilSemuaVarian(): Promise<VarianTampil[]> {
  const ambilVarian = () => query<{
    id: number; menu_id: number; nama: string; harga_tambahan: number; aktif: boolean;
  }>("SELECT id, menu_id, nama, harga_tambahan, aktif FROM varian ORDER BY menu_id, id");
  const ambilItem = () => query<{
    varian_id: number; bahan_id: number; jumlah_per_porsi: number; nama_bahan: string; satuan: string;
  }>(
    `SELECT iv.varian_id, iv.bahan_id, iv.jumlah_per_porsi, b.nama AS nama_bahan, b.satuan
     FROM item_varian iv JOIN bahan b ON b.id = iv.bahan_id ORDER BY iv.id`,
  );
  // Paralel hanya di luar transaksi. Di dalam transaksi satu koneksi dipakai berurutan.
  const [baris, item] = dalamTransaksi()
    ? [await ambilVarian(), await ambilItem()]
    : await Promise.all([ambilVarian(), ambilItem()]);
  const peta = new Map<number, VarianTampil["resep"]>();
  for (const barisItem of item) {
    const daftar = peta.get(barisItem.varian_id) ?? [];
    daftar.push({
      bahan_id: barisItem.bahan_id,
      jumlah_per_porsi: barisItem.jumlah_per_porsi,
      nama_bahan: barisItem.nama_bahan,
      satuan: barisItem.satuan,
    });
    peta.set(barisItem.varian_id, daftar);
  }
  return baris.map((v) => ({ ...v, resep: peta.get(v.id) ?? [] }));
}

export async function ambilMenu(): Promise<MenuTampil[]> {
  const ambilDaftarMenu = () => query<{
    id: number; nama: string; harga: number; deskripsi: string; kategori: string;
    foto: string | null; aktif: boolean;
  }>("SELECT id, nama, harga, deskripsi, kategori, foto, aktif FROM menu ORDER BY kategori, nama");
  // Di luar transaksi kueri berjalan paralel. Di dalam transaksi satu koneksi dipakai
  // berurutan, jadi jangan dijalankan bersamaan.
  const [menu, bahan, resep, varian] = dalamTransaksi()
    ? [await ambilDaftarMenu(), await ambilBahanSemua(), await ambilSemuaResep(), await ambilSemuaVarian()]
    : await Promise.all([ambilDaftarMenu(), ambilBahanSemua(), ambilSemuaResep(), ambilSemuaVarian()]);

  const resepPerMenu = new Map<number, ResepBaris[]>();
  for (const baris of resep) {
    const daftar = resepPerMenu.get(baris.menu_id) ?? [];
    daftar.push(baris);
    resepPerMenu.set(baris.menu_id, daftar);
  }
  const varianPerMenu = new Map<number, VarianTampil[]>();
  for (const v of varian) {
    const daftar = varianPerMenu.get(v.menu_id) ?? [];
    daftar.push(v);
    varianPerMenu.set(v.menu_id, daftar);
  }

  return menu.map((m) => {
    const resepMenu = resepPerMenu.get(m.id) ?? [];
    const item: ItemResep[] = resepMenu.map((r) => ({ bahanId: r.bahan_id, jumlahPerPorsi: r.jumlah_per_porsi }));
    const porsi = hitungPorsi(item, bahan);
    return {
      ...m,
      porsi: porsi.porsi,
      penghambat: porsi.penghambat?.nama ?? null,
      hpp: Math.round(hitungHpp(item, bahan)),
      tersedia: m.aktif && porsi.porsi >= 1,
      resep: resepMenu,
      varian: varianPerMenu.get(m.id) ?? [],
    };
  });
}

export async function ambilMenuPublik() {
  const daftar = await ambilMenu();
  return daftar
    .filter((m) => m.aktif)
    .map((m) => ({
      id: m.id, nama: m.nama, harga: m.harga, deskripsi: m.deskripsi, kategori: m.kategori,
      foto: m.foto, porsi: m.porsi, tersedia: m.tersedia,
      varian: m.varian.filter((v) => v.aktif).map((v) => ({
        id: v.id, nama: v.nama, harga_tambahan: v.harga_tambahan,
      })),
    }));
}

/** Versi yang dipakai bersama metadata dan render dalam satu permintaan. */
export const ambilMenuPublikSekali = cache(ambilMenuPublik);

export async function resepMenu(menuId: number): Promise<ResepBaris[]> {
  const semua = await ambilSemuaResep();
  return semua.filter((r) => r.menu_id === menuId);
}

export async function varianMenu(varianId: number): Promise<VarianTampil | undefined> {
  const semua = await ambilSemuaVarian();
  return semua.find((v) => v.id === varianId);
}

export async function resepGabungan(menuId: number, varianId?: number | null): Promise<ItemResep[]> {
  const dasar = await resepMenu(menuId);
  const item: ItemResep[] = dasar.map((r) => ({ bahanId: r.bahan_id, jumlahPerPorsi: r.jumlah_per_porsi }));
  if (varianId) {
    const v = await varianMenu(varianId);
    for (const tambahan of v?.resep ?? []) {
      const sudahAda = item.find((i) => i.bahanId === tambahan.bahan_id);
      if (sudahAda) sudahAda.jumlahPerPorsi += tambahan.jumlah_per_porsi;
      else item.push({ bahanId: tambahan.bahan_id, jumlahPerPorsi: tambahan.jumlah_per_porsi });
    }
  }
  return item;
}

export type MenuInput = {
  nama: string;
  harga: number;
  deskripsi: string;
  kategori: string;
  foto: string | null;
  aktif: boolean;
  resep: { bahan_id: number; jumlah_per_porsi: number }[];
  varian: { id?: number; nama: string; harga_tambahan: number; aktif: boolean; resep: { bahan_id: number; jumlah_per_porsi: number }[] }[];
};

export async function simpanMenu(
  input: MenuInput, id?: number, pengguna: PenggunaSesi | null = null,
): Promise<number> {
  return denganTransaksi(async () => {
    let menuId: number;
    const varianLama = new Set<number>();
    if (id !== undefined) {
      const ada = await querySatu("SELECT id FROM menu WHERE id = $1 FOR UPDATE", [id]);
      if (!ada) throw new GalatBisnis("Menu tidak ditemukan");
      await jalankan(
        `UPDATE menu SET nama=$1, harga=$2, deskripsi=$3, kategori=$4, foto=$5, aktif=$6 WHERE id=$7`,
        [input.nama, input.harga, input.deskripsi, input.kategori, input.foto, input.aktif, id],
      );
      await jalankan("DELETE FROM resep WHERE menu_id = $1", [id]);
      // Id varian dipertahankan agar preorder lama tetap bisa diselesaikan.
      const lama = await query<{ id: number }>("SELECT id FROM varian WHERE menu_id = $1", [id]);
      for (const v of lama) varianLama.add(v.id);
      menuId = id;
    } else {
      const baris = await querySatu<{ id: number }>(
        `INSERT INTO menu (nama, harga, deskripsi, kategori, foto, aktif)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [input.nama, input.harga, input.deskripsi, input.kategori, input.foto, input.aktif],
      );
      menuId = baris!.id;
    }

    for (const r of input.resep) {
      await jalankan(
        "INSERT INTO resep (menu_id, bahan_id, jumlah_per_porsi) VALUES ($1,$2,$3)",
        [menuId, r.bahan_id, r.jumlah_per_porsi],
      );
    }
    await jalankan(
      `INSERT INTO resep_log (menu_id, aksi, rincian, pengguna_id)
       VALUES ($1,$2,$3,$4)`,
      [menuId, id === undefined ? "tambah" : "ubah",
        JSON.stringify({ harga: input.harga, resep: input.resep }), pengguna?.id ?? null],
    );
    const dipakai = new Set<number>();
    for (const v of input.varian) {
      let varianId: number;
      if (v.id && varianLama.has(v.id)) {
        varianId = v.id;
        dipakai.add(v.id);
        await jalankan(
          "UPDATE varian SET nama=$1, harga_tambahan=$2, aktif=$3 WHERE id=$4",
          [v.nama, v.harga_tambahan, v.aktif, v.id],
        );
        await jalankan("DELETE FROM item_varian WHERE varian_id = $1", [v.id]);
      } else {
        const barisV = await querySatu<{ id: number }>(
          "INSERT INTO varian (menu_id, nama, harga_tambahan, aktif) VALUES ($1,$2,$3,$4) RETURNING id",
          [menuId, v.nama, v.harga_tambahan, v.aktif],
        );
        varianId = barisV!.id;
      }
      for (const r of v.resep) {
        await jalankan(
          "INSERT INTO item_varian (varian_id, bahan_id, jumlah_per_porsi) VALUES ($1,$2,$3)",
          [varianId, r.bahan_id, r.jumlah_per_porsi],
        );
      }
    }
    for (const lamaId of varianLama) {
      if (!dipakai.has(lamaId)) {
        await jalankan("DELETE FROM item_varian WHERE varian_id = $1", [lamaId]);
        await jalankan("DELETE FROM varian WHERE id = $1", [lamaId]);
      }
    }
    await catatAudit(pengguna, id !== undefined ? "ubah" : "tambah", "menu", `id ${menuId}`);
    return menuId;
  });
}

export async function hapusMenu(id: number, pengguna: PenggunaSesi | null = null): Promise<void> {
  await denganTransaksi(async () => {
    const ada = await querySatu("SELECT id FROM menu WHERE id = $1 FOR UPDATE", [id]);
    if (!ada) throw new GalatBisnis("Menu tidak ditemukan");
    const aktif = await querySatu<{ jumlah: number }>(
      `SELECT COUNT(*) AS jumlah FROM preorder p
       JOIN item_preorder i ON i.preorder_id = p.id
       WHERE i.menu_id = $1 AND p.status IN ('baru','diproses','siap')`, [id],
    );
    if (Number(aktif?.jumlah ?? 0) > 0) {
      throw new GalatBisnis("Menu masih dipakai preorder aktif. Selesaikan atau batalkan dulu.");
    }
    await jalankan("DELETE FROM menu WHERE id = $1", [id]);
    await catatAudit(pengguna, "hapus", "menu", `id ${id}`);
  });
}
