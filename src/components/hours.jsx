"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Popover } from "@/components/ui";
import { clock, cn, formatDate, formatTime, is24h, libraryStatus, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOf } from "@/lib/utils";
import { useLibrary } from "@/context/LibraryContext";

const WEEK = [0, 1, 2, 3, 4, 5, 6];
const hoursText = (h) => (!h || h.closed ? "Closed" : is24h(h) ? "Open 24 hours" : `${clock(h.open)} – ${clock(h.close)}`);

function HoursPopover({ hours, nowMs, status, showDate = false, className }) {
  const today = weekdayOf(nowMs);
  return (
    <Popover
      label="Opening hours"
      width="w-72"
      trigger={({ open, toggle, props }) => (
        <button type="button" onClick={toggle} {...props} className={cn("inline-flex items-center gap-1 font-medium text-ink underline-offset-4 hover:underline", className)}>
          Hours <ChevronDown size={15} aria-hidden="true" className={cn("transition-transform", open && "rotate-180")} />
        </button>
      )}
    >
      <div className="p-4 text-left">
        {showDate && (
          <div className="mb-3 border-b border-line pb-3">
            <p className="text-sm font-semibold text-ink">{WEEKDAY_SHORT[today]}, {formatDate(nowMs)}</p>
            {status && <p className="text-sm text-muted">{status.text}</p>}
          </div>
        )}
        <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Opening hours</p>
        <dl className="space-y-1.5">
          {WEEK.map((day) => {
            const h = hours.find((x) => x.day === day);
            return (
              <div key={day} className={cn("flex justify-between gap-4 text-sm", day === today ? "font-semibold text-ink" : "text-ink-soft")}>
                <dt>{WEEKDAY_LONG[day]}{day === today && <span className="ml-1.5 text-xs font-medium text-muted">(today)</span>}</dt>
                <dd className="tabular-nums">{hoursText(h)}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    </Popover>
  );
}

export function LibraryClock() {
  const { operatingHours } = useLibrary();
  const [ms, setMs] = useState(null);
  useEffect(() => {
    setMs(Date.now());
    const id = setInterval(() => setMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  if (ms === null) return null;
  const status = libraryStatus(operatingHours, ms);
  return (
    <div className="flex h-10 shrink-0 items-center divide-x divide-line-strong rounded-lg border border-line-strong bg-cream-100 text-sm font-medium text-ink" title={status.text}>
      <span className={cn("flex items-center gap-2 px-3", status.open ? "text-ok-700" : "text-warn-700")}>
        <span className={cn("h-2 w-2 rounded-full", status.open ? "bg-ok-500" : "bg-warn-500")} aria-hidden="true" />
        {status.open ? "Open" : "Closed"}
      </span>
      <span className="hidden px-3 tabular-nums sm:inline">{formatTime(ms)}</span>
      <span className="hidden px-1.5 md:flex"><HoursPopover hours={operatingHours} nowMs={ms} status={status} showDate className="rounded-md px-1.5 py-1 hover:bg-cream-200 hover:no-underline" /></span>
    </div>
  );
}

export function LibraryHoursCard() {
  const { operatingHours } = useLibrary();
  const [ms, setMs] = useState(null);
  useEffect(() => {
    setMs(Date.now());
    const id = setInterval(() => setMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  if (ms === null) return <div className="h-17 sm:w-64" aria-hidden="true" />;

  const today = weekdayOf(ms);
  const status = libraryStatus(operatingHours, ms);
  const rest = status.text.replace(/^(Open now|Closed) · /, "");
  const detail = rest.charAt(0).toUpperCase() + rest.slice(1);

  return (
    <div className="flex flex-col gap-3 sm:items-end lg:flex-row-reverse lg:gap-4">
      <div className="sm:text-right">
        <p className="font-display text-3xl font-medium tracking-tight tabular-nums text-ink sm:text-4xl">{formatTime(ms)}</p>
        <p className="mt-0.5 text-sm text-muted">{WEEKDAY_SHORT[today]}, {formatDate(ms)}</p>
      </div>
      <div className="flex h-10 w-fit items-center divide-x divide-line-strong rounded-lg border border-line-strong bg-cream-100 text-sm font-medium text-ink">
        <span className={cn("flex items-center gap-2 px-3", status.open ? "text-ok-700" : "text-warn-700")}>
          <span className={cn("h-2 w-2 rounded-full", status.open ? "bg-ok-500" : "bg-warn-500")} aria-hidden="true" />
          {status.open ? "Open" : "Closed"}
        </span>
        <span className="whitespace-nowrap px-3 text-ink-soft">{detail}</span>
        <span className="flex px-1.5"><HoursPopover hours={operatingHours} nowMs={ms} className="rounded-md px-1.5 py-1 hover:bg-cream-200 hover:no-underline" /></span>
      </div>
    </div>
  );
}

export function ClosedNotice({ className }) {
  const { libraryOpen, libraryHoursText, feedStatus } = useLibrary();
  if (libraryOpen || feedStatus !== "ready") return null;
  return (
    <p role="status" className={cn("rounded-xl border border-warn-100 bg-warn-50 px-4 py-3 text-sm font-medium text-warn-700", className)}>
      {libraryHoursText}. Seats can be used and reserved when the library opens.
    </p>
  );
}
