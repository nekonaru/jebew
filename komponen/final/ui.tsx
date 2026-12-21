"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Tombol({
  children, onClick, jenis = "utama", tipe = "button", nonaktif = false,
  tidakAktif = false, memuat = false, kelas = "", nama = "", ditekan,
}: {
  children: ReactNode;
  onClick?: () => void;
  jenis?: "utama" | "sekunder" | "hapus" | "sukses" | "kosong";
  tipe?: "button" | "submit";
  nonaktif?: boolean;
  tidakAktif?: boolean;
  memuat?: boolean;
  kelas?: string;
  nama?: string;
  ditekan?: boolean;
}) {
  const gaya = {
    utama: "bg-utama text-white hover:bg-utama-gelap shadow-sm",
    sekunder: "border border-garis bg-permukaan text-tinta hover:bg-latar",
    hapus: "bg-red-50 text-bahaya hover:bg-red-100",
    sukses: "bg-sukses text-white hover:brightness-95",
    kosong: "text-utama hover:bg-red-50",
  }[jenis];
  return (
    <button
      type={tipe} name={nama} aria-pressed={ditekan} aria-disabled={tidakAktif || undefined}
      aria-busy={memuat || undefined}
      disabled={nonaktif || memuat} onClick={onClick}
      className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-[background-color,color,box-shadow,transform] duration-[var(--gerak-cepat)] ease-[var(--ease-halus)] disabled:cursor-not-allowed disabled:opacity-50 disabled:transform-none ${gaya} ${kelas}`}
    >
      {memuat && (
        <span aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

export function Kartu({ children, kelas = "" }: { children: ReactNode; kelas?: string }) {
  return (
    <section className={`rounded-kartu border border-garis bg-permukaan p-5 shadow-kartu ${kelas}`}>
      {children}
    </section>
  );
}

export function Judul({
  anak, sub, aksi,
}: { anak: string; sub?: string; aksi?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{anak}</h1>
        {sub && <p className="mt-1 text-sm text-tinta-lemah">{sub}</p>}
      </div>
      {aksi}
    </div>
  );
}

export function Badge({
  children, warna = "netral",
}: { children: ReactNode; warna?: "netral" | "sukses" | "bahaya" | "peringatan" | "info" }) {
  const gaya = {
    netral: "bg-latar text-tinta-lemah",
    sukses: "bg-sukses-terang text-sukses",
    bahaya: "bg-red-50 text-bahaya",
    peringatan: "bg-amber-50 text-amber-700",
    info: "bg-blue-50 text-info",
  }[warna];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${gaya}`}>{children}</span>;
}

export function Statistik({
  label, nilai, keterangan, aksen = false, tren,
}: {
  label: string; nilai: string; keterangan?: string; aksen?: boolean; tren?: number | null;
}) {
  return (
    <Kartu kelas={`transition-shadow duration-[var(--gerak-standar)] hover:shadow-angkat ${aksen ? "border-l-4 border-l-utama" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-tinta-lemah">{label}</p>
        {typeof tren === "number" && Number.isFinite(tren) && (
          <span aria-label={`${tren >= 0 ? "Naik" : "Turun"} ${Math.abs(tren)} persen dari kemarin`}
            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              tren > 0 ? "bg-sukses-terang text-sukses" : tren < 0 ? "bg-red-50 text-bahaya" : "bg-latar text-tinta-lemah"
            }`}>
            <span aria-hidden="true">{tren > 0 ? "↑" : tren < 0 ? "↓" : "·"}</span>
            {Math.abs(tren)}%
          </span>
        )}
      </div>
      <p className="mt-2 font-judul text-2xl font-semibold">{nilai}</p>
      {keterangan && <p className="mt-1 text-xs text-tinta-lemah">{keterangan}</p>}
    </Kartu>
  );
}

export function Dialog({
  terbuka, judul, children, padaTutup, lebar = "36rem",
}: {
  terbuka: boolean; judul: string; children: ReactNode; padaTutup: () => void; lebar?: string;
}) {
  const acuan = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = acuan.current;
    if (!el) return;
    if (terbuka && !el.open) el.showModal();
    if (!terbuka && el.open) el.close();
  }, [terbuka]);
  return (
    <dialog
      ref={acuan}
      aria-labelledby={`dlg-${judul.replace(/\s+/g, "-").toLowerCase()}`}
      onClose={padaTutup}
      onClick={(e) => { if (e.target === acuan.current) padaTutup(); }}
      className="w-[min(100%-2rem,var(--lebar))]"
      style={{ ["--lebar" as string]: lebar }}
    >
      <div className="flex items-center justify-between border-b border-garis px-5 py-4">
        <h2 id={`dlg-${judul.replace(/\s+/g, "-").toLowerCase()}`} className="text-lg font-semibold">{judul}</h2>
        <Tombol jenis="kosong" onClick={padaTutup} kelas="px-2">Tutup</Tombol>
      </div>
      <div className="max-h-[75dvh] overflow-y-auto overscroll-contain px-5 py-5">{terbuka ? children : null}</div>
    </dialog>
  );
}

export function Pesan({ teks, jenis = "info" }: { teks: string; jenis?: "info" | "sukses" | "galat" }) {
  if (!teks) return null;
  const gaya = {
    info: "border-blue-200 bg-blue-50 text-info",
    sukses: "border-green-200 bg-sukses-terang text-sukses",
    galat: "border-red-200 bg-red-50 text-bahaya",
  }[jenis];
  return (
    <p role={jenis === "galat" ? "alert" : "status"} className={`animasi-toast rounded-xl border px-4 py-3 text-sm ${gaya}`}>
      {teks}
    </p>
  );
}

export function Tabel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-kartu border border-garis bg-permukaan">
      <p className="border-b border-garis bg-latar px-4 py-1.5 text-[10px] text-tinta-lemah sm:hidden">
        Geser tabel ke samping untuk melihat semua kolom.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">{children}</table>
      </div>
    </div>
  );
}

export function KepalaTabel({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 z-10 border-b border-garis bg-latar text-[11px] uppercase tracking-wide text-tinta-lemah">{children}</thead>;
}

export function SelKepala({ children }: { children: ReactNode }) {
  return <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">{children}</th>;
}

export function BarisKosong({ kolom, teks }: { kolom: number; teks: string }) {
  return <tr><td colSpan={kolom} className="px-4 py-10 text-center text-sm text-tinta-lemah">{teks}</td></tr>;
}

/** Placeholder saat data masih dimuat. */
export function Rangka({ kelas = "" }: { kelas?: string }) {
  return <div role="status" aria-label="Memuat data" className={`kerangka rounded-xl ${kelas}`} />;
}

/** Daftar placeholder untuk tabel atau kartu. */
export function RangkaDaftar({ jumlah = 4 }: { jumlah?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: jumlah }, (_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-xl border border-garis bg-permukaan p-4">
          <Rangka kelas="h-9 w-9 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Rangka kelas="h-3 w-2/5" />
            <Rangka kelas="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Penanda posisi dalam alur beberapa langkah. */
export function Langkah({
  langkah, aktif, judul,
}: { langkah: number; aktif: number; judul: string[] }) {
  return (
    <div aria-label={`Langkah ${aktif} dari ${judul.length}`} className="w-full">
      <ol className="flex items-center gap-2">
        {judul.map((nama, i) => (
          <li key={nama} className="flex flex-1 items-center gap-2">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              i < aktif ? "bg-sukses text-white" : i === aktif ? "bg-utama text-white" : "bg-latar text-tinta-lemah"
            }`}>{i < aktif ? "✓" : i + 1}</span>
            <span className={`hidden text-[11px] font-semibold sm:block ${i === aktif ? "text-utama" : "text-tinta-lemah"}`}>{nama}</span>
            {i < judul.length - 1 && (
              <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-garis">
                <span className={`block h-full bg-utama ${i < aktif ? "w-full" : "w-0"}`} />
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Keadaan kosong yang tetap menawarkan tindakan. */
export function KeadaanKosong({
  judul, deskripsi, aksi,
}: { judul: string; deskripsi?: string; aksi?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-garis bg-latar/50 px-5 py-8 text-center">
      <p className="font-judul text-base font-semibold">{judul}</p>
      {deskripsi && <p className="mx-auto mt-1 max-w-md text-xs text-tinta-lemah">{deskripsi}</p>}
      {aksi && <div className="mt-4 flex justify-center">{aksi}</div>}
    </div>
  );
}

/** Ikon centang dengan animasi menggambar. */
export function CentangSukses() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="animasi-sukses h-10 w-10 text-sukses">
      <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M9 16.5l5 5 9-11" fill="none" stroke="currentColor" strokeWidth="2.5"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
