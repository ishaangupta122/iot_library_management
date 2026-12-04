"use client";

import { AlertTriangle, WifiOff } from "lucide-react";
import { useMemo } from "react";
import { Button, Card, CardHeader, MessageCard, Pill, StatCard } from "@/components/ui";
import { LiveSeatLayout } from "@/components/seats";
import { ClosedNotice, LibraryHoursCard } from "@/components/hours";
import { useLibrary } from "@/context/LibraryContext";
import { BarsChart, ChartCard } from "@/components/charts";
import { CONFIG } from "@/config";
import { dailyOccupancy, historyRange, hourlyProfile, sessionsInRange, weekdayProfile } from "@/lib/analytics";
import { dateKeyOf, daysBetween, WEEKDAY_SHORT } from "@/lib/utils";

export default function StudentDashboard() {
  const { libraryName, seatCounts: c, feedStatus, retryFeed } = useLibrary();
  const ready = feedStatus === "ready";

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">{libraryName}</h1>
          <p className="mt-1.5 text-sm text-muted sm:text-base">Check which seats are free before you head over.</p>
        </div>
        <LibraryHoursCard />
      </header>

      <section aria-labelledby="live-title">
        <h2 id="live-title" className="mb-3 font-display text-xl font-medium">Seat availability</h2>
        {feedStatus === "loading" && <DashboardSkeleton />}
        {feedStatus === "offline" && (
          <MessageCard icon={WifiOff} title="Seat availability is unavailable" text="We can't reach the live seat data right now. Please check again in a moment." />
        )}
        {feedStatus === "error" && (
          <MessageCard icon={AlertTriangle} title="Something went wrong" text="We couldn't load seat availability. Please try again." action={<Button variant="primary" onClick={retryFeed}>Try again</Button>} />
        )}
        {ready && <ClosedNotice className="mb-4" />}
        {ready && (<>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div><StatCard label="Total seats" value={c.total} total={c.total} suffix="seats" tone="neutral" /></div>
          <StatCard label="Available" value={c.available} total={c.total} tone="ok" />
          <StatCard label="Occupied" value={c.occupied} total={c.total} tone="brand" />
          <StatCard label="Reserved" value={c.reserved} total={c.total} tone="warn" />
        </div>
        <div className="mt-5"><LiveSeatLayout /></div>
        </>)}
      </section>

      {feedStatus === "loading" && <TrendsSkeleton />}
      {ready && <UsageTrends />}
    </div>
  );
}

const TREND_DAYS = CONFIG.history.days;

function UsageTrends() {
  const { seatViews, occupancySessions, hoursHistory, nowMs } = useLibrary();
  const minute = Math.floor(nowMs / 60_000);

  const t = useMemo(() => {
    const today = dateKeyOf(nowMs);
    const range = historyRange(occupancySessions, today, TREND_DAYS);
    const base = { sessions: occupancySessions, seatCount: seatViews.length, hoursHistory, range, nowMs };
    const hourly = hourlyProfile(base);
    const byOcc = [...hourly].sort((a, b) => a.occupancy - b.occupancy);
    const daily = dailyOccupancy(base);
    const seen = new Set(daily.map((d) => WEEKDAY_SHORT[d.weekday]));
    const weekdays = weekdayProfile(daily).filter((d) => seen.has(d.label));
    const dayOrder = weekdays.map((d) => d.label);
    const byDay = [...weekdays].sort((a, b) => a.occupancy - b.occupancy);
    const inWeekOrder = (days) => [...days].sort((a, b) => dayOrder.indexOf(a.label) - dayOrder.indexOf(b.label));
    return {
      days: daysBetween(range.start, range.end) + 1,
      hasData: sessionsInRange(occupancySessions, range).length > 0,
      hourly,
      quiet: byOcc.slice(0, 3).sort((a, b) => a.hour - b.hour),
      peak: byOcc.slice(-3).sort((a, b) => a.hour - b.hour),
      quietDays: inWeekOrder(byDay.slice(0, 2)),
      peakDays: inWeekOrder(byDay.slice(-2)),
    };
  }, [seatViews.length, occupancySessions, hoursHistory, minute]);

  return (
    <section aria-labelledby="trends-title">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 id="trends-title" className="font-display text-xl font-medium">Best time to visit</h2>
        <Pill tone="warn">{t.days >= TREND_DAYS ? `Based on the last ${TREND_DAYS} days` : `Based on ${t.days} day${t.days === 1 ? "" : "s"} of data`}</Pill>
      </div>
      {!t.hasData ? (
        <Card className="px-5 py-8 text-center text-sm text-muted sm:px-6">Not enough data yet. Usage patterns appear here once seats have been used during opening hours.</Card>
      ) : (
      <div className="grid gap-6 lg:grid-cols-5">
        <ChartCard className="h-full lg:col-span-3" title="Typical occupancy by hour">
          <BarsChart data={t.hourly} bars={[{ key: "occupancy", name: "Typically occupied", color: "rgba(156, 48, 43, 0.24)" }]} unit="%" yMax={100} highlightMax highlightColor="#9c302b" height={220} />
        </ChartCard>

        <Card className="flex h-full flex-col lg:col-span-2">
          <CardHeader title="Quietest and busiest times" />
          <ul className="flex flex-1 flex-col px-5 pt-3 pb-3 sm:px-6">
            <TimeRow tone="ok" label="Quietest hours" items={t.quiet.map((h) => h.label)} />
            <TimeRow tone="brand" label="Busiest hours" items={t.peak.map((h) => h.label)} />
            <TimeRow tone="ok" label="Quietest days" items={t.quietDays.map((d) => d.label)} />
            <TimeRow tone="brand" label="Busiest days" items={t.peakDays.map((d) => d.label)} />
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
      <span className="text-right font-display text-xl font-medium text-ink">{items.join(", ")}</span>
    </li>
  );
}

const Bar = ({ className }) => <div className={`animate-pulse rounded-md bg-cream-300 ${className}`} />;

function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading seat availability" className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`rounded-2xl border border-line bg-surface p-5 shadow-card ${i === 0 ? "col-span-2 lg:col-span-1" : ""}`}>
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
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex aspect-square flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-line p-2">
              <Bar className="h-8 w-10" />
              <Bar className="h-3 w-12" />
              <Bar className="h-2.5 w-14" />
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
