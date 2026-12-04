"use client";

import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { useMemo } from "react";
import { Button, Card, CardBody, CardHeader, EmptyState, PageHeader, StatCard, STATUS_META, StatusBadge } from "@/components/ui";
import { addDays, cn, dateKeyOf, formatTime, hourOfDay, relativeTime } from "@/lib/utils";
import { CHART_COLORS, ChartCard, TrendChart } from "@/components/charts";
import { ClosedNotice } from "@/components/hours";
import { useAuth } from "@/context/AuthContext";
import { useLibrary } from "@/context/LibraryContext";
import { historyRange, hourlyProfile } from "@/lib/analytics";

const BAR = { occupied: "bg-brand-600", reserved: "bg-warn-500", available: "bg-ok-500", closed: "bg-ink-soft/45" };
const ORDER = ["occupied", "reserved", "available", "closed"];

function LiveOccupancyCard({ counts }) {
  return (
    <Card>
      <CardHeader title="Live occupancy" description="Current state of every seat." action={<Button href="/admin/monitoring" size="sm">Open live monitoring</Button>} />
      <CardBody>
        <div className="flex h-3.5 overflow-hidden rounded-full bg-cream-200" role="img" aria-label={ORDER.map((s) => `${counts[s]} ${s}`).join(", ")}>
          {ORDER.map((s) => counts[s] > 0 && <div key={s} className={BAR[s]} style={{ width: `${(counts[s] / counts.total) * 100}%` }} />)}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
          {ORDER.filter((s) => s !== "closed" || counts.closed > 0).map((s) => (
            <li key={s} className="flex items-center gap-2 text-ink-soft">
              <span className={cn("h-2.5 w-2.5 rounded-full", BAR[s])} aria-hidden="true" />
              {STATUS_META[s].label} <strong className="text-ink">{counts[s]}</strong>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function RecentReservations({ reservations, now }) {
  return (
    <Card>
      <CardHeader title="Recent reservations" description="Temporary holds, newest first." action={<Link href="/admin/reservations" className="text-[13px] font-medium text-brand-700 hover:underline">View all</Link>} />
      {reservations.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No reservations yet" />
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {reservations.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">Seat {r.seat?.number} · {r.studentName}</p>
                <p className="text-xs text-muted">{r.id} · {formatTime(r.createdAt)} · {relativeTime(r.createdAt, now)}</p>
              </div>
              <StatusBadge status={r.status} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function OverviewPage() {
  const lib = useLibrary();
  const { user } = useAuth();
  const { seatCounts, reservationViews, occupancySessions, hoursHistory, now, nowMs, seatViews } = lib;
  const monitored = seatViews.length;
  const today = dateKeyOf(nowMs);

  const trend = useMemo(() => {
    const base = { sessions: occupancySessions, seatCount: monitored, hoursHistory, nowMs };
    const todayRows = hourlyProfile({ ...base, range: { start: today, end: today } });
    const earlier = occupancySessions.filter((s) => dateKeyOf(Date.parse(s.startedAt)) < today);
    const hasHistory = earlier.length > 0;
    const typical = hasHistory ? hourlyProfile({ ...base, range: historyRange(earlier, addDays(today, -1), 30) }) : [];
    const currentHour = hourOfDay(nowMs);
    const hours = [...new Set([...typical, ...todayRows].map((r) => r.hour))].sort((a, b) => a - b);
    const rows = hours.map((hour) => {
      const t = typical.find((r) => r.hour === hour);
      const d = todayRows.find((r) => r.hour === hour);
      return { label: (t ?? d).label, typical: t ? Math.round(t.occupancy) : null, today: d && hour <= currentHour ? Math.round(d.occupancy) : null };
    });
    const hasToday = occupancySessions.some((s) => dateKeyOf(Date.parse(s.startedAt)) === today || !s.endedAt);
    return { rows, empty: !hasHistory && !hasToday, hasHistory };
  }, [occupancySessions, monitored, hoursHistory, nowMs, today]);

  const activeReservations = reservationViews.filter((r) => r.status === "active").length;

  return (
    <>
      <PageHeader
        title={`Welcome back, ${(user?.name ?? "").split(" ")[0]}`}
        description={lib.libraryName}
      />
      <ClosedNotice className="mb-4" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard label="Available" value={seatCounts.available} total={seatCounts.total} tone="ok" />
        <StatCard label="Occupancy rate" value={seatCounts.occupancyRate == null ? null : `${seatCounts.occupancyRate}%`} suffix="of seats in use" tone="neutral" />
        <div className="col-span-2 lg:col-span-1"><StatCard label="Active reservations" value={activeReservations} suffix="holds now" tone="warn" /></div>
      </div>

      <div className="mt-6">
        <LiveOccupancyCard counts={seatCounts} />
      </div>

      <div className="mt-6">
        <ChartCard
          title="Occupancy today"
          description={trend.hasHistory ? "Seats in use each hour today, compared with a typical day." : "Seats in use each hour today. A typical day appears after the first full day of data."}
          action={<Button href="/admin/analytics" size="sm">Open analytics</Button>}
          empty={trend.empty}
          height={260}
        >
          <TrendChart data={trend.rows} height={260} series={[{ key: "today", name: "Today", color: CHART_COLORS.brand }, ...(trend.hasHistory ? [{ key: "typical", name: "Typical", color: CHART_COLORS.neutral, type: "line" }] : [])]} />
        </ChartCard>
      </div>

      <div className="mt-6">
        <RecentReservations reservations={reservationViews.slice(0, 6)} now={now} />
      </div>
    </>
  );
}
