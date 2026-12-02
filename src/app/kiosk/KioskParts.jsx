"use client";

// Kiosk pieces: the reserve dialog with the barcode scanner, the confirmation, and full-screen messages.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Armchair, Camera, CheckCircle2, Clock, DoorClosed, Keyboard, WifiOff, X } from "lucide-react";
import { Bar, Button, Card, Modal, StatusBadge } from "@/components/ui";
import { useLibrary } from "@/context/LibraryContext";
import { CONFIG } from "@/config";
import { formatDuration, formatTime } from "@/lib/utils";

export function KioskReserveModal({ seatId, onClose, onReserved }) {
  const { seatById, reserveWithCard } = useLibrary();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [roll, setRoll] = useState("");
  const seat = seatId ? seatById.get(seatId) : null;
  if (!seat) return null;

  const hold = formatDuration(CONFIG.reservation.holdMinutes);
  const stillFree = seat.status === "available";

  const handleCardTap = async (scanned) => {
    setBusy(true);
    const result = await reserveWithCard(seat.id, scanned);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onReserved(result.reservation);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={`Seat ${seat.number}`}
      description={seat.floor?.name}
      badge={<StatusBadge status={seat.status} />}
    >
      {!stillFree ? (
        <p className="text-lg font-semibold text-ink">This seat is no longer available. Please choose another.</p>
      ) : error ? (
        <div role="alert">
          <p className="text-lg font-semibold text-brand-700">{error}</p>
          <Button className="mt-5" onClick={() => setError("")}>Try again</Button>
        </div>
      ) : (
        <>
          <p className="text-lg font-semibold text-ink">Reserve this seat for {hold}?</p>
          <p className="mt-1 text-[15px] text-muted">Sit down before the time runs out, or the seat is released.</p>
          <div className="mt-5">
            {busy ? (
              <p className="rounded-xl bg-cream-100 px-6 py-16 text-center text-lg font-semibold text-ink-soft">Checking your card…</p>
            ) : typing ? (
              <form
                className="rounded-xl bg-cream-100 px-6 py-8"
                onSubmit={(e) => { e.preventDefault(); if (roll.trim()) handleCardTap(roll); }}
              >
                <label htmlFor="roll" className="mb-2 block text-center text-sm font-medium text-ink-soft">Roll number (as printed on your ID card)</label>
                <div className="mx-auto flex max-w-sm gap-2">
                  <input id="roll" autoFocus inputMode="numeric" autoComplete="off" value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="e.g. 1024031118" className="h-12 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-lg tabular-nums" />
                  <Button type="submit" variant="primary" className="h-12" disabled={!roll.trim()}>Reserve seat</Button>
                </div>
              </form>
            ) : (
              <BarcodeScanner onScan={handleCardTap} />
            )}
            {!busy && (
              <>
                <p className="mt-3 text-center font-display text-xl font-medium">{typing ? "Type your roll number" : "Show your ID card barcode to the camera"}</p>
                <p className="mt-2 text-center">
                  <button type="button" onClick={() => { setTyping((t) => !t); setRoll(""); }} className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 underline-offset-4 hover:underline">
                    <Keyboard size={15} aria-hidden="true" />
                    {typing ? "Scan my card instead" : "No card? Type your roll number"}
                  </button>
                </p>
              </>
            )}
          </div>
        </>
      )}

    </Modal>
  );
}

const FORMATS = ["code_128", "code_39"];
const CAMERA = { video: { facingMode: { ideal: "environment" } }, audio: false };

/** Reads Code 128 / Code 39 ID card barcodes from the camera (BarcodeDetector, or ZXing as a fallback). */
function BarcodeScanner({ onScan }) {
  const videoRef = useRef(null);
  const onScanRef = useRef(onScan);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    onScanRef.current = onScan;
  });

  useEffect(() => {
    let stopped = false;
    let stream;
    let timer;
    let controls;

    const found = (text) => {
      if (stopped || !text) return;
      stopped = true;
      onScanRef.current(text.trim());
    };

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        return setProblem("The camera needs a secure (https) connection.");
      }
      try {
        const video = videoRef.current;
        if ("BarcodeDetector" in window) {
          stream = await navigator.mediaDevices.getUserMedia(CAMERA);
          if (stopped) return stream.getTracks().forEach((t) => t.stop());
          video.srcObject = stream;
          await video.play();
          const detector = new window.BarcodeDetector({ formats: FORMATS });
          const tick = async () => {
            if (stopped) return;
            try {
              const codes = await detector.detect(video);
              if (codes[0]?.rawValue) return found(codes[0].rawValue);
            } catch {}
            timer = setTimeout(tick, 150);
          };
          tick();
        } else {
          const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
          const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.CODE_39]]]);
          const reader = new BrowserMultiFormatReader(hints);
          const handle = await reader.decodeFromConstraints(CAMERA, video, (result) => result && found(result.getText()));
          if (stopped) handle.stop();
          else controls = handle;
        }
      } catch (error) {
        setProblem(error?.name === "NotAllowedError" ? "Camera access was blocked. Allow the camera for this page and try again." : "Couldn't start the camera on this device.");
      }
    }

    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      controls?.stop();
    };
  }, []);

  if (problem) {
    return (
      <div role="alert" className="flex flex-col items-center rounded-xl border border-line-strong bg-cream-100 px-6 py-8 text-center">
        <Camera size={40} aria-hidden="true" className="text-muted" />
        <p className="mt-3 text-base font-semibold text-ink">{problem}</p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl bg-black">
      <video ref={videoRef} muted playsInline aria-label="Camera view for scanning your ID card" className="aspect-[4/3] w-full object-cover" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[10%] top-1/2 h-[38%] -translate-y-1/2 rounded-lg border-2 border-white/80" />
    </div>
  );
}

export const CONFIRMATION_MS = 4000;

export function KioskConfirmation({ reservation: r, onClose }) {
  const { seatById } = useLibrary();
  if (!r) return null;
  const seat = seatById.get(r.seatId);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="status" aria-live="polite" onClick={onClose}>
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-surface text-center shadow-pop" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="Close message" className="absolute top-3 right-3 flex h-11 w-11 items-center justify-center rounded-lg bg-brand-600 text-white shadow-card hover:bg-brand-700">
          <X size={22} aria-hidden="true" />
        </button>
        <div className="px-8 pt-10 pb-8">
          <CheckCircle2 size={56} aria-hidden="true" className="mx-auto text-ok-700" />
          <h2 className="mt-5 font-display text-3xl font-medium">Seat {seat?.number} is yours</h2>
          <p className="mt-2 text-lg text-ink-soft">{r.studentName.split(" ")[0]}, please sit down within {formatDuration(r.durationMinutes)}.</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-warn-700/10 px-4 py-2 text-base font-semibold whitespace-nowrap text-warn-700">
            <Clock size={17} aria-hidden="true" />
            Held until {formatTime(r.expiresAt)}
          </p>
        </div>
        <div className="h-1.5 bg-cream-200" aria-hidden="true">
          <div className="h-full origin-left bg-ok-700" style={{ animation: `shrink ${CONFIRMATION_MS}ms linear forwards` }} />
        </div>
      </div>
    </div>
  );
}

export function KioskSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading seats">
      <Card>
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <Bar className="h-6 w-36" />
          <Bar className="hidden h-4 w-80 sm:block" />
        </div>
        <div className="grid grid-cols-2 gap-5 p-6 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex aspect-square flex-col items-center justify-center gap-3 rounded-xl border-2 border-line p-2">
              <Bar className="h-12 w-14" />
              <Bar className="h-4 w-16" />
              <Bar className="h-3 w-20" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

const MESSAGES = {
  offline: { icon: WifiOff, title: "Reservations are paused", text: "This kiosk can't reach the library system.", note: "Please ask the library desk for help." },
  error: { icon: AlertTriangle, title: "Something went wrong", text: "We couldn't load the seats.", note: "Please try again." },
  full: { icon: Armchair, title: "All seats are taken right now", text: "Please check back in a few minutes.", note: "This screen updates by itself." },
  closed: { icon: DoorClosed, title: "The library is closed", text: "Reservations open when the library opens.", note: "Reservations are paused until then." },
};

export function KioskMessage({ kind, onRetry, text: customText }) {
  const { icon: Icon, title, text: defaultText, note } = MESSAGES[kind];
  const text = customText ?? defaultText;
  return (
    <Card className={`flex flex-col items-center px-8 text-center ${kind === "full" ? "py-8" : "py-16"}`} role={kind === "full" ? "status" : "alert"}>
      <Icon size={kind === "full" ? 36 : 48} aria-hidden="true" className="text-muted" />
      <p className="mt-4 font-display text-3xl font-medium">{title}</p>
      <p className="mt-3 text-xl font-medium text-ink">{text}</p>
      {note && <p className="mt-1 text-base text-muted">{note}</p>}
      {kind === "error" && onRetry && <Button size="lg" variant="primary" className="mt-7" onClick={onRetry}>Try again</Button>}
    </Card>
  );
}
