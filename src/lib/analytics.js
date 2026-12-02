// Usage statistics from recorder sessions. Only time inside opening hours counts.
// Functions return null (not 0) where there is no data, so the UI can say "No data yet"
// instead of inventing a peak hour or a 0% day.
import { addDays, dateKeyOf, dayStartMs, daysBetween, formatDateKey, formatHourLabel, HOUR, hourOfDay, hourStartMs, MIN, openWindow, overlapMin, WEEKDAY_SHORT, weekdayOf } from "./utils.js";

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const sessionEnd = (s, nowMs) => Math.min(s.endedAt ? Date.parse(s.endedAt) : nowMs, nowMs);
const pct = (occupied, capacity) => (capacity > 0 ? Math.round((occupied / capacity) * 1000) / 10 : null);
const dateKeysIn = (range) => Array.from({ length: daysBetween(range.start, range.end) + 1 }, (_, i) => addDays(range.start, i));

/**
 * The last `days` days up to today (Infinity = all time), but never before the first recorded session:
 * days before the recorder ran would otherwise count as empty (0%) days.
 */
export function historyRange(sessions, today, days) {
  const first = sessions.reduce((min, s) => (s.startedAt < min ? s.startedAt : min), "9999");
  const firstKey = first === "9999" ? today : dateKeyOf(Date.parse(first));
  const start = Number.isFinite(days) ? addDays(today, -(days - 1)) : "0000-01-01";
  return { start: firstKey > start ? (firstKey > today ? today : firstKey) : start, end: today };
}

export function sessionsInRange(sessions, range) {
  const startMs = dayStartMs(range.start);
  const endMs = dayStartMs(addDays(range.end, 1));
  return sessions.filter((s) => {
    const t = Date.parse(s.startedAt);
    return t >= startMs && t < endMs;
  });
}

/** One row per open day: occupied seat-minutes vs. available seat-minutes (up to now). */
export function dailyOccupancy({ sessions, seatCount, operatingHours, range, nowMs }) {
  const rows = new Map(
    dateKeysIn(range).map((key) => {
      const w = openWindow(operatingHours, key);
      const openMin = w ? Math.max(0, (Math.min(w.closeMs, nowMs) - w.openMs) / MIN) : 0;
      return [key, { key, weekday: weekdayOf(dayStartMs(key) + 12 * HOUR), occupiedMin: 0, capacityMin: seatCount * openMin, sessions: 0 }];
    }),
  );
  for (const s of sessions) {
    const start = Date.parse(s.startedAt);
    const end = sessionEnd(s, nowMs);
    const first = rows.get(dateKeyOf(start));
    if (first) first.sessions += 1;
    for (let key = dateKeyOf(start); key <= dateKeyOf(end); key = addDays(key, 1)) {
      const row = rows.get(key);
      const w = row && openWindow(operatingHours, key);
      if (w) row.occupiedMin += overlapMin(start, end, w);
    }
  }
  return [...rows.values()].filter((r) => r.capacityMin > 0);
}

function sumRows(rows) {
  return rows.reduce((t, r) => ({ occupiedMin: t.occupiedMin + r.occupiedMin, capacityMin: t.capacityMin + r.capacityMin, sessions: t.sessions + r.sessions }), { occupiedMin: 0, capacityMin: 0, sessions: 0 });
}

/** Occupancy % over all days, or null without capacity. */
export const overallOccupancy = (daily) => {
  const t = sumRows(daily);
  return pct(t.occupiedMin, t.capacityMin);
};

/** Trend grouping that keeps the chart readable: days up to a month, weeks up to ~6 months, then months. */
export const trendGranularity = (spanDays) => (spanDays <= 31 ? "daily" : spanDays <= 180 ? "weekly" : "monthly");

/** Daily rows grouped by "daily" | "weekly" | "monthly" for the trend chart. */
export function bucketTrend(daily, granularity) {
  const groups = new Map();
  for (const d of daily) {
    let key = d.key;
    let label = formatDateKey(d.key);
    if (granularity === "weekly") {
      key = addDays(d.key, -((d.weekday + 6) % 7));
      label = `Week of ${formatDateKey(key)}`;
    } else if (granularity === "monthly") {
      key = d.key.slice(0, 7);
      label = new Date(`${key}-15T12:00:00Z`).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    }
    const g = groups.get(key) ?? { key, label, rows: [] };
    g.rows.push(d);
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ key, label, rows }) => {
      const t = sumRows(rows);
      return { key, label, occupancy: pct(t.occupiedMin, t.capacityMin) ?? 0, sessions: t.sessions };
    });
}

/** Average occupancy for each opening hour of the day over the range. */
export function hourlyProfile({ sessions, seatCount, operatingHours, range, nowMs }) {
  const occupied = Array(24).fill(0);
  const capacity = Array(24).fill(0);
  for (const key of dateKeysIn(range)) {
    const w = openWindow(operatingHours, key);
    if (!w) continue;
    for (let hour = 0; hour < 24; hour++) {
      const hourStart = dayStartMs(key) + hour * HOUR;
      capacity[hour] += seatCount * overlapMin(hourStart, Math.min(hourStart + HOUR, nowMs), w);
    }
  }
  for (const s of sessionsInRange(sessions, range)) {
    const end = sessionEnd(s, nowMs);
    for (let t = Date.parse(s.startedAt); t < end; ) {
      const sliceEnd = Math.min(end, hourStartMs(t) + HOUR);
      const w = openWindow(operatingHours, dateKeyOf(t));
      if (w) occupied[hourOfDay(t)] += overlapMin(t, sliceEnd, w);
      t = sliceEnd;
    }
  }
  return occupied
    .map((occ, hour) => ({ hour, label: formatHourLabel(hour), occupancy: pct(occ, capacity[hour]) }))
    .filter((p) => p.occupancy !== null);
}

/** Average occupancy for each weekday (Mon first); days without opening time are left out. */
export function weekdayProfile(daily) {
  return WEEK_ORDER.map((weekday) => {
    const t = sumRows(daily.filter((d) => d.weekday === weekday));
    return { weekday, label: WEEKDAY_SHORT[weekday], occupancy: pct(t.occupiedMin, t.capacityMin) };
  }).filter((d) => d.occupancy !== null);
}

/** Row with the highest occupancy, or null if nothing was ever occupied. */
export const busiest = (rows) => rows.reduce((best, r) => (r.occupancy > 0 && (!best || r.occupancy > best.occupancy) ? r : best), null);

const closedMinutes = (sessions) => sessions.filter((s) => s.endedAt).map((s) => (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / MIN);

/** Average length of finished sessions in minutes, or null if none finished. */
export function averageSession(sessions) {
  const minutes = closedMinutes(sessions);
  return minutes.length ? minutes.reduce((a, b) => a + b, 0) / minutes.length : null;
}

/** Average finished-session length by the weekday it started (Mon first); null for days without sessions. */
export function averageSessionByWeekday(sessions) {
  return WEEK_ORDER.map((weekday) => {
    const minutes = closedMinutes(sessions.filter((s) => weekdayOf(Date.parse(s.startedAt)) === weekday));
    return { label: WEEKDAY_SHORT[weekday], minutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null };
  });
}
