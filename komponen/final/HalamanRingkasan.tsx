"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatRupiah, tanggalHariIni } from "@/lib/format.ts";
import { ambilJson } from "@/komponen/api-klien.ts";
import { tautanWhatsApp } from "@/lib/wa.ts";
import { usePeran } from "./Panel.tsx";
import { Badge, Judul, Kartu, Pesan, RangkaDaftar, Statistik, Tombol } from "./ui.tsx";
import GrafikOmzet, { type TitikOmzet } from "./GrafikOmzet.tsx";

type Ringkasan = {
  omzet: number;
  transaksi: number;
  pengeluaran: number;
  preorderAktif: number;
  bahanTipis: number;
  menuTotal: number;
  nilaiStok: number;
  omzetKemarin: number;
  transaksiKemarin: number;
  tren: TitikOmzet[];
  bahanMenipis: { id: number; nama: string; satuan: string; stok: number; stok_minimum: number }[];
  terlaris: { nama: string; varian: string; jumlah: number; omzet: number }[];
};
type InfoStatus = {
  buka: boolean; label: string; keterangan: string; sumber?: string; dihitung_pada?: string;
};
type Publik = {
  pengaturan: {
    nama_usaha?: string;
    whatsapp_admin?: string;
    toko_aktif?: string;
    preorder_aktif?: string;
    status_toko?: InfoStatus;
    status_preorder?: InfoStatus;
    jam_buka?: string; jam_tutup?: string;
    preorder_jam_buka?: string; preorder_jam_tutup?: string;
  };
};

const PINTASAN = [
  { href: "/admin/kasir", label: "Buka kasir", warna: "bg-utama" },
  { href: "/admin/stok", label: "Kelola stok", warna: "bg-aksen" },
  { href: "/admin/menu", label: "Atur menu", warna: "bg-sukses" },
  { href: "/admin/preorder", label: "Olah pre-order", warna: "bg-info" },
  { href: "/admin/riwayat", label: "Lihat riwayat", warna: "bg-hijau" },
];

export default function HalamanRingkasan() {
  const pemilik = usePeran() === "pemilik";
  const [statistik, setStatistik] = useState<Ringkasan | null>(null);
  const [publik, setPublik] = useState<Publik | null>(null);
  const [pesan, setPesan] = useState("");
  const [gagal, setGagal] = useState(false);
  const [statusSibuk, setStatusSibuk] = useState(false);
  const [langkahPanduan, setLangkahPanduan] = useState<number[]>([]);
  const [target, setTarget] = useState<{ target_omzet: number; target_transaksi: number } | null>(null);
  const [checklist, setChecklist] = useState<number[]>([]);

  const muatPublik = () => fetch("/api/dashboard").then(ambilJson<Publik>).then(setPublik);

  useEffect(() => {
    try {
      const teks = localStorage.getItem("jebew_panduan");
      const daftar = teks ? JSON.parse(teks) : [];
      if (Array.isArray(daftar)) setLangkahPanduan(daftar.filter((n) => Number.isInteger(n)));
    } catch { /* abaikan data rusak */ }
  }, []);

  useEffect(() => {
    try {
      const teks = localStorage.getItem(`jebew_checklist_${tanggalHariIni()}`);
      const daftar = teks ? JSON.parse(teks) : [];
      if (Array.isArray(daftar)) setChecklist(daftar.filter((n) => Number.isInteger(n)));
    } catch { /* abaikan data rusak */ }
  }, []);

  function centangChecklist(indeks: number) {
    setChecklist((d) => {
      const baru = d.includes(indeks) ? d.filter((n) => n !== indeks) : [...d, indeks];
      try { localStorage.setItem(`jebew_checklist_${tanggalHariIni()}`, JSON.stringify(baru)); } catch { /* abaikan */ }
      return baru;
    });
  }

  function centangPanduan(indeks: number) {
    setLangkahPanduan((d) => {
      const baru = d.includes(indeks) ? d.filter((n) => n !== indeks) : [...d, indeks];
      try { localStorage.setItem("jebew_panduan", JSON.stringify(baru)); } catch { /* abaikan */ }
      return baru;
    });
  }

  useEffect(() => {
    if (!pemilik) return;
    const hari = tanggalHariIni();
    void fetch(`/api/target?dari=${hari}&sampai=${hari}`)
      .then(ambilJson<{ target: { target_omzet: number; target_transaksi: number }[] }>)
      .then((d) => setTarget(d.target?.[0] ?? null))
      .catch(() => setTarget(null));
  }, [pemilik]);

  useEffect(() => {
    void fetch("/api/statistik").then(ambilJson<Ringkasan>).then(setStatistik)
      .catch(() => {
        setGagal(true);
        setPesan("Ringkasan tidak berhasil dimuat. Muat ulang halaman untuk mencoba lagi.");
      });
    void muatPublik().catch(() => {});
  }, []);

  async function ubahStatus(kunci: "toko_aktif" | "preorder_aktif", nilai: boolean) {
    if (statusSibuk) return;
    setStatusSibuk(true);
    try {
      const respons = await fetch("/api/pengaturan/status", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kunci, nilai: nilai ? "true" : "false" }),
      });
      await ambilJson(respons);
      setPesan("");
      void muatPublik().catch(() => {});
    } catch (e) {
      setPesan(e instanceof Error ? e.message : "Gagal mengubah status");
    } finally { setStatusSibuk(false); }
  }

  return (
    <div className="space-y-6">
      <Judul
        anak={`Selamat datang, ${publik?.pengaturan.nama_usaha ?? "Warung Kak Ikaa"}`}
        sub="Ringkasan aktivitas hari ini dan kondisi dapur Anda."
      />
      <Pesan teks={pesan} jenis="galat" />

      {pemilik && (
        <Kartu>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Status operasional</h2>
              <p className="mt-1 text-xs text-tinta-lemah">Toko dan pre-order memakai jam yang berbeda. Perubahan langsung terlihat di website.</p>
            </div>
            <div className="flex items-center gap-3">
              {publik?.pengaturan.status_toko?.dihitung_pada && (
                <span className="rounded-full bg-latar px-2.5 py-1 text-[11px] font-semibold text-tinta-lemah">
                  Sekarang {String(publik.pengaturan.status_toko.dihitung_pada).slice(11, 16)} WIB
                </span>
              )}
              <Link href="/admin/pengaturan" className="text-xs font-semibold text-utama hover:underline">Atur jadwal</Link>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {([["toko_aktif", "Toko", publik?.pengaturan.toko_aktif, publik?.pengaturan.status_toko, publik?.pengaturan.jam_buka, publik?.pengaturan.jam_tutup],
              ["preorder_aktif", "Pre-order", publik?.pengaturan.preorder_aktif, publik?.pengaturan.status_preorder, publik?.pengaturan.preorder_jam_buka, publik?.pengaturan.preorder_jam_tutup]] as const
            ).map(([kunci, label, aktif, status, mulai, selesai]) => {
              const diaktifkan = aktif !== "false";
              return (
                <div key={kunci} className={`rounded-xl border p-4 ${diaktifkan ? "border-garis" : "border-bahaya/30 bg-red-50/40"}`}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold">{label}</p>
                    <Badge warna={status?.buka ? "sukses" : "bahaya"}>
                      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${status?.buka ? "bg-sukses" : "bg-bahaya"}`} />
                      {status?.label ?? "Memuat..."}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-tinta-lemah">
                    Jam {mulai ?? "-"} sampai {selesai ?? "-"} WIB
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-tinta-lemah">{status?.keterangan ?? ""}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Tombol jenis={diaktifkan ? "sekunder" : "utama"} kelas="min-h-[38px] px-3 text-xs"
                      nonaktif={statusSibuk}
                      onClick={() => void ubahStatus(kunci, !diaktifkan)}>
                      {diaktifkan ? "Hentikan sementara" : "Aktifkan lagi"}
                    </Tombol>
                    <span className="text-[10px] text-tinta-lemah">
                      {diaktifkan ? "Status tetap mengikuti jam." : "Sedang dihentikan paksa."}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </Kartu>
      )}

      {langkahPanduan.length < 4 && (
        <Kartu>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Mulai dengan Jebew</h2>
              <p className="mt-1 text-xs text-tinta-lemah">Empat langkah singkat agar warung siap menerima pesanan.</p>
            </div>
            <Badge>{langkahPanduan.length} dari 4</Badge>
          </div>
          <div role="progressbar" aria-valuenow={langkahPanduan.length} aria-valuemin={0} aria-valuemax={4}
            aria-label="Progres panduan awal"
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-latar">
            <div className="h-full rounded-full bg-utama transition-all duration-300"
              style={{ width: `${(langkahPanduan.length / 4) * 100}%` }} />
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {[
              { teks: "Isi identitas dan jam usaha", href: "/admin/pengaturan" },
              { teks: "Tambah bahan dan resep menu", href: "/admin/menu" },
              { teks: "Coba satu transaksi kasir", href: "/admin/kasir" },
              { teks: "Buka papan dapur dan cek pre-order", href: "/admin/dapur" },
            ].map((langkah, i) => (
              <li key={langkah.teks} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                langkahPanduan.includes(i) ? "border-sukses/30 bg-sukses-terang/40" : "border-garis"
              }`}>
                <input type="checkbox" id={`panduan-${i}`} className="centang-kecil"
                  checked={langkahPanduan.includes(i)} onChange={() => centangPanduan(i)} />
                <label htmlFor={`panduan-${i}`}
                  className={`mb-0 flex-1 normal-case tracking-normal text-sm ${
                    langkahPanduan.includes(i) ? "text-tinta-lemah line-through" : "text-tinta"
                  }`}>{langkah.teks}</label>
                <Link href={langkah.href}
                  className="shrink-0 rounded-lg border border-garis bg-permukaan px-2.5 py-1 text-[11px] font-semibold text-utama transition hover:bg-latar">Buka</Link>
              </li>
            ))}
          </ul>
        </Kartu>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {pemilik && <Statistik label="Omzet hari ini" nilai={gagal ? "-" : formatRupiah(statistik?.omzet ?? 0)}
          keterangan={gagal ? undefined : `Kemarin ${formatRupiah(statistik?.omzetKemarin ?? 0)}`} aksen
          tren={statistik && statistik.omzetKemarin > 0
            ? Math.round(((statistik.omzet - statistik.omzetKemarin) / statistik.omzetKemarin) * 100) : null} />}
        {pemilik && <Statistik label="Transaksi" nilai={gagal ? "-" : String(statistik?.transaksi ?? 0)}
          keterangan={gagal ? undefined : `Kemarin ${statistik?.transaksiKemarin ?? 0} transaksi`}
          tren={statistik && statistik.transaksiKemarin > 0
            ? Math.round(((statistik.transaksi - statistik.transaksiKemarin) / statistik.transaksiKemarin) * 100) : null} />}
        <Statistik label="Pre-order aktif" nilai={gagal ? "-" : String(statistik?.preorderAktif ?? 0)} keterangan="Perlu ditangani" />
        <Statistik label="Bahan menipis" nilai={gagal ? "-" : String(statistik?.bahanTipis ?? 0)} keterangan="Perlu restock" />
        {pemilik && <Statistik label="Nilai stok" nilai={gagal ? "-" : formatRupiah(statistik?.nilaiStok ?? 0)} keterangan="Bahan aktif" />}
      </div>

      {pemilik && (
        <Kartu>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Checklist hari ini</h2>
              <p className="mt-1 text-xs text-tinta-lemah">Tugas buka dan tutup warung. Tersimpan di perangkat ini.</p>
            </div>
            <Badge>{checklist.length} dari 6</Badge>
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              "Cek jam buka dan status toko",
              "Cek stok bahan yang menipis",
              "Pastikan menu siap dipesan",
              "Cek notifikasi dan pesanan baru",
              "Hitung kas fisik saat tutup",
              "Simpan laporan harian",
            ].map((tugas, i) => (
              <li key={tugas} className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm ${
                checklist.includes(i) ? "border-sukses/30 bg-sukses-terang/40" : "border-garis"
              }`}>
                <input type="checkbox" id={`checklist-${i}`} className="centang-kecil"
                  checked={checklist.includes(i)} onChange={() => centangChecklist(i)} />
                <label htmlFor={`checklist-${i}`}
                  className={`mb-0 flex-1 normal-case tracking-normal ${
                    checklist.includes(i) ? "text-tinta-lemah line-through" : "text-tinta"
                  }`}>{tugas}</label>
              </li>
            ))}
          </ul>
        </Kartu>
      )}

      {pemilik && target && statistik && (
        <Kartu>
          <h2 className="text-lg font-semibold">Target hari ini</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              { label: "Omzet", nilai: statistik.omzet, target: Number(target.target_omzet), rupiah: true },
              { label: "Transaksi", nilai: statistik.transaksi, target: Number(target.target_transaksi), rupiah: false },
            ].map((t) => {
              const persen = t.target > 0 ? Math.min(100, Math.round((t.nilai / t.target) * 100)) : 0;
              return (
                <div key={t.label}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold">{t.label}</span>
                    <span className="text-tinta-lemah">
                      {t.rupiah ? formatRupiah(t.nilai) : t.nilai} / {t.rupiah ? formatRupiah(t.target) : t.target}
                    </span>
                  </div>
                  <div role="progressbar" aria-valuenow={persen} aria-valuemin={0} aria-valuemax={100}
                    aria-label={`Progres target ${t.label}`}
                    className="mt-2 h-2 overflow-hidden rounded-full bg-latar">
                    <div className="h-full rounded-full bg-utama" style={{ width: `${persen}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-tinta-lemah">{persen}% tercapai</p>
                </div>
              );
            })}
          </div>
        </Kartu>
      )}

      {pemilik && !gagal && <Kartu>
        <GrafikOmzet data={statistik?.tren ?? []} />
      </Kartu>}

      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Kartu>
          <h2 className="text-lg font-semibold">Aksi cepat</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {PINTASAN.map((p) => (
              <Link key={p.href} href={p.href}
                className="group flex items-center gap-3 rounded-xl border border-garis p-4 transition hover:-translate-y-0.5 hover:shadow-kartu">
                <span className={`h-9 w-1.5 rounded-full ${p.warna}`} />
                <span className="text-sm font-semibold">{p.label}</span>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-auto h-4 w-4 text-tinta-lemah transition-transform duration-[var(--gerak-standar)] group-hover:translate-x-1">
                  <path d="M5 12h14m-6-6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            ))}
          </div>
          <div className="mt-5 rounded-xl bg-latar px-4 py-3 text-sm">
            Menu aktif: <strong>{statistik?.menuTotal ?? 0}</strong> menu. Kelola menu di halaman Menu dan Resep.
          </div>
        </Kartu>

        <Kartu>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Bahan perlu diisi</h2>
            <Link href="/admin/stok" className="text-xs font-semibold text-utama hover:underline">Kelola stok</Link>
          </div>
          {!statistik ? (
            <div className="mt-5">
              <p className="mb-3 text-center text-xs text-tinta-lemah">Memeriksa stok...</p>
              <RangkaDaftar jumlah={3} />
            </div>
          ) : statistik.bahanMenipis.length === 0 ? (
            <div className="mt-5 rounded-xl bg-latar px-4 py-6 text-center">
              <Badge warna="sukses">Semua stok aman</Badge>
            </div>
          ) : (
            <ul className="mt-4 space-y-2">
              {statistik?.bahanMenipis.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-garis px-3 py-2.5">
                  <span className="truncate text-sm font-medium">{b.nama}</span>
                  <span className="shrink-0 text-xs font-semibold text-bahaya">
                    {b.stok} / {b.stok_minimum} {b.satuan}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge warna="info">Data WIB</Badge>
            {(statistik?.bahanMenipis ?? []).length > 0 && publik?.pengaturan.whatsapp_admin && (
              <a
                href={tautanWhatsApp(
                  publik?.pengaturan.whatsapp_admin ?? "",
                  `Halo, berikut bahan yang perlu segera diisi:\n${
                    (statistik?.bahanMenipis ?? []).map((b) => `- ${b.nama}: ${b.stok} / ${b.stok_minimum} ${b.satuan}`).join("\n")
                  }`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex min-h-[38px] items-center rounded-xl border border-garis px-3 text-xs font-semibold text-sukses transition hover:bg-sukses-terang"
              >
                Kirim daftar via WhatsApp
              </a>
            )}
          </div>
        </Kartu>
      </div>

      {pemilik && <Kartu>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Menu paling laku</h2>
            <p className="mt-1 text-xs text-tinta-lemah">Tujuh hari terakhir, berdasarkan jumlah porsi terjual.</p>
          </div>
          <Link href="/admin/riwayat" className="text-xs font-semibold text-utama hover:underline">Lihat riwayat</Link>
        </div>
        {(statistik?.terlaris ?? []).length === 0 ? (
          <p className="mt-5 rounded-xl bg-latar px-4 py-6 text-center text-sm text-tinta-lemah">Belum ada penjualan pada rentang ini.</p>
        ) : (
          <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {statistik?.terlaris.map((m, i) => (
              <li key={`${i}-${m.nama}-${m.varian}`} className="rounded-xl border border-garis p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-latar text-[11px] font-bold text-utama">{i + 1}</span>
                  <p className="truncate text-sm font-semibold">{m.nama}</p>
                </div>
                {m.varian && <p className="mt-1 truncate text-[11px] text-tinta-lemah">{m.varian}</p>}
                <p className="mt-3 font-judul text-lg font-semibold">{m.jumlah} porsi</p>
                <p className="text-[11px] text-tinta-lemah">{formatRupiah(m.omzet)}</p>
              </li>
            ))}
          </ol>
        )}
      </Kartu>}
    </div>
  );
}
