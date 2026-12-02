"use client";

import { Armchair, Ban, CheckCircle2, Clock, Info, WifiOff } from "lucide-react";
import { Card, EmptyState, Modal, STATUS_META } from "@/components/ui";
import { useLibrary } from "@/context/LibraryContext";
import { cn, formatTime } from "@/lib/utils";

const COLOR = {
  available: { chair: "bg-ok-700", text: "text-ok-700", card: "border-ok-700/50 bg-ok-700/[0.05] hover:border-ok-700" },
  occupied: { chair: "bg-brand-700", text: "text-brand-700", card: "border-brand-700/50 bg-brand-700/[0.05] hover:border-brand-700" },
  reserved: { chair: "bg-warn-700", text: "text-warn-700", card: "border-warn-700/50 bg-warn-700/[0.05] hover:border-warn-700" },
  unavailable: { chair: "bg-ink-soft/80", text: "text-ink-soft", card: "border-dashed border-ink-soft/45 bg-ink-soft/[0.04] hover:border-ink-soft/70" },
};
COLOR.closed = COLOR.unavailable;

const CHAIR_SIZE = {
  md: { back: "h-8 w-14", seat: "h-6 w-16", legs: "w-12", leg: "h-2" },
  lg: { back: "h-11 w-20", seat: "h-8 w-[5.5rem]", legs: "w-16", leg: "h-3" },
};

function Chair({ status, size }) {
  const c = COLOR[status].chair;
  const s = CHAIR_SIZE[size];
  return (
    <div className="flex flex-col items-center saturate-150" aria-hidden="true">
      <div className={cn("rounded-xl", c, s.back)} />
      <div className={cn("-mt-1 rounded-lg opacity-65", c, s.seat)} />
      <div className={cn("flex justify-between", s.legs)}>
        <span className={cn("w-1.5 rounded-b", c, s.leg)} />
        <span className={cn("w-1.5 rounded-b", c, s.leg)} />
      </div>
    </div>
  );
}

function SeatTile({ seat, onSelect, large, disabled }) {
  const label = STATUS_META[seat.status].label;
  return (
    <button
      type="button"
      onClick={() => !disabled && onSelect(seat)}
      aria-disabled={disabled || undefined}
      aria-label={`Seat ${seat.number}, ${label}. ${seat.reason}`}
      className={cn(
        "seat-card relative flex aspect-square w-full flex-col items-center justify-center rounded-xl border-2 p-2 text-center transition-colors",
        large ? "gap-4 rounded-2xl p-4" : "gap-3",
        COLOR[seat.status].card,
        disabled && "cursor-not-allowed",
      )}
    >
      {seat.sensorState.state === "offline" && <WifiOff size={12} aria-label="Sensor offline" className="absolute top-2 right-2 text-muted" />}
      <Chair status={seat.status} size={large ? "lg" : "md"} />
      <span className="flex flex-col items-center gap-1">
        <span className={cn("leading-none font-semibold text-ink", large ? "text-2xl" : "text-base")}>Seat {seat.number}</span>
        <span className={cn("leading-none font-semibold tracking-wide uppercase", large ? "text-sm" : "text-xs", COLOR[seat.status].text)}>{label}</span>
      </span>
    </button>
  );
}

function SeatLegend({ large }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5" aria-label="Seat status legend">
      {["available", "occupied", "reserved"].map((s) => (
        <li key={s} className={cn("flex items-center gap-2 font-medium text-ink-soft", large ? "text-sm" : "text-[13px]")}>
          <span className={cn("rounded-full", large ? "h-3 w-3" : "h-2.5 w-2.5", COLOR[s].chair)} aria-hidden="true" />
          {STATUS_META[s].label}
        </li>
      ))}
    </ul>
  );
}

/**
 * One card per floor with its seat tiles.
 * `large` is the kiosk look; `showCount` shows "n of m occupied" instead of the legend (admin);
 * `isDisabled(seat)` greys out seats that can't be picked.
 */
export function SeatFloors({ seats, onSelect, large = false, showCount = false, isDisabled }) {
  const { floors } = useLibrary();
  const groups = floors.map((floor) => ({ floor, seats: seats.filter((s) => s.floorId === floor.id) })).filter((g) => g.seats.length);
  if (!groups.length) return <Card><EmptyState icon={Armchair} title="No seats match these filters" description="Clear a filter or search term to see the seat layout again." /></Card>;

  return (
    <div className="space-y-6">
      {groups.map(({ floor, seats: floorSeats }) => (
        <Card key={floor.id}>
          <div className={cn("flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-line", large ? "px-6 py-4" : "px-5 py-4")}>
            <h2 className={cn("font-semibold", large ? "text-lg" : "text-base")}>{floor.name}</h2>
            {showCount ? <span className="text-[13px] text-muted">{floorSeats.filter((s) => s.status === "occupied").length} of {floorSeats.length} occupied</span> : <SeatLegend large={large} />}
          </div>
          <div className={cn("grid grid-cols-2", large ? "gap-5 p-6 sm:grid-cols-4" : "gap-3 p-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6")}>
            {floorSeats.map((seat) => <SeatTile key={seat.id} seat={seat} large={large} disabled={isDisabled?.(seat)} onSelect={onSelect} />)}
          </div>
        </Card>
      ))}
    </div>
  );
}

const ICONS = { available: CheckCircle2, occupied: Armchair, reserved: Clock, unavailable: Ban, closed: Ban };
const DETAIL = {
  available: { pill: "bg-ok-700 text-white", text: "Empty and free to sit." },
  occupied: { pill: "bg-brand-700 text-white", text: "Someone is sitting here." },
  reserved: { pill: "bg-warn-700 text-white", text: "Empty, but held for someone arriving shortly." },
  unavailable: { pill: "bg-ink-soft text-white", text: "Status can't be confirmed right now." },
  closed: { pill: "bg-ink-soft text-white", text: "The library is closed right now." },
};
const SENSOR_DOT = { ok: "bg-ok-500", offline: "bg-brand-600", none: "bg-muted/60" };

function Row({ label, children }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-2">
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="text-right text-[15px] font-medium text-ink">{children}</dd>
    </div>
  );
}

/** Seat popup. Admins also see the sensor and who holds the seat. */
export function SeatDetails({ seatId, onClose, admin = false }) {
  const { seatById, publicSeatViews, nowMs } = useLibrary();
  const seat = !seatId ? null : admin ? seatById.get(seatId) : publicSeatViews.find((s) => s.id === seatId);
  if (!seat) return null;

  const Icon = ICONS[seat.status];
  const minutesLeft = seat.reservation ? Math.max(0, Math.ceil((Date.parse(seat.reservation.expiresAt) - nowMs) / 60000)) : null;

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Seat ${seat.number}`}
      description={seat.floor?.name}
      badge={<span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", DETAIL[seat.status].pill)}><Icon size={14} aria-hidden="true" />{STATUS_META[seat.status].label}</span>}
    >
      <p className="text-lg leading-snug font-semibold text-ink">{DETAIL[seat.status].text}</p>
      <dl className="mt-4 divide-y divide-line">
        {admin && (
          <Row label="Sensor">
            <span className="inline-flex items-center gap-2">
              <span className={cn("h-2.5 w-2.5 rounded-full", SENSOR_DOT[seat.sensorState.state])} aria-hidden="true" />
              {seat.sensor ? `${seat.sensor} · ${seat.sensorState.label}` : seat.sensorState.label}
            </span>
          </Row>
        )}
        {admin && seat.reservation?.studentName && <Row label="Held by">{seat.reservation.studentName}</Row>}
        {seat.reservation && (
          <Row label="Held until">
            <span className="inline-flex flex-wrap items-center justify-end gap-2.5">
              {formatTime(seat.reservation.expiresAt)}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-100 px-2.5 py-0.5 text-xs font-semibold text-warn-700"><Clock size={13} aria-hidden="true" />{minutesLeft} min left</span>
            </span>
          </Row>
        )}
      </dl>
      {!admin && (
        <p className="mt-7 flex items-center gap-2.5 rounded-xl border border-warn-100 bg-warn-50 px-4 py-3 text-[13px] leading-snug font-medium text-warn-700">
          <Info size={16} aria-hidden="true" className="shrink-0" />
          Seats can only be reserved at the library kiosk.
        </p>
      )}
    </Modal>
  );
}
