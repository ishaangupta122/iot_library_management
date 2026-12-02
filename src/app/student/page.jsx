"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, LibraryBig, WifiOff } from "lucide-react";
import { Bar, Button, Card, CardHeader, MessageCard, Pill, StatCard } from "@/components/ui";
import { BarsChart, CHART_COLORS, ChartCard } from "@/components/charts";
import { LibraryHours } from "@/components/hours";
import { SeatDetails, SeatFloors } from "@/components/seats";
import { useLibrary } from "@/context/LibraryContext";
import { CONFIG } from "@/config";
import { busiest, dailyOccupancy, historyRange, hourlyProfile, sessionsInRange, weekdayProfile } from "@/lib/analytics";
import { dateKeyOf, daysBetween } from "@/lib/utils";

const TREND_DAYS = CONFIG.history.studentTrendDays;

export default function StudentPage() {
  const { libraryName, publicSeatViews, publicSeatCounts: c, feedStatus, retryFeed, libraryOpen, libraryHoursText, setClockRunning } = useLibrary();
  const [selectedId, setSelectedId] = useState(null);
  const ready = feedStatus === "ready";

  useEffect(() => {
    setClockRunning(true);
    return () => setClockRunning(false);
  }, [setClockRunning]);

  return (
    <div className="tight-corners flex min-h-screen flex-col">
      <header className="on-red sticky top-0 z-20 border-b border-brand-800 bg-brand-700 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/student" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface text-brand-700"><LibraryBig size={25} aria-hidden="true" /></span>
            <span>
              <span className="block font-display text-xl leading-tight font-semibold tracking-tight">SmartLib</span>
              <span className="hidden text-[11px] leading-tight tracking-wide text-white/85 uppercase sm:block">{libraryName}</span>
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">{libraryName}</h1>
            <p className="mt-1.5 text-sm text-muted sm:text-base">Check which seats are free before you head over.</p>
          </div>
          <LibraryHours variant="student" />
        </header>

        <section aria-labelledby="live-title">
          <h2 id="live-title" className="mb-3 font-display text-xl font-medium">Seat availability</h2>
          {feedStatus === "loading" && <SeatsSkeleton />}
          {feedStatus === "offline" && <MessageCard icon={WifiOff} title="Seat availability is unavailable" text="We can't reach the live seat data right now. Please check again in a moment." />}
          {feedStatus === "error" && <MessageCard icon={AlertTriangle} title="Something went wrong" text="We couldn't load seat availability. Please try again." action={<Button variant="primary" onClick={retryFeed}>Try again</Button>} />}
          {ready && (
            <>
              {!libraryOpen && (
                <p role="status" className="mb-4 rounded-xl border border-warn-100 bg-warn-50 px-4 py-3 text-sm font-medium text-warn-700">
                  {libraryHoursText}. Seats can be used and reserved when the library opens.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <StatCard label="Total seats" value={c.total} suffix="seats" />
                <StatCard label="Available" value={c.available} total={c.total} tone="ok" />
                <StatCard label="Occupied" value={c.occupied} total={c.total} tone="brand" />
                <StatCard label="Reserved" value={c.reserved} total={c.total} tone="warn" />
              </div>
              <div className="mt-5"><SeatFloors seats={publicSeatViews} onSelect={(s) => setSelectedId(s.id)} /></div>
              <SeatDetails seatId={selectedId} onClose={() => setSelectedId(null)} />
            </>
          )}
        </section>

        {feedStatus === "loading" && <TrendsSkeleton />}
        {ready && <BestTimeToVisit />}
      </main>
      <footer className="px-6 pt-12 pb-5 text-center text-sm text-muted">{libraryName} · SmartLib</footer>
    </div>
  );
}

/** Lowest `n` and highest `n` rows by occupancy, never the same row in both, each in its natural order. */
function quietAndBusy(rows, n, order) {
  const sorted = [...rows].sort((a, b) => a.occupancy - b.occupancy);
  const busy = sorted.filter((r) => r.occupancy > 0).slice(-n);
  const quiet = sorted.filter((r) => !busy.includes(r)).slice(0, n);
  const inOrder = (list) => [...list].sort((a, b) => order(a) - order(b)).map((r) => r.label);
  return { quiet: inOrder(quiet), busy: inOrder(busy) };
}

function BestTimeToVisit() {
  const { monitoredSeats, sessions, operatingHours, nowMs } = useLibrary();
  const minute = Math.floor(nowMs / 60_000);

  const t = useMemo(() => {
    const today = dateKeyOf(nowMs);
    const range = historyRange(sessions, today, TREND_DAYS);
    const base = { sessions, seatCount: monitoredSeats.length, operatingHours, range, nowMs };
    const hourly = hourlyProfile(base);
    const weekdays = weekdayProfile(dailyOccupancy(base));
    const dayOrder = (d) => (d.weekday + 6) % 7;
    return {
      days: daysBetween(range.start, range.end) + 1,
      hasData: sessionsInRange(sessions, range).length > 0 && busiest(hourly) !== null,
      hourly,
      hours: quietAndBusy(hourly, 3, (h) => h.hour),
      // Busiest/quietest days only make sense once there are at least two weekdays to compare.
      weekdays: weekdays.length >= 2 ? quietAndBusy(weekdays, 2, dayOrder) : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monitoredSeats.length, sessions, operatingHours, minute]);

  return (
    <section aria-labelledby="trends-title">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id="trends-title" className="font-display text-xl font-medium">Best time to visit</h2>
        {t.hasData && <Pill>{t.days >= TREND_DAYS ? `Based on the last ${TREND_DAYS} days` : `Based on ${t.days} day${t.days === 1 ? "" : "s"} of data`}</Pill>}
      </div>
      {!t.hasData ? (
        <Card className="px-5 py-8 text-center text-sm text-muted sm:px-6">Not enough data yet. Usage patterns appear here once seats have been used during opening hours.</Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <ChartCard className="h-full lg:col-span-3" title="Typical occupancy by hour">
            <BarsChart data={t.hourly} bars={[{ key: "occupancy", name: "Typically occupied", color: CHART_COLORS.brandSoft }]} unit="%" yMax={100} highlightMax height={220} />
          </ChartCard>
          <Card className="flex h-full flex-col lg:col-span-2">
            <CardHeader title="Quietest and busiest times" />
            <ul className="flex flex-1 flex-col px-5 pt-3 pb-3 sm:px-6">
              <TimeRow tone="ok" label="Quietest hours" items={t.hours.quiet} />
              <TimeRow tone="brand" label="Busiest hours" items={t.hours.busy} />
              {t.weekdays && <TimeRow tone="ok" label="Quietest days" items={t.weekdays.quiet} />}
              {t.weekdays && <TimeRow tone="brand" label="Busiest days" items={t.weekdays.busy} />}
            </ul>
          </Card>
        </div>
      )}
    </section>
  );
}

const DOT = { ok: "bg-ok-700", brand: "bg-brand-700" };

function TimeRow({ tone, label, items }) {
  return (
    <li className="flex flex-1 items-center justify-between gap-4 border-b border-line py-2 last:border-b-0">
      <span className="flex items-center gap-2.5 text-sm font-medium text-ink-soft"><span className={`h-2.5 w-2.5 rounded-full ${DOT[tone]}`} aria-hidden="true" />{label}</span>
      <span className="text-right font-display text-xl font-medium text-ink">{items.length ? items.join(", ") : "—"}</span>
    </li>
  );
}

function SeatsSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading seat availability" className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <Bar className="h-3.5 w-20" />
            <Bar className="mt-4 h-10 w-16" />
          </div>
        ))}
      </div>
      <Card>
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
          <Bar className="h-5 w-28" />
          <Bar className="hidden h-4 w-72 sm:block" />
        </div>
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex aspect-square flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-line p-2">
              <Bar className="h-8 w-10" />
              <Bar className="h-3 w-12" />
            </div>
          ))}
        </div>
      </Card>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

function TrendsSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="mb-3 flex items-center gap-3"><Bar className="h-6 w-40" /><Bar className="h-6 w-44 rounded-full" /></div>
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3"><Bar className="h-4 w-48" /><Bar className="mt-5 h-48 w-full" /></Card>
        <Card className="p-5 lg:col-span-2">
          <Bar className="h-4 w-52" />
          {Array.from({ length: 4 }, (_, i) => <div key={i} className="mt-5 flex justify-between"><Bar className="h-4 w-28" /><Bar className="h-5 w-32" /></div>)}
        </Card>
      </div>
    </div>
  );
}
