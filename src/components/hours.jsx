"use client";

import { ChevronDown } from "lucide-react";
import { Popover } from "@/components/ui";
import { useLibrary } from "@/context/LibraryContext";
import { useNow } from "@/lib/hooks";
import { cn, formatDate, formatTime, hoursText, libraryStatus, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOf } from "@/lib/utils";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

function HoursPopover({ hours, nowMs, status }) {
  const today = weekdayOf(nowMs);
  return (
    <Popover
      label="Opening hours"
      width="w-72"
      trigger={({ open, toggle, props }) => (
        <button type="button" onClick={toggle} {...props} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-ink hover:bg-cream-200">
          Hours <ChevronDown size={15} aria-hidden="true" className={cn("transition-transform", open && "rotate-180")} />
        </button>
      )}
    >
      <div className="p-4 text-left">
        {status && (
          <div className="mb-3 border-b border-line pb-3">
            <p className="text-sm font-semibold text-ink">{WEEKDAY_SHORT[today]}, {formatDate(nowMs)}</p>
            <p className="text-sm text-muted">{status.text}</p>
          </div>
        )}
        <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Opening hours</p>
        <dl className="space-y-1.5">
          {WEEK.map((day) => (
            <div key={day} className={cn("flex justify-between gap-4 text-sm", day === today ? "font-semibold text-ink" : "text-ink-soft")}>
              <dt>{WEEKDAY_LONG[day]}{day === today && <span className="ml-1.5 text-xs font-medium text-muted">(today)</span>}</dt>
              <dd className="tabular-nums">{hoursText(hours.find((x) => x.day === day))}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Popover>
  );
}

/**
 * "Open · closes 10 PM · Hours ▾" pill, from the real clock.
 * variant "admin" shows the time instead of the detail text; "student" adds a big clock beside it.
 */
export function LibraryHours({ variant }) {
  const { operatingHours } = useLibrary();
  const ms = useNow();
  if (ms === null) return variant === "student" ? <div className="h-[68px] sm:w-64" aria-hidden="true" /> : null;

  const status = libraryStatus(operatingHours, ms);
  const rest = status.text.replace(/^(Open now|Closed) · /, "");
  const pill = (
    <div className="flex h-10 w-fit shrink-0 items-center divide-x divide-line-strong rounded-lg border border-line-strong bg-cream-100 text-sm font-medium text-ink" title={status.text}>
      <span className={cn("flex items-center gap-2 px-3", status.open ? "text-ok-700" : "text-warn-700")}>
        <span className={cn("h-2 w-2 rounded-full", status.open ? "bg-ok-500" : "bg-warn-500")} aria-hidden="true" />
        {status.open ? "Open" : "Closed"}
      </span>
      {variant === "admin" ? (
        <span className="hidden px-3 tabular-nums sm:inline">{formatTime(ms)}</span>
      ) : (
        <span className="px-3 whitespace-nowrap text-ink-soft">{rest.charAt(0).toUpperCase() + rest.slice(1)}</span>
      )}
      <span className={cn("px-1.5", variant === "admin" ? "hidden md:flex" : "flex")}>
        <HoursPopover hours={operatingHours} nowMs={ms} status={variant === "admin" ? status : null} />
      </span>
    </div>
  );
  if (variant !== "student") return pill;

  return (
    <div className="flex flex-col gap-3 sm:items-end lg:flex-row-reverse lg:gap-4">
      <div className="sm:text-right">
        <p className="font-display text-3xl font-medium tracking-tight text-ink tabular-nums sm:text-4xl">{formatTime(ms)}</p>
        <p className="mt-0.5 text-sm text-muted">{WEEKDAY_SHORT[weekdayOf(ms)]}, {formatDate(ms)}</p>
      </div>
      {pill}
    </div>
  );
}

/** "Closed · opens …" notice shown above the seats while the library is closed. */
export function ClosedNotice({ className }) {
  const { libraryOpen, libraryHoursText, feedStatus } = useLibrary();
  if (libraryOpen || feedStatus !== "ready") return null;
  return (
    <p role="status" className={cn("rounded-xl border border-warn-100 bg-warn-50 px-4 py-3 text-sm font-medium text-warn-700", className)}>
      {libraryHoursText}. Seats can be used and reserved when the library opens.
    </p>
  );
}
