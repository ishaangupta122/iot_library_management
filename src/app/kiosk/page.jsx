"use client";

import { useEffect, useState } from "react";
import { SeatFloors } from "@/components/seats";
import { useLibrary } from "@/context/LibraryContext";
import { CONFIG } from "@/config";
import { formatDuration } from "@/lib/utils";
import { CONFIRMATION_MS, KioskConfirmation, KioskMessage, KioskReserveModal, KioskSkeleton } from "./KioskParts";

const MODAL_IDLE_MS = 45_000;

export default function KioskApp() {
  const { libraryName, publicSeatViews: seatViews, publicSeatCounts: seatCounts, setClockRunning, feedStatus, retryFeed, libraryOpen, libraryHoursText } = useLibrary();
  const ready = feedStatus === "ready";
  const closed = ready && !libraryOpen;
  const [selectedId, setSelectedId] = useState(null);
  const [done, setDone] = useState(null);
  const hold = formatDuration(CONFIG.reservation.holdMinutes);

  useEffect(() => {
    setClockRunning(true);
    return () => setClockRunning(false);
  }, [setClockRunning]);

  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => setDone(null), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [done]);
  useEffect(() => {
    if (!ready || closed) setSelectedId(null);
  }, [ready, closed]);
  useEffect(() => {
    if (!selectedId) return undefined;
    const timer = setTimeout(() => setSelectedId(null), MODAL_IDLE_MS);
    return () => clearTimeout(timer);
  }, [selectedId]);

  return (
    <div
      className="tight-corners flex h-dvh touch-manipulation flex-col overflow-hidden select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <main className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col justify-center px-6 py-6 sm:px-10">
        <div className="mb-6 flex shrink-0 flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-4xl font-medium">Choose a seat</h1>
            <p className="mt-1.5 text-lg text-muted">Tap a free seat to reserve it for {hold}.</p>
          </div>
          {ready && !closed && <p className="font-display text-2xl font-medium"><span className="text-ok-700">{seatCounts.available}</span> <span className="text-lg font-normal text-muted">of {seatCounts.total} free</span></p>}
        </div>

        {feedStatus === "loading" && <KioskSkeleton />}
        {(feedStatus === "offline" || feedStatus === "error") && <KioskMessage kind={feedStatus} onRetry={retryFeed} />}
        {closed && <KioskMessage kind="closed" text={libraryHoursText.replace(/^Closed · o/, "O")} />}
        {ready && !closed && seatCounts.available === 0 && <div className="mb-6"><KioskMessage kind="full" /></div>}
        {ready && !closed && (
          <div className="min-h-0 overflow-y-auto">
            <SeatFloors seats={seatViews} large isDisabled={(seat) => seat.status !== "available"} onSelect={(s) => setSelectedId(s.id)} />
          </div>
        )}
      </main>
      <footer className="shrink-0 px-6 pb-5 text-center text-sm text-muted">{libraryName} · SmartLib</footer>

      {done && <KioskConfirmation reservation={done} onClose={() => setDone(null)} />}
      <KioskReserveModal key={selectedId} seatId={selectedId} onClose={() => setSelectedId(null)} onReserved={(reservation) => { setSelectedId(null); setDone(reservation); }} />
    </div>
  );
}
