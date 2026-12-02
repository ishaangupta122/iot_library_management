"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { Button, Card, CardBody, CardHeader, EmptyState, PageHeader, StatCard, STATUS_META, StatusBadge } from "@/components/ui";
import { CHART_COLORS, ChartCard, TrendChart } from "@/components/charts";
import { ClosedNotice } from "@/components/hours";
import { useAuth } from "@/context/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { historyRange, hourlyProfile } from "@/lib/analytics";
import { addDays, cn, dateKeyOf, formatTime, hourOfDay, relativeTime, shortId } from "@/lib/utils";

const BAR = { occupied: "bg-brand-600", reserved: "bg-warn-500", available: "bg-ok-500", unavailable: "bg-line-strong", closed: "bg-ink-soft/45" };
const ORDER = ["occupied", "reserved", "available", "unavailable", "closed"];
// Shown in the legend only when some seat is in that state.
const OPTIONAL = ["unavailable", "closed"];

/** Today's hourly occupancy next to a typical day (the earlier days we have data for, up to 30). */
function useTodayTrend() {
  const { sessions, monitoredSeats, operatingHours, nowMs } = useLibrary();
  return useMemo(() => {
    const today = dateKeyOf(nowMs);
    const base = { sessions, seatCount: monitoredSeats.length, operatingHours, nowMs };
    const todayRows = hourlyProfile({ ...base, range: { start: today, end: today } });
    // Start the "typical" window at the first recorded day, so days before the recorder ran don't drag it down.
    const history = historyRange(sessions.filter((s) => dateKeyOf(Date.parse(s.startedAt)) < today), addDays(today, -1), 30);
    const hasHistory = history.start <= history.end && sessions.some((s) => dateKeyOf(Date.parse(s.startedAt)) < today);
    const typical = hasHistory ? hourlyProfile({ ...base, range: history }) : [];
    const currentHour = hourOfDay(nowMs);
    const hours = [...new Set([...typical, ...todayRows].map((r) => r.hour))].sort((a, b) => a - b);
    const rows = hours.map((hour) => {
      const t = typical.find((r) => r.hour === hour);
      const d = todayRows.find((r) => r.hour === hour);
      return { label: (t ?? d).label, typical: t ? Math.round(t.occupancy) : null, today: d && hour <= currentHour ? Math.round(d.occupancy) : null };
    });
    const hasToday = sessions.some((s) => dateKeyOf(Date.parse(s.startedAt)) === today || !s.endedAt);
    return { rows, empty: !hasHistory && !hasToday, hasHistory };
  }, [sessions, monitoredSeats.length, operatingHours, nowMs]);
}

export default function OverviewPage() {
  const { libraryName, seatCounts, reservationViews, monitoredSeats, now } = useLibrary();
  const { user } = useAuth();
  const trend = useTodayTrend();
  const sensorsOnline = monitoredSeats.filter((s) => s.sensorState.state === "ok").length;
  const activeReservations = reservationViews.filter((r) => r.status === "active").length;
  const recent = reservationViews.slice(0, 6);

  return (
    <>
      <PageHeader title={`Welcome back, ${(user?.name ?? "").split(" ")[0]}`} description={libraryName} />
      <ClosedNotice className="mb-4" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Available" value={seatCounts.available} total={seatCounts.total} tone="ok" />
        <StatCard label="Occupancy rate" value={seatCounts.occupancyRate == null ? null : `${seatCounts.occupancyRate}%`} suffix="of seats in use" />
        <StatCard label="Active reservations" value={activeReservations} suffix="holds now" tone="warn" />
        <StatCard label="Sensors online" value={sensorsOnline} total={monitoredSeats.length} tone={sensorsOnline === monitoredSeats.length ? "ok" : "brand"} />
      </div>

      <Card className="mt-6">
        <CardHeader title="Live occupancy" description="Current state of every seat." action={<Button href="/admin/monitoring" size="sm">Open live monitoring</Button>} />
        <CardBody>
          <div className="flex h-3.5 overflow-hidden rounded-full bg-cream-200" role="img" aria-label={ORDER.map((s) => `${seatCounts[s]} ${s}`).join(", ")}>
            {ORDER.map((s) => seatCounts[s] > 0 && <div key={s} className={BAR[s]} style={{ width: `${(seatCounts[s] / seatCounts.total) * 100}%` }} />)}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
            {ORDER.filter((s) => !OPTIONAL.includes(s) || seatCounts[s] > 0).map((s) => (
              <li key={s} className="flex items-center gap-2 text-ink-soft">
                <span className={cn("h-2.5 w-2.5 rounded-full", BAR[s])} aria-hidden="true" />
                {STATUS_META[s].label} <strong className="text-ink">{seatCounts[s]}</strong>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <ChartCard
        className="mt-6"
        title="Occupancy today"
        description={trend.hasHistory ? "Seats in use each hour today, compared with a typical day." : "Seats in use each hour today. A typical day appears after the first full day of data."}
        action={<Button href="/admin/analytics" size="sm">Open analytics</Button>}
        empty={trend.empty}
        height={260}
      >
        <TrendChart
          data={trend.rows}
          height={260}
          series={[{ key: "today", name: "Today", color: CHART_COLORS.brand }, ...(trend.hasHistory ? [{ key: "typical", name: "Typical", color: CHART_COLORS.neutral, type: "line" }] : [])]}
        />
      </ChartCard>

      <Card className="mt-6">
        <CardHeader title="Recent reservations" description="Temporary holds, newest first." action={<Link href="/admin/reservations" className="text-[13px] font-medium text-brand-700 hover:underline">View all</Link>} />
        {recent.length === 0 ? (
          <EmptyState icon={CalendarClock} title="No reservations yet" description="Kiosk reservations appear here." />
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {recent.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{r.seat ? `Seat ${r.seat.number}` : "Unknown seat"} · {r.studentName}</p>
                  <p className="text-xs text-muted">{shortId(r.id)} · {formatTime(r.createdAt)} · {relativeTime(r.createdAt, now)}</p>
                </div>
                <StatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
