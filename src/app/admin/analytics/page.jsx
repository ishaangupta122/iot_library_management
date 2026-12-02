"use client";

import { useMemo } from "react";
import { AlertTriangle, History } from "lucide-react";
import { Button, MessageCard, PageHeader, Segmented, StatCard } from "@/components/ui";
import { BarsChart, CHART_COLORS, ChartCard, TrendChart } from "@/components/charts";
import { useHistory, useLibrary } from "@/context/LibraryContext";
import { usePersistentState } from "@/lib/hooks";
import { averageSession, averageSessionByWeekday, bucketTrend, busiest, dailyOccupancy, historyRange, hourlyProfile, overallOccupancy, sessionsInRange, trendGranularity, weekdayProfile } from "@/lib/analytics";
import { dateKeyOf, daysBetween, formatDuration } from "@/lib/utils";

const PERIODS = [
  { value: "today", label: "Today", days: 1 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "all", label: "All time", days: Infinity },
];
const BAR = [{ key: "occupancy", name: "Occupancy", color: CHART_COLORS.brandSoft }];
const round = (v) => (v == null ? null : Math.round(v));
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function AnalyticsPage() {
  const { monitoredSeats, operatingHours, nowMs } = useLibrary();
  const [period, setPeriod] = usePersistentState("analytics:period", "30d", (v) => PERIODS.some((p) => p.value === v));
  const { days } = PERIODS.find((p) => p.value === period);
  const history = useHistory(days);
  const { sessions } = history;

  const a = useMemo(() => {
    const today = dateKeyOf(nowMs);
    const range = historyRange(sessions, today, days);
    const inRange = sessionsInRange(sessions, range);
    const base = { sessions, seatCount: monitoredSeats.length, operatingHours, range, nowMs };
    const daily = dailyOccupancy(base);
    const hourly = hourlyProfile(base);
    const weekdays = weekdayProfile(daily);
    const spanDays = daysBetween(range.start, range.end) + 1;
    const granularity = trendGranularity(spanDays);
    return {
      hasData: inRange.length > 0,
      spanDays,
      granularity,
      trend: days === 1 ? hourly.map((h) => ({ label: h.label, occupancy: h.occupancy })) : bucketTrend(daily, granularity),
      hourly,
      weekdays,
      sessionByDay: averageSessionByWeekday(inRange),
      avgOccupancy: inRange.length ? round(overallOccupancy(daily)) : null,
      peak: busiest(hourly),
      top: busiest(weekdays),
      avgSession: averageSession(inRange),
    };
  }, [monitoredSeats.length, sessions, operatingHours, days, nowMs]);

  const showDays = days >= 7;
  const basis = !a.hasData || !showDays ? "" : !Number.isFinite(days) ? ` Covers ${plural(a.spanDays, "day")} of data.` : a.spanDays < days ? ` Based on ${plural(a.spanDays, "day")} of data.` : "";
  const per = { daily: "day", weekly: "week", monthly: "month" }[a.granularity];

  const header = <PageHeader title="Usage Analytics" description={`How seats are used.${history.loading || history.error ? "" : basis}`} actions={<Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />} />;

  if (history.loading) {
    return (
      <>
        {header}
        <MessageCard icon={History} title="Loading older records…" text="Fetching usage from before the last 30 days. This happens once per period." />
      </>
    );
  }
  if (history.error) {
    return (
      <>
        {header}
        <MessageCard icon={AlertTriangle} title="Couldn't load older records" text={history.error.message} action={<Button variant="primary" onClick={history.retry}>Try again</Button>} />
      </>
    );
  }

  return (
    <>
      {header}

      <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${showDays ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <StatCard label="Average occupancy" value={a.avgOccupancy == null ? null : `${a.avgOccupancy}%`} suffix="of seat-hours" />
        <StatCard label="Peak hour" value={a.peak?.label} suffix={a.peak && `${round(a.peak.occupancy)}% full`} />
        {showDays && <StatCard label="Busiest day" value={a.top?.label} suffix={a.top && `${round(a.top.occupancy)}% full`} />}
        <StatCard label="Average session" value={a.avgSession == null ? null : formatDuration(a.avgSession)} suffix="per visit" />
      </div>

      <div className="mt-6 space-y-6">
        <ChartCard title="Occupancy over time" description={days === 1 ? "Share of seat time in use each hour, during opening hours." : `Share of seat time in use each ${per}, during opening hours.`} empty={!a.hasData} height={260}>
          <TrendChart data={a.trend} series={[{ key: "occupancy", name: "Occupancy", color: CHART_COLORS.brand }]} />
        </ChartCard>

        <div className={`grid gap-6 ${showDays ? "lg:grid-cols-2" : ""}`}>
          <ChartCard title="Peak usage hours" description="Average share of seats in use at each hour of the day." empty={!a.hasData}>
            <BarsChart data={a.hourly} bars={BAR} unit="%" yMax={100} highlightMax height={240} />
          </ChartCard>
          {showDays && (
            <ChartCard title="Busiest days" description="Average share of seats in use on each day of the week." empty={!a.hasData}>
              <BarsChart data={a.weekdays} bars={BAR} unit="%" yMax={100} highlightMax height={240} />
            </ChartCard>
          )}
        </div>

        {showDays && (
          <ChartCard title="Average session time by day" description="How long students typically stay, by the day they arrived." empty={a.avgSession == null} emptyText="Appears once the first visits have ended." height={300}>
            <BarsChart data={a.sessionByDay} horizontal bars={[{ key: "minutes", name: "Average session", color: CHART_COLORS.brandSoft }]} unit="m" highlightMax height={300} />
          </ChartCard>
        )}
      </div>
    </>
  );
}
