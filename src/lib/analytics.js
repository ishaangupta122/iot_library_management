import { addDays, dateKeyOf, daysBetween, dayStartMs, formatDateKey, formatHourLabel, HOUR, hourOfDay, hourStartMs, hoursOn, MIN, openWindow, overlapMin, WEEKDAY_SHORT, weekdayOf } from "./utils.js";

function rangeBounds(range) {
  return { startMs: dayStartMs(range.start), endMs: dayStartMs(addDays(range.end, 1)) };
}

function dateKeysInRange(range) {
  return Array.from({ length: daysBetween(range.start, range.end) + 1 }, (_, i) => addDays(range.start, i));
}

const windowOn = (history, key) => openWindow(hoursOn(history, key), key);

const openMinutesOn = (history, key, nowMs = Infinity) => {
  const w = windowOn(history, key);
  return w ? Math.max(0, (Math.min(w.closeMs, nowMs) - w.openMs) / MIN) : 0;
};

const sessionEnd = (s, nowMs) => Math.min(s.endedAt ? Date.parse(s.endedAt) : nowMs, nowMs);

export function historyRange(sessions, today, days) {
  const first = sessions.reduce((min, s) => (s.startedAt < min ? s.startedAt : min), "9999");
  const firstKey = first === "9999" ? today : dateKeyOf(Date.parse(first));
  const start = addDays(today, -(days - 1));
  return { start: firstKey > start ? (firstKey > today ? today : firstKey) : start, end: today };
}

export const hasOpenDay = (hoursHistory, range) => dateKeysInRange(range).some((key) => windowOn(hoursHistory, key));

export function openSessions(sessions, hoursHistory, nowMs) {
  return sessions.filter((s) => {
    const start = Date.parse(s.startedAt);
    const end = sessionEnd(s, nowMs);
    for (let key = dateKeyOf(start); key <= dateKeyOf(end); key = addDays(key, 1)) {
      const w = windowOn(hoursHistory, key);
      if (w && overlapMin(start, end, w) > 0) return true;
    }
    return false;
  });
}

export function sessionsInRange(sessions, range) {
  const { startMs, endMs } = rangeBounds(range);
  return sessions.filter((s) => {
    const t = Date.parse(s.startedAt);
    return t >= startMs && t < endMs;
  });
}

export function dailyOccupancy({ sessions, seatCount, hoursHistory, range, nowMs }) {
  const rows = new Map(
    dateKeysInRange(range).map((key) => {
      const weekday = weekdayOf(dayStartMs(key) + 12 * 3_600_000);
      return [key, { key, weekday, occupiedMin: 0, capacityMin: seatCount * openMinutesOn(hoursHistory, key, nowMs), sessions: 0 }];
    }),
  );
  for (const s of sessions) {
    const start = Date.parse(s.startedAt);
    const end = sessionEnd(s, nowMs);
    const first = rows.get(dateKeyOf(start));
    if (first) first.sessions += 1;
    for (let key = dateKeyOf(start); key <= dateKeyOf(end); key = addDays(key, 1)) {
      const row = rows.get(key);
      const w = row && windowOn(hoursHistory, key);
      if (w) row.occupiedMin += overlapMin(start, end, w);
    }
  }
  return [...rows.values()].filter((r) => r.capacityMin > 0);
}

const rate = (occupied, capacity) => (capacity > 0 ? Math.round((occupied / capacity) * 1000) / 10 : 0);

export function bucketTrend(daily, granularity) {
  if (granularity === "daily") {
    return daily.map((d) => ({ key: d.key, label: formatDateKey(d.key), occupancy: rate(d.occupiedMin, d.capacityMin), sessions: d.sessions, occupiedHours: Math.round(d.occupiedMin / 6) / 10 }));
  }
  const groups = new Map();
  for (const d of daily) {
    let key;
    let label;
    if (granularity === "weekly") {
      key = addDays(d.key, -d.weekday);
      label = `Week of ${formatDateKey(key)}`;
    } else {
      key = d.key.slice(0, 7);
      label = new Date(`${key}-15T12:00:00Z`).toLocaleString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    }
    const g = groups.get(key) ?? { key, label, occupiedMin: 0, capacityMin: 0, sessions: 0 };
    g.occupiedMin += d.occupiedMin;
    g.capacityMin += d.capacityMin;
    g.sessions += d.sessions;
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((g) => ({ key: g.key, label: g.label, occupancy: rate(g.occupiedMin, g.capacityMin), sessions: g.sessions, occupiedHours: Math.round(g.occupiedMin / 6) / 10 }));
}

export function hourlyProfile({ sessions, seatCount, hoursHistory, range, nowMs }) {
  const occupied = Array(24).fill(0);
  const capacity = Array(24).fill(0);
  for (const key of dateKeysInRange(range)) {
    const w = windowOn(hoursHistory, key);
    if (!w) continue;
    const startMs = dayStartMs(key);
    for (let hour = 0; hour < 24; hour++) {
      const hourStart = startMs + hour * HOUR;
      capacity[hour] += seatCount * overlapMin(hourStart, Math.min(hourStart + HOUR, nowMs), w);
    }
  }
  for (const s of sessionsInRange(sessions, range)) {
    const end = sessionEnd(s, nowMs);
    for (let t = Date.parse(s.startedAt); t < end; ) {
      const sliceEnd = Math.min(end, hourStartMs(t) + HOUR);
      const w = windowOn(hoursHistory, dateKeyOf(t));
      if (w) occupied[hourOfDay(t)] += overlapMin(t, sliceEnd, w);
      t = sliceEnd;
    }
  }
  return occupied
    .map((occ, hour) => ({ hour, label: formatHourLabel(hour), occupancy: rate(occ, capacity[hour]), active: capacity[hour] > 0 }))
    .filter((p) => p.active);
}

export function weekdayProfile(daily) {
  const groups = Array.from({ length: 7 }, (_, weekday) => ({ weekday, occupiedMin: 0, capacityMin: 0, sessions: 0 }));
  for (const d of daily) {
    groups[d.weekday].occupiedMin += d.occupiedMin;
    groups[d.weekday].capacityMin += d.capacityMin;
    groups[d.weekday].sessions += d.sessions;
  }
  return groups.map((g) => ({ label: WEEKDAY_SHORT[g.weekday], occupancy: rate(g.occupiedMin, g.capacityMin), sessions: g.sessions }));
}

export function overallOccupancy(daily) {
  const t = daily.reduce((acc, d) => ({ occ: acc.occ + d.occupiedMin, cap: acc.cap + d.capacityMin }), { occ: 0, cap: 0 });
  return t.cap > 0 ? Math.round((t.occ / t.cap) * 1000) / 10 : null;
}

export const trendGranularity = (spanDays) => (spanDays <= 31 ? "daily" : spanDays <= 180 ? "weekly" : "monthly");

export const busiest = (rows) => rows.reduce((best, r) => (r.occupancy > 0 && (!best || r.occupancy > best.occupancy) ? r : best), null);

const closedMinutes = (sessions) => sessions.filter((s) => s.endedAt).map((s) => (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / MIN);

export function averageSession(sessions) {
  const minutes = closedMinutes(sessions);
  return minutes.length ? minutes.reduce((a, b) => a + b, 0) / minutes.length : null;
}

export function averageSessionByWeekday(sessions) {
  return WEEKDAY_SHORT.map((_, weekday) => {
    const minutes = closedMinutes(sessions.filter((s) => weekdayOf(Date.parse(s.startedAt)) === weekday));
    return { label: WEEKDAY_SHORT[weekday], minutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null };
  });
}
