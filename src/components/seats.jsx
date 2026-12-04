"use client";

import { Armchair, Ban, CheckCircle2, Clock, Info } from "lucide-react";
import { useState } from "react";
import { cn, formatTime } from "@/lib/utils";
import { Card, EmptyState, Modal, STATUS_META } from "@/components/ui";
import { useLibrary } from "@/context/LibraryContext";

const COLORS = {
  available: { back: "bg-ok-700", seat: "bg-ok-700/65", leg: "bg-ok-700" },
  occupied: { back: "bg-brand-700", seat: "bg-brand-700/65", leg: "bg-brand-700" },
  reserved: { back: "bg-warn-700", seat: "bg-warn-700/65", leg: "bg-warn-700" },
  closed: { back: "bg-ink-soft/80", seat: "bg-ink-soft/45", leg: "bg-ink-soft/80" },
};

const SIZES = {
  sm: { back: "h-6 w-10", seat: "h-4 w-11", legs: "w-8", leg: "h-1.5" },
  md: { back: "h-8 w-14", seat: "h-6 w-16", legs: "w-12", leg: "h-2" },
  lg: { back: "h-11 w-20", seat: "h-8 w-22", legs: "w-16", leg: "h-3" },
};

function Chair({ status, size = "md" }) {
  const c = COLORS[status];
  const s = SIZES[size];
  return (
    <div className="flex flex-col items-center saturate-150" aria-hidden="true">
      <div className={cn("rounded-xl", c.back, s.back)} />
      <div className={cn("-mt-1 rounded-lg", c.seat, s.seat)} />
      <div className={cn("flex justify-between", s.legs)}>
        <span className={cn("w-1.5 rounded-b", c.leg, s.leg)} />
        <span className={cn("w-1.5 rounded-b", c.leg, s.leg)} />
      </div>
    </div>
  );
}

const CARD = {
  available: "border-ok-700/50 bg-ok-700/[0.05] hover:border-ok-700",
  occupied: "border-brand-700/50 bg-brand-700/[0.05] hover:border-brand-700",
  reserved: "border-warn-700/50 bg-warn-700/[0.05] hover:border-warn-700",
  closed: "border-dashed border-ink-soft/45 bg-ink-soft/[0.04] hover:border-ink-soft/70",
};
const TEXT = {
  available: "text-ok-700",
  occupied: "text-brand-700",
  reserved: "text-warn-700",
  closed: "text-ink-soft",
};

export function SeatTile({ seat, selected, onSelect, large = false, disabled = false }) {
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
        CARD[seat.status],
        disabled && "cursor-not-allowed",
      )}
    >
      <Chair status={seat.status} size={large ? "lg" : "md"} />
      <span className="flex flex-col items-center gap-1">
        <span className={cn("leading-none font-semibold text-ink", large ? "text-2xl" : "text-base")}>Seat {seat.number}</span>
        <span className={cn("leading-none font-semibold tracking-wide uppercase", large ? "text-sm" : "text-xs", TEXT[seat.status])}>{label}</span>
      </span>
    </button>
  );
}

const ITEMS = [
  { label: "Available", dot: "bg-ok-700" },
  { label: "Occupied", dot: "bg-brand-700" },
  { label: "Reserved", dot: "bg-warn-700" },
];

export function SeatLegend({ large = false }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5" aria-label="Seat status legend">
      {ITEMS.map((l) => (
        <li key={l.label} className={cn("flex items-center gap-2 font-medium text-ink-soft", large ? "text-sm" : "text-[13px]")}>
          <span className={cn("rounded-full", large ? "h-3 w-3" : "h-2.5 w-2.5", l.dot)} aria-hidden="true" />
          {l.label}
        </li>
      ))}
    </ul>
  );
}

const ICONS = { available: CheckCircle2, occupied: Armchair, reserved: Clock, closed: Ban };
const THEME = {
  available: { panel: "border-ok-500/30 bg-gradient-to-br from-ok-50 to-surface", pill: "bg-ok-700 text-white", text: "Empty and free to sit." },
  occupied: { panel: "border-brand-500/30 bg-gradient-to-br from-brand-50 to-surface", pill: "bg-brand-700 text-white", text: "Someone is sitting here." },
  reserved: { panel: "border-warn-500/30 bg-gradient-to-br from-warn-50 to-surface", pill: "bg-warn-700 text-white", text: "Empty, but held for someone arriving shortly." },
  closed: { panel: "border-line-strong bg-gradient-to-br from-cream-200 to-surface", pill: "bg-ink-soft text-white", text: "The library is closed right now." },
};

function Row({ label, children }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-2">
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="text-right text-[15px] font-medium text-ink">{children}</dd>
    </div>
  );
}

export function SeatDetails({ seatId, onClose, admin = false }) {
  const { seatById, nowMs } = useLibrary();
  const seat = seatId ? seatById.get(seatId) : null;
  if (!seat) return null;

  const theme = THEME[seat.status];
  const Icon = ICONS[seat.status];
  const minutesLeft = seat.reservation ? Math.max(0, Math.ceil((Date.parse(seat.reservation.expiresAt) - nowMs) / 60000)) : null;

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Seat ${seat.number}`}
      description={seat.floor?.name}
      badge={<span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", theme.pill)}><Icon size={14} aria-hidden="true" />{STATUS_META[seat.status].label}</span>}
    >
      <p className="text-lg leading-snug font-semibold text-ink">{theme.text}</p>

      <dl className="mt-4 divide-y divide-line">
        {admin && <Row label="Sensor">{seat.sensor}</Row>}
        {admin && seat.reservation && <Row label="Held by">{seat.reservation.studentName}</Row>}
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

export function SeatMap({ seats, selectedId, onSelect, bare = false }) {
  const { floors } = useLibrary();

  if (seats.length === 0) {
    if (bare) return <div className="border-t border-line"><EmptyState icon={Armchair} title="No seats match these filters" description="Clear a filter or search term to see the seat layout again." /></div>;
    return (
      <Card>
        <EmptyState icon={Armchair} title="No seats match these filters" description="Clear a filter or search term to see the seat layout again." />
      </Card>
    );
  }

  const Wrapper = bare ? "div" : "div";
  return (
    <Wrapper className={bare ? "" : "space-y-6"}>
      {floors.map((floor) => {
        const floorSeats = seats.filter((s) => s.floorId === floor.id);
        if (floorSeats.length === 0) return null;
        const occupied = floorSeats.filter((s) => s.status === "occupied").length;
        const Block = bare ? "div" : Card;
        return (
          <Block key={floor.id} className={bare ? "border-t border-line" : undefined}>
            <div className={`flex items-center justify-between gap-2 px-5 py-4 ${bare ? "" : "border-b border-line"}`}>
              <h2 className="text-base font-semibold">{floor.name}</h2>
              <span className="text-[13px] text-muted">{occupied} of {floorSeats.length} occupied</span>
            </div>
            <div className={`grid grid-cols-2 gap-3 px-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 ${bare ? "pb-5" : "p-5"}`}>
              {floorSeats.map((seat) => (
                <SeatTile key={seat.id} seat={seat} selected={seat.id === selectedId} onSelect={onSelect} />
              ))}
            </div>
          </Block>
        );
      })}
    </Wrapper>
  );
}

function SeatGrid({ seats, selectedId, onSelect }) {
  return (
    <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {seats.map((seat) => (
        <SeatTile key={seat.id} seat={seat} selected={seat.id === selectedId} onSelect={onSelect} />
      ))}
    </div>
  );
}

function SeatLayoutCard({ seats, selectedId, onSelect }) {
  const { floors } = useLibrary();
  const groups = floors.slice(0, 1).map((floor) => ({ floor, seats: seats.filter((s) => s.floorId === floor.id) })).filter((g) => g.seats.length);

  if (groups.length === 0) {
    return <Card><EmptyState icon={Armchair} title="No seats match these filters" description="Clear the search or status filter to see the layout again." /></Card>;
  }

  return (
    <div className="space-y-6">
      {groups.map(({ floor, seats: floorSeats }) => (
        <Card key={floor.id}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold">{floor.name}</h2>
            <SeatLegend />
          </div>
          <SeatGrid seats={floorSeats} selectedId={selectedId} onSelect={onSelect} />
        </Card>
      ))}
    </div>
  );
}

export function LiveSeatLayout() {
  const { seatViews } = useLibrary();
  const [selectedId, setSelectedId] = useState(null);
  return (
    <>
      <SeatLayoutCard seats={seatViews} selectedId={selectedId} onSelect={(s) => setSelectedId(s.id)} />
      <SeatDetails seatId={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
}
