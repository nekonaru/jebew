"use client";

import { useEffect } from "react";
import Link from "next/link";

/** Halaman galat yang ramah, dengan tombol coba lagi. */
export default function Galat({
  error, reset,
}: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Galat halaman:", error.digest ?? error.message);
  }, [error]);
  return (
    <main id="konten-utama" tabIndex={-1} className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-kartu border border-garis bg-permukaan p-8 text-center shadow-kartu">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-utama">Terjadi kesalahan</p>
        <h1 className="mt-3 font-judul text-2xl font-semibold">Halaman belum bisa dimuat</h1>
        <p className="mt-2 text-sm text-tinta-lemah">
          Data mungkin sedang sibuk. Coba lagi sebentar lagi.
        </p>
        {error.digest && <p className="mt-2 text-[11px] text-tinta-lemah">Kode galat: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button onClick={reset}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-utama px-5 text-sm font-semibold text-white">
            Coba lagi
          </button>
          <Link href="/"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-garis px-5 text-sm font-semibold text-tinta">
            Ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
