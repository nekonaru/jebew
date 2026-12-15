"use client";

import { useState } from "react";
import { ambilJson } from "@/komponen/api-klien.ts";
import { Tombol } from "./ui.tsx";

type Ulasan = { rating: number; komentar: string; dibuat_pada: string; foto?: string };

function Bintang({ nilai }: { nilai: number }) {
  return (
    <span aria-label={`${nilai} dari 5 bintang`} className="text-sm text-aksen">
      {"★".repeat(nilai)}
      <span className="text-garis">{"★".repeat(5 - nilai)}</span>
    </span>
  );
}

/** Bagian ulasan publik di beranda, lengkap dengan formulir kirim ulasan. */
export default function UlasanPelanggan({ ulasan }: { ulasan: Ulasan[] }) {
  const [kode, setKode] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [rating, setRating] = useState(5);
  const [komentar, setKomentar] = useState("");
  const [foto, setFoto] = useState("");
  const [pesan, setPesan] = useState("");
  const [galat, setGalat] = useState(false);
  const [mengirim, setMengirim] = useState(false);

  function pilihFoto(berkas: File | undefined) {
    if (!berkas) { setFoto(""); return; }
    if (berkas.size > 300 * 1024) {
      setGalat(true); setPesan("Foto maksimal 300 KB.");
      return;
    }
    const pembaca = new FileReader();
    pembaca.onload = () => { setFoto(String(pembaca.result)); setPesan(""); setGalat(false); };
    pembaca.readAsDataURL(berkas);
  }

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    if (mengirim) return;
    setMengirim(true); setPesan(""); setGalat(false);
    try {
      await fetch("/api/ulasan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kode_lacak: kode.trim(), whatsapp: whatsapp.trim(), rating, komentar,
          foto: foto || undefined,
        }),
      }).then(ambilJson);
      setPesan("Terima kasih. Ulasanmu terkirim dan akan tampil setelah disetujui admin.");
      setKode(""); setKomentar(""); setFoto(""); setRating(5);
    } catch (err) {
      setGalat(true);
      setPesan(err instanceof Error ? err.message : "Ulasan gagal dikirim");
    } finally { setMengirim(false); }
  }

  return (
    <section id="ulasan" className="reveal scroll-mt-28 border-t border-garis">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="flex items-center gap-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-utama">Kata pelanggan</p>
          <span className="h-px flex-1 bg-garis" aria-hidden="true" />
        </div>
        <h2 className="mt-3 font-judul text-2xl font-semibold">Ulasan pengunjung</h2>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div>
            {ulasan.length > 0 ? (
              <ul className="grid gap-3 sm:grid-cols-2">
                {ulasan.slice(0, 6).map((u, i) => (
                  <li key={i} className="rounded-kartu border border-garis bg-permukaan p-4">
                    <Bintang nilai={u.rating} />
                    <p className="mt-2 text-sm text-tinta">
                      {u.komentar || "Pelanggan memberikan rating tanpa komentar."}
                    </p>
                    {u.foto && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={u.foto} alt="Foto dari pelanggan" className="mt-3 h-24 rounded-xl object-cover" />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-kartu border border-dashed border-garis bg-permukaan px-5 py-10 text-center text-sm text-tinta-lemah">
                Belum ada ulasan yang ditampilkan. Jadilah yang pertama menulis ulasan.
              </p>
            )}
          </div>

          <form onSubmit={(e) => void kirim(e)} className="rounded-kartu border border-garis bg-permukaan p-5 shadow-kartu">
            <h3 className="font-judul text-base font-semibold">Tulis ulasanmu</h3>
            <p className="mt-1 text-xs text-tinta-lemah">
              Masukkan kode lacak dan WhatsApp dari pesananmu. Ulasan tampil setelah disetujui admin.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ul-kode">Kode lacak</label>
                <input id="ul-kode" autoCapitalize="characters" autoCorrect="off" spellCheck={false} required minLength={4} maxLength={20} value={kode}
                  onChange={(e) => setKode(e.target.value.toUpperCase())} placeholder="A1B2C3D4" />
              </div>
              <div>
                <label htmlFor="ul-wa">Nomor WhatsApp</label>
                <input id="ul-wa" inputMode="tel" autoComplete="tel" required value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)} placeholder="08..." />
              </div>
            </div>
            <fieldset className="mt-3">
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-tinta-lemah">Penilaian</legend>
              <div className="flex flex-row-reverse justify-end gap-1" aria-label="Pilih bintang">
                {[5, 4, 3, 2, 1].map((n) => (
                  <label key={n}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-2xl leading-none text-aksen has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-aksen">
                    <input type="radio" name="rating-ulasan" value={n} className="visually-hidden"
                      checked={rating === n} onChange={() => setRating(n)} />
                    <span aria-hidden="true" className={n <= rating ? "" : "text-garis"}>★</span>
                    <span className="visually-hidden">{n} bintang</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-3">
              <label htmlFor="ul-komentar">Komentar, opsional</label>
              <textarea id="ul-komentar" rows={2} maxLength={500} value={komentar}
                onChange={(e) => setKomentar(e.target.value)} placeholder="Ceritakan pengalamanmu" />
            </div>
            <div className="mt-3">
              <label htmlFor="ul-foto" className="text-xs text-tinta-lemah">Foto, opsional, maksimal 300 KB</label>
              <input id="ul-foto" type="file" accept="image/png,image/jpeg,image/webp"
                className="mt-1 text-xs" onChange={(e) => pilihFoto(e.target.files?.[0])} />
              {foto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={foto} alt="Pratinjau foto ulasan" className="mt-2 h-20 rounded-lg object-cover" />
              )}
            </div>
            {pesan && (
              <p role="status" className={`mt-3 text-xs font-semibold ${galat ? "text-bahaya" : "text-sukses"}`}>
                {pesan}
              </p>
            )}
            <Tombol tipe="submit" nonaktif={mengirim} kelas="mt-4 w-full">
              {mengirim ? "Mengirim..." : "Kirim ulasan"}
            </Tombol>
          </form>
        </div>
      </div>
    </section>
  );
}
