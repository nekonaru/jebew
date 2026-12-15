"use client";

import { useMemo, useState } from "react";
import { daftarJam, wibSekarang } from "@/lib/jadwal.ts";

type Slot = { id: number; tanggal: string; jam: string; kuota: number; dipakai: number };

type Props = {
  tanggal: string;
  onTanggal: (tanggal: string) => void;
  jam: string;
  onJam: (jam: string) => void;
  slotId: string;
  onSlot: (slotId: string) => void;
  slot: Slot[];
  libur: string[];
  buka: string;
  tutup: string;
  rentang?: { buka: string; tutup: string }[];
  tersedia: boolean;
  galat?: string;
};

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function keMenit(jam: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) return 0;
  return Number(jam.slice(0, 2)) * 60 + Number(jam.slice(3, 5));
}

function keJam(menit: number): string {
  return `${String(Math.floor(menit / 60) % 24).padStart(2, "0")}:${String(menit % 60).padStart(2, "0")}`;
}

function formatTanggal(tanggal: string): string {
  const t = new Date(`${tanggal}T00:00:00Z`);
  if (Number.isNaN(t.getTime())) return tanggal;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  }).format(t);
}

/** Kalender WIB dengan pilihan jam yang hanya muncul saat pre-order buka. */
export default function PemilihWaktu({
  tanggal, onTanggal, jam, onJam, slotId, onSlot, slot, libur, buka, tutup, rentang, tersedia, galat,
}: Props) {
  const sekarang = wibSekarang();
  const [bulan, setBulan] = useState((tanggal || sekarang.tanggal).slice(0, 7));

  const setLibur = useMemo(() => new Set(libur.map((t) => String(t).slice(0, 10))), [libur]);

  const grid = useMemo(() => {
    const [tahun, bulanAngka] = bulan.split("-").map(Number);
    const kosong = new Date(Date.UTC(tahun, bulanAngka - 1, 1)).getUTCDay();
    const jumlah = new Date(Date.UTC(tahun, bulanAngka, 0)).getUTCDate();
    const sel = [...Array(kosong).fill(""), ...Array.from({ length: jumlah }, (_, i) =>
      `${bulan}-${String(i + 1).padStart(2, "0")}`)];
    return sel;
  }, [bulan]);

  const jamOptions = useMemo(() => {
    const sumber = rentang && rentang.length > 0 ? rentang : [{ buka, tutup }];
    const semua = sumber.flatMap((r) => daftarJam(r.buka, r.tutup));
    return [...new Set(semua)].sort((a, b) => keMenit(a) - keMenit(b));
  }, [buka, tutup, rentang]);

  function gesihBulan(selisih: number) {
    const [tahun, bulanAngka] = bulan.split("-").map(Number);
    const berikut = new Date(Date.UTC(tahun, bulanAngka - 1 + selisih, 1));
    setBulan(berikut.toISOString().slice(0, 7));
  }

  if (!tersedia) {
    return (
      <div id="p-waktu-status" tabIndex={-1} role="status"
        className="rounded-xl border border-aksen/40 bg-aksen/10 px-4 py-3">
        <p className="text-xs font-semibold text-utama">Pre-order sedang ditutup</p>
        <p className="mt-1 text-[11px] text-tinta-lemah">
          Opsi waktu hanya muncul saat pre-order dibuka pukul {buka} sampai {tutup} WIB.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-garis bg-permukaan p-3">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => gesihBulan(-1)}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-garis text-tinta transition hover:bg-latar sm:h-8 sm:w-8"
            aria-label="Bulan sebelumnya">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2">
              <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-tinta">{bulan}</p>
          <button type="button" onClick={() => gesihBulan(1)}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-garis text-tinta transition hover:bg-latar sm:h-8 sm:w-8"
            aria-label="Bulan berikutnya">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2">
              <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-tinta-lemah">
          {HARI.map((h) => <span key={h}>{h}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {grid.map((tanggalItem, i) => {
            if (!tanggalItem) return <span key={i} />;
            const lampau = tanggalItem < sekarang.tanggal;
            const tanggalLibur = setLibur.has(tanggalItem);
            const dipilih = tanggalItem === tanggal;
            const adaSlot = slot.some((s) => s.tanggal === tanggalItem && s.kuota > s.dipakai);
            return (
              <button key={tanggalItem} type="button"
                disabled={lampau || tanggalLibur}
                aria-pressed={dipilih}
                aria-label={`Tanggal ${formatTanggal(tanggalItem)}${tanggalLibur ? ", hari libur" : lampau ? ", sudah lewat" : ""}`}
                onClick={() => { onTanggal(tanggalItem); onJam(""); onSlot(""); }}
                className={`relative flex h-11 items-center justify-center rounded-lg text-xs font-semibold transition sm:h-9 ${
                  dipilih ? "bg-utama text-white" : "text-tinta hover:bg-latar disabled:text-stone-400"
                } ${tanggalLibur ? "line-through" : ""}`}>
                {Number(tanggalItem.slice(8))}
                {adaSlot && !dipilih && (
                  <span className="absolute bottom-1 h-1 w-1 rounded-full bg-sukses" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {tanggal && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-tinta-lemah">
              Jam ambil, {formatTanggal(tanggal)}
            </p>
            <span className="rounded-full bg-latar px-2 py-0.5 text-[10px] font-semibold text-tinta-lemah">
              {jam || "Belum dipilih"}
            </span>
          </div>
          <p className="mt-1 text-[10px] text-tinta-lemah">Gulir daftar untuk memilih jam.</p>
          <div id="p-jam-scroll" role="group" aria-label="Pilih jam ambil" tabIndex={-1}
            className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-garis bg-permukaan p-1 snap-y">
            {jamOptions.map((opsi) => {
              const lewat = tanggal === sekarang.tanggal && keMenit(opsi) <= sekarang.menit;
              const slotJam = slot.find((s) => s.tanggal === tanggal && s.jam === opsi && s.kuota > s.dipakai);
              const dipilih = opsi === jam;
              return (
                <button key={opsi} type="button" disabled={lewat}
                  aria-pressed={dipilih}
                  onClick={() => { onJam(opsi); onSlot(slotJam ? String(slotJam.id) : ""); }}
                  className={`flex w-full snap-start items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition ${
                    dipilih ? "bg-sukses-terang text-sukses" : "text-tinta hover:bg-latar disabled:text-stone-400"
                  }`}>
                  <span>{opsi} WIB</span>
                  {slotJam && (
                    <span className="text-[10px] font-normal text-tinta-lemah">sisa {slotJam.kuota - slotJam.dipakai}</span>
                  )}
                  {dipilih && (
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2">
                      <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[10px] text-tinta-lemah">
            Tersedia jam {buka} sampai {tutup} WIB.
          </p>
          {galat && <p className="mt-1 text-xs text-bahaya">{galat}</p>}
        </div>
      )}
    </div>
  );
}
