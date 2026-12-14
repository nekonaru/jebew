"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatRupiah } from "@/lib/format.ts";
import { ambilJson } from "@/komponen/api-klien.ts";
import { Badge, Kartu, Pesan, Tombol } from "./ui.tsx";

type Hasil = {
  kode: string; kode_lacak: string; nama_tersamar: string; whatsapp_tersamar: string; waktu_ambil: string;
  status: string; dibuat_pada: string; antrean?: number; estimasi_menit?: number;
  riwayat?: { status: string; dicatat_pada: string }[];
  items: { menu_id: number; varian_id: number | null; nama_menu: string; nama_varian: string; jumlah: number; subtotal: number }[];
  total: number;
};

const TAHAPAN = ["baru", "diproses", "siap", "selesai"];
const warna = { baru: "peringatan", diproses: "info", selesai: "sukses", batal: "bahaya" } as const;

export default function HalamanLacak({
  kodeAwal, namaUsaha = "Warung Kak Ikaa",
}: { kodeAwal: string; namaUsaha?: string }) {
  const [kode, setKode] = useState(kodeAwal);
  const [hasil, setHasil] = useState<Hasil | null>(null);
  const [pesan, setPesan] = useState("");
  const [loading, setLoading] = useState(false);
  const [rating, setRating] = useState(5);
  const [komentar, setKomentar] = useState("");
  const [ulasanTerkirim, setUlasanTerkirim] = useState(false);
  const [fotoUlasan, setFotoUlasan] = useState("");
  const [konfirmasiPrivasi, setKonfirmasiPrivasi] = useState(false);
  const [waPelanggan, setWaPelanggan] = useState("");
  const [member, setMember] = useState<{
    poin: number; total_belanja: number; tingkat: string; kode_undangan: string;
  } | null>(null);
  const pengendali = useRef<AbortController | null>(null);

  function muatMember(whatsapp: string, kodeLacak: string) {
    void fetch(`/api/poin?whatsapp=${encodeURIComponent(whatsapp)}&kode_lacak=${encodeURIComponent(kodeLacak)}`)
      .then((r) => r.ok ? r.json() : null)
      .then((d: typeof member) => setMember(d))
      .catch(() => setMember(null));
  }

  async function cari(e?: FormEvent) {
    e?.preventDefault();
    if (!kode.trim()) return;
    pengendali.current?.abort();
    const kontrol = new AbortController();
    pengendali.current = kontrol;
    setLoading(true); setPesan(""); setHasil(null);
    // Status formulir pelanggan direset untuk pesanan baru.
    setUlasanTerkirim(false); setKonfirmasiPrivasi(false); setFotoUlasan("");
    setKomentar(""); setRating(5); setMember(null);
    try {
      const data = await fetch(`/api/lacak?kode=${encodeURIComponent(kode.trim())}`, {
        signal: kontrol.signal,
      }).then(ambilJson<Hasil>);
      setHasil(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setPesan(err instanceof Error ? err.message : "Pesanan tidak ditemukan");
    }
    finally {
      if (pengendali.current === kontrol) setLoading(false);
    }
  }

  async function kirimUlasan(e: FormEvent) {
    e.preventDefault();
    if (!hasil) return;
    try {
      const respons = await fetch("/api/ulasan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kode_lacak: hasil.kode_lacak, whatsapp: waPelanggan,
          rating, komentar, foto: fotoUlasan || undefined,
        }),
      });
      await ambilJson(respons);
      setUlasanTerkirim(true);
      setPesan("");
    } catch (err) {
      setPesan(err instanceof Error ? err.message : "Gagal mengirim ulasan");
    }
  }

  useEffect(() => {
    if (!kodeAwal) return;
    pengendali.current?.abort();
    const kontrol = new AbortController();
    pengendali.current = kontrol;
    setKode(kodeAwal); setHasil(null); setPesan(""); setLoading(true);
    setUlasanTerkirim(false); setKonfirmasiPrivasi(false); setFotoUlasan("");
    setKomentar(""); setRating(5); setMember(null);
    void fetch(`/api/lacak?kode=${encodeURIComponent(kodeAwal)}`, { signal: kontrol.signal })
      .then(ambilJson<Hasil>)
      .then(setHasil)
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setPesan(err instanceof Error ? err.message : "Pesanan tidak ditemukan");
      })
      .finally(() => { if (pengendali.current === kontrol) setLoading(false); });
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [kodeAwal]);

  useEffect(() => () => pengendali.current?.abort(), []);

  useEffect(() => {
    try {
      const teks = localStorage.getItem("jebew_kontak");
      if (!teks) return;
      const kontak = JSON.parse(teks) as { whatsapp?: string };
      if (typeof kontak.whatsapp === "string") setWaPelanggan(kontak.whatsapp.slice(0, 30));
    } catch { /* abaikan data rusak */ }
  }, []);

  useEffect(() => {
    if (!hasil || waPelanggan.replace(/\D/g, "").length < 8) { setMember(null); return; }
    const t = setTimeout(() => muatMember(waPelanggan, hasil.kode_lacak), 300);
    return () => clearTimeout(t);
  }, [waPelanggan, hasil]);

  const indeks = hasil ? TAHAPAN.indexOf(hasil.status) : -1;

  return (
    <div className="min-h-screen">
      <header className="border-b border-garis bg-permukaan">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <Link href="/" className="font-judul text-lg font-semibold text-utama">{namaUsaha}</Link>
          <Link href="/" className="text-sm text-tinta-lemah">Kembali ke menu</Link>
        </div>
      </header>

      <main id="konten-utama" tabIndex={-1} className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="font-judul text-2xl font-semibold sm:text-3xl">Lacak pesanan</h1>
        <p className="mt-2 text-sm text-tinta-lemah">Masukkan kode lacak yang dikirim setelah Anda membuat pre-order.</p>

        <form onSubmit={(e) => void cari(e)} className="mt-6 flex gap-2">
          <label htmlFor="kode" className="visually-hidden">Kode lacak</label>
          <input id="kode" autoCapitalize="characters" autoCorrect="off" spellCheck={false} value={kode} onChange={(e) => setKode(e.target.value)} placeholder="Contoh: A1B2C3D4" className="flex-1" />
          <Tombol tipe="submit" nonaktif={loading || !kode.trim()}>{loading ? "Mencari..." : "Cari"}</Tombol>
        </form>

        <div className="mt-5"><Pesan teks={pesan} jenis="galat" /></div>

        {hasil && (
          <div className="mt-6 space-y-5">
            <Kartu>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-tinta-lemah">Kode pesanan</p>
                  <p className="font-judul text-lg font-semibold">{hasil.kode}</p>
                </div>
                <Badge warna={warna[hasil.status as keyof typeof warna] ?? "netral"}>{hasil.status}</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-tinta-lemah">Pelanggan</p><p className="font-medium">{hasil.nama_tersamar}</p></div>
                <div><p className="text-xs text-tinta-lemah">Waktu ambil</p><p className="font-medium">{hasil.waktu_ambil}</p></div>
              </div>
              <div className="mt-4 border-t border-garis pt-4">
                <label htmlFor="lacak-wa">Nomor WhatsApp pesanan ini</label>
                <input id="lacak-wa" inputMode="tel" autoComplete="tel" value={waPelanggan}
                  onChange={(e) => setWaPelanggan(e.target.value)}
                  placeholder="08..." aria-describedby="lacak-wa-bantuan" />
                <p id="lacak-wa-bantuan" className="mt-1 text-[11px] text-tinta-lemah">
                  Dipakai untuk membuka kartu member, ulasan, dan data pribadi Anda. Nomor tidak ditampilkan di halaman ini.
                </p>
              </div>
            </Kartu>

            {hasil.status !== "batal" && (
              <Kartu>
                <h2 className="text-lg font-semibold">Progres pesanan</h2>
                <ol className="mt-5 space-y-4">
                  {TAHAPAN.map((t, i) => (
                    <li key={t} className="flex items-center gap-3">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                        i <= indeks ? "bg-utama text-white" : "bg-latar text-tinta-lemah"
                      }`}>{i + 1}</span>
                      <span className={`text-sm ${i <= indeks ? "font-semibold" : "text-tinta-lemah"}`}>{t}</span>
                    </li>
                  ))}
                </ol>
                {hasil.status !== "selesai" && (
                  <p className="mt-4 rounded-xl bg-latar px-4 py-3 text-xs text-tinta-lemah">
                    {hasil.antrean === 0
                      ? "Belum ada pesanan aktif sebelum kamu. Pesananmu berikutnya yang diproses."
                      : `Ada ${hasil.antrean} pesanan aktif sebelum kamu. Kode lacak ini dipakai untuk mengecek progres.`}
                  </p>
                )}
                {hasil.status !== "selesai" && hasil.estimasi_menit ? (
                  <p className="mt-2 text-xs text-tinta-lemah">
                    Perkiraan siap sekitar {hasil.estimasi_menit} menit setelah mulai diproses.
                  </p>
                ) : null}
                {(hasil.riwayat?.length ?? 0) > 0 && (
                  <details className="mt-4 text-xs text-tinta-lemah">
                    <summary className="cursor-pointer font-semibold text-utama">Lihat riwayat status</summary>
                    <ul className="mt-2 space-y-1">
                      {hasil.riwayat?.map((r, i) => (
                        <li key={i}>{r.status} - {r.dicatat_pada}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </Kartu>
            )}

            <Kartu>
              <h2 className="text-lg font-semibold">Rincian</h2>
              <ul className="mt-4 space-y-2 text-sm">
                {hasil.items.map((it, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span>{it.nama_menu}{it.nama_varian ? ` (${it.nama_varian})` : ""} x{it.jumlah}</span>
                    <span>{formatRupiah(it.subtotal)}</span>
                  </li>
                ))}
                <li className="flex justify-between border-t border-garis pt-2 font-semibold"><span>Total</span><span>{formatRupiah(hasil.total)}</span></li>
              </ul>
            </Kartu>

            <Tombol
              onClick={() => {
                try {
                  localStorage.setItem("jebew_pesan_lagi", JSON.stringify({
                    items: hasil.items.map((it) => ({ menu_id: it.menu_id, varian_id: it.varian_id, jumlah: it.jumlah })),
                    nama: "",
                  }));
                  window.location.href = "/";
                } catch {
                  setPesan("Browser tidak menyimpan data. Catat menu pesanan lalu pilih ulang di beranda.");
                }
              }}
              kelas="w-full"
            >
              Pesan menu yang sama lagi
            </Tombol>

            {hasil.status === "selesai" && (
              <Kartu>
                <h2 className="text-lg font-semibold">Penilaian singkat</h2>
                <form onSubmit={(e) => {
                  e.preventDefault();
                  const nilai = Number((new FormData(e.currentTarget).get("nilai") ?? 5));
                  const komentar = String(new FormData(e.currentTarget).get("komentar-survei") ?? "");
                  void fetch("/api/survei", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      kode_lacak: hasil.kode_lacak, whatsapp: waPelanggan,
                      nilai, komentar,
                    }),
                  }).then((r) => r.ok ? r.json() : Promise.reject(new Error("Gagal menyimpan penilaian")))
                    .then(() => { setPesan("Terima kasih atas penilaianmu."); })
                    .catch((err) => setPesan(err instanceof Error ? err.message : "Gagal menyimpan penilaian"));
                }} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="survei-nilai">Seberapa mudah memesan?</label>
                    <select id="survei-nilai" name="nilai" defaultValue={5}>
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} - {n >= 4 ? "Mudah" : n === 3 ? "Cukup" : "Sulit"}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="survei-komentar">Saran, opsional</label>
                    <input id="survei-komentar" name="komentar-survei" maxLength={300} placeholder="Apa yang bisa kami perbaiki?" />
                  </div>
                  <Tombol tipe="submit" kelas="w-full">Kirim penilaian</Tombol>
                </form>
              </Kartu>
            )}

            {waPelanggan.replace(/\D/g, "").length >= 8 && (
              <div className="flex flex-wrap gap-2 rounded-xl border border-garis p-3">
                <button type="button" onClick={() => {
                  void fetch(`/api/privasi?kode_lacak=${encodeURIComponent(hasil.kode_lacak)}&whatsapp=${encodeURIComponent(waPelanggan)}`)
                    .then((r) => r.ok ? r.blob() : Promise.reject(new Error("Gagal mengunduh data")))
                    .then((blob) => {
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url; a.download = "data-saya-jebew.json"; a.click();
                      URL.revokeObjectURL(url);
                    })
                    .catch((err) => setPesan(err instanceof Error ? err.message : "Gagal mengunduh data"));
                }} className="text-xs font-semibold text-utama hover:underline">Unduh data saya</button>
                <button type="button" onClick={() => {
                  if (!konfirmasiPrivasi) { setKonfirmasiPrivasi(true); setPesan("Klik sekali lagi untuk menganonimisasi data pesanan ini."); return; }
                  const alamat = `?konfirmasi=HAPUS&kode_lacak=${encodeURIComponent(hasil.kode_lacak)}&whatsapp=${encodeURIComponent(waPelanggan)}`;
                  void fetch(`/api/privasi${alamat}`, {
                    method: "DELETE", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ kode_lacak: hasil.kode_lacak, whatsapp: waPelanggan }),
                  })
                    .then((r) => r.ok ? r.json() : Promise.reject(new Error("Gagal menghapus data")))
                    .then(() => { setPesan("Data pelanggan berhasil dianonimisasi."); setKonfirmasiPrivasi(false); })
                    .catch((err) => setPesan(err instanceof Error ? err.message : "Gagal menghapus data"));
                }} className="text-xs font-semibold text-bahaya hover:underline">
                  {konfirmasiPrivasi ? "Yakin, anonimisasi sekarang" : "Anonimisasi data saya"}
                </button>
              </div>
            )}

            {member && (
              <Kartu>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-utama">Kartu member</p>
                    <p className="mt-1 font-judul text-xl font-semibold">{member.tingkat}</p>
                  </div>
                  <Badge warna="sukses">{member.poin} poin</Badge>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs text-tinta-lemah">
                  <p>Total belanja: {formatRupiah(member.total_belanja)}</p>
                  <p>Kode undangan: <span className="font-semibold text-tinta">{member.kode_undangan || "-"}</span></p>
                </div>
                {member.kode_undangan && (
                  <p className="mt-3 text-xs text-tinta-lemah">
                    Bagikan kode ini. Teman yang memesan mendapat diskon dan kamu mendapat tambahan poin.
                  </p>
                )}
              </Kartu>
            )}

            {hasil.status === "selesai" && (
              <Kartu>
                <h2 className="text-lg font-semibold">Bagaimana pesananmu?</h2>
                {ulasanTerkirim ? (
                  <p className="mt-3 text-sm text-sukses">Ulasan terkirim. Terima kasih sudah menunggu review dari admin.</p>
                ) : (
                  <form onSubmit={(e) => void kirimUlasan(e)} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="ulasan-rating">Rating</label>
                      <select id="ulasan-rating" value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} bintang</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="ulasan-komentar">Komentar</label>
                      <textarea id="ulasan-komentar" maxLength={500} value={komentar}
                        onChange={(e) => setKomentar(e.target.value)} placeholder="Ceritakan pengalamanmu" />
                    </div>
                    <div>
                      <label htmlFor="ulasan-foto">Foto, opsional, maksimal 300 KB</label>
                      <input id="ulasan-foto" type="file" accept="image/png,image/jpeg,image/webp"
                        className="text-xs" onChange={(e) => {
                          const berkas = e.target.files?.[0];
                          if (!berkas) return;
                          if (berkas.size > 300 * 1024) { setPesan("Foto maksimal 300 KB."); return; }
                          const pembaca = new FileReader();
                          pembaca.onload = () => setFotoUlasan(String(pembaca.result));
                          pembaca.readAsDataURL(berkas);
                        }} />
                    </div>
                    <Tombol tipe="submit" kelas="w-full">Kirim ulasan</Tombol>
                  </form>
                )}
              </Kartu>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
