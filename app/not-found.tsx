import Link from "next/link";

export default function TidakDitemukan() {
  return (
    <main id="konten-utama" tabIndex={-1} className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-kartu border border-garis bg-permukaan p-8 text-center shadow-kartu">
        <p className="font-judul text-5xl font-semibold text-utama">404</p>
        <h1 className="mt-3 font-judul text-2xl font-semibold">Halaman tidak ditemukan</h1>
        <p className="mt-2 text-sm text-tinta-lemah">
          Alamat ini mungkin sudah berubah. Kembali ke beranda atau lacak pesanan Anda.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-utama px-5 text-sm font-semibold text-white">
            Ke beranda
          </Link>
          <Link href="/lacak"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-garis px-5 text-sm font-semibold text-tinta">
            Lacak pesanan
          </Link>
        </div>
      </div>
    </main>
  );
}
